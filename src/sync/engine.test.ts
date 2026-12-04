import { createSeedData, SEED_PRODUCT_IDS, type SnagData } from '../domain'
import {
  counterTokens,
  fixedClock,
  makeObservation,
} from '../shared/test/factories'
import { createMemoryCloud } from './cloud'
import { createDevice, type Device } from './harness'
import {
  editPurchase,
  recordPurchase,
  undoPurchase,
  type Mutation,
} from '../data/mutations'
import { REPLACE_PHRASE } from './engine'
import { hashRecord } from './plan'

const seed = () => createSeedData(fixedClock)
const UGG = SEED_PRODUCT_IDS.ugg
const rename = (data: SnagData, id: string, name: string): SnagData => ({
  ...data,
  products: data.products.map((p) => (p.id === id ? { ...p, name } : p)),
})
const withObservation = (
  data: SnagData,
  id: string,
  cents: number,
): SnagData => ({
  ...data,
  observations: [
    ...data.observations,
    makeObservation({ id, productId: UGG, observedCents: cents }),
  ],
})
const nameOf = (data: SnagData, id: string) =>
  data.products.find((p) => p.id === id)?.name

function shared() {
  const clock = { t: Date.parse('2026-11-23T12:00:00.000Z') }
  const cloud = createMemoryCloud({
    now: () => new Date(clock.t).toISOString(),
  })
  return { clock, cloud }
}

describe('first sign-in: empty cloud, data on this device', () => {
  it('asks first and writes nothing to the cloud or the device', async () => {
    const d = createDevice()
    await d.engine.start()
    const status = d.engine.getStatus()
    expect(status.phase).toBe('needs-setup')
    expect(status.setup).toMatchObject({
      reason: 'first-sign-in',
      cloudEmpty: true,
      uploadIsSafe: true,
      localIsSampleOnly: true,
      local: { lists: 1, items: 7, purchases: 2, observations: 0, tasks: 0 },
      cloud: { lists: 0, items: 0, purchases: 0, observations: 0, tasks: 0 },
    })
    expect(d.cloud.rows.size).toBe(0)
    expect(d.cloud.log).toEqual(['pull'])
    expect(d.commits).toEqual([])
  })

  it('retries once when the browser cancels the upload right after the backup download', async () => {
    const d = createDevice()
    await d.engine.start()
    const realPush = d.cloud.repo.push
    let attempts = 0
    d.cloud.repo.push = async (plan) => {
      attempts += 1
      if (attempts === 1) {
        return {
          applied: [],
          error: { kind: 'blocked', message: 'TypeError: Load failed' },
        }
      }
      return realPush(plan)
    }
    await d.engine.uploadLocal()
    expect(attempts).toBe(2)
    expect(d.engine.getStatus()).toMatchObject({ phase: 'synced', pending: 0 })
    expect(d.cloud.rows.size).toBe(1 + 7 + 2 + 1)
  })

  it('reports the browser message when the upload is blocked both times', async () => {
    const d = createDevice()
    await d.engine.start()
    d.cloud.repo.push = async () => ({
      applied: [],
      error: { kind: 'blocked', message: 'blocked: TypeError: Load failed' },
    })
    await d.engine.uploadLocal()
    expect(d.engine.getStatus()).toMatchObject({
      phase: 'needs-setup',
      error: expect.stringContaining('Load failed'),
    })
    expect(d.getLocal()).toEqual(seed())
  })

  it('downloads a backup of the device data BEFORE the first write, then uploads', async () => {
    const d = createDevice()
    const before = d.getLocal()
    await d.engine.start()
    await d.engine.uploadLocal()
    expect(d.downloads).toHaveLength(1)
    expect(d.downloads[0]?.label).toBe('before-upload')
    expect(d.downloads[0]?.data).toEqual(before)
    // pull (start), pull (re-check), push
    expect(d.cloud.log).toEqual(['pull', 'pull', 'push'])
    expect(d.engine.getStatus()).toMatchObject({ phase: 'synced', pending: 0 })
    expect(d.getLocal()).toEqual(before) // untouched
    expect(d.cloud.rows.size).toBe(1 + 7 + 2 + 1) // list, items, purchases, settings
  })

  it('does not touch the cloud if the backup cannot be saved', async () => {
    const d = createDevice({ failBackup: true })
    await d.engine.start()
    await d.engine.uploadLocal()
    expect(d.cloud.rows.size).toBe(0)
    expect(d.cloud.log).not.toContain('push')
    expect(d.engine.getStatus().error).toMatch(/Nothing was changed/)
    expect(d.engine.getStatus().phase).toBe('needs-setup')
  })

  it('a failed upload leaves the device data untouched, is not "synced", and can be retried', async () => {
    const d = createDevice()
    const before = d.getLocal()
    await d.engine.start()
    d.cloud.faults.push = { kind: 'server', message: 'boom' }
    await d.engine.uploadLocal()
    expect(d.getLocal()).toBe(before)
    expect(d.commits).toEqual([])
    const status = d.engine.getStatus()
    expect(status.phase).toBe('needs-setup')
    expect(status.error).toMatch(/did not finish.*unchanged/)
    delete d.cloud.faults.push
    await d.engine.uploadLocal()
    expect(d.engine.getStatus().phase).toBe('synced')
    expect(d.cloud.rows.size).toBe(11)
  })

  it('refuses to upload when the cloud has since gained data this device lacks', async () => {
    const d = createDevice()
    await d.engine.start()
    d.cloud.setRecord('lists', 'list_other', {
      id: 'list_other',
      name: 'Birthdays',
      createdAt: '2026-11-01T00:00:00.000Z',
    })
    await d.engine.uploadLocal()
    expect(d.cloud.log).not.toContain('push')
    expect(d.engine.getStatus().setup?.uploadIsSafe).toBe(false)
    expect(d.engine.getStatus().error).toMatch(/Choose again/)
  })

  it('uploading again after a partial upload is safe (cloud holds a copy of the device)', async () => {
    const d = createDevice()
    d.seedCloud(d.getLocal()) // identical records already there
    await d.engine.start()
    expect(d.engine.getStatus().setup).toMatchObject({
      cloudEmpty: false,
      uploadIsSafe: true,
    })
  })
})

describe('first sign-in: the cloud already has data', () => {
  const cloudData = (): SnagData => ({
    ...seed(),
    lists: [
      {
        id: 'list_birthdays',
        name: 'Birthdays',
        createdAt: '2026-11-01T00:00:00.000Z',
      },
    ],
    products: [],
    purchases: [],
  })

  function setup() {
    const { cloud } = shared()
    const device = createDevice({ cloud })
    device.edit((d) => rename(d, UGG, 'My edited UGG'))
    device.seedCloud(cloudData())
    return { device, cloud }
  }

  it('shows both summaries and does not merge silently', async () => {
    const { device, cloud } = setup()
    const rowsBefore = [...cloud.rows.keys()].sort()
    await device.engine.start()
    expect(device.engine.getStatus().phase).toBe('needs-setup')
    expect(device.engine.getStatus().setup).toMatchObject({
      cloudEmpty: false,
      uploadIsSafe: false,
      localIsSampleOnly: false,
      cloud: { lists: 1, items: 0 },
      local: { lists: 1, items: 7 },
    })
    expect([...cloud.rows.keys()].sort()).toEqual(rowsBefore)
    expect(nameOf(device.getLocal(), UGG)).toBe('My edited UGG')
    expect(device.cloud.log).toEqual(['pull'])
  })

  it('"use cloud": backs up the device first, then replaces it with the cloud, cloud untouched', async () => {
    const { device, cloud } = setup()
    await device.engine.start()
    const deviceBefore = device.getLocal()
    await device.engine.useCloud()
    expect(device.downloads[0]).toMatchObject({ label: 'before-using-cloud' })
    expect(device.downloads[0]?.data).toEqual(deviceBefore)
    expect(device.getLocal().lists.map((l) => l.name)).toEqual(['Birthdays'])
    expect(device.getLocal().products).toEqual([])
    expect(cloud.log).not.toContain('push')
    expect(device.engine.getStatus().phase).toBe('synced')
    expect(device.engine.getStatus().notice).toMatch(/backup/)
  })

  it('"use cloud" with a damaged cloud row changes nothing', async () => {
    const { device, cloud } = setup()
    await device.engine.start()
    // A product pointing at a list that does not exist.
    cloud.setRecord('products', 'product_bad', {
      ...seed().products[1]!,
      id: 'product_bad',
      listId: 'list_missing',
    })
    const before = device.getLocal()
    await device.engine.useCloud()
    expect(device.getLocal()).toBe(before)
    expect(device.engine.getStatus().error).toMatch(/Nothing was changed/)
    expect(device.engine.getStatus().phase).toBe('needs-setup')
  })

  it('"use cloud" refuses if the device data changed while it ran', async () => {
    const { device } = setup()
    await device.engine.start()
    const original = device.engine.getStatus()
    void original
    // The backup step is where time passes; change data then.
    const realGet = device.getLocal
    void realGet
    // Simulate by editing between start and the commit: replace local after backup.
    device.downloads.push = ((item: { label: string; data: SnagData }) => {
      device.setLocal(rename(device.getLocal(), UGG, 'changed mid-way'))
      return Array.prototype.push.call(device.downloads, item)
    }) as typeof device.downloads.push
    await device.engine.useCloud()
    expect(nameOf(device.getLocal(), UGG)).toBe('changed mid-way')
    expect(device.engine.getStatus().error).toMatch(
      /data changed while this was running/,
    )
  })

  it('"keep both": both are kept, the cloud rows are untouched, copies are marked', async () => {
    const { device, cloud } = setup()
    await device.engine.start()
    const cloudRowsBefore = [...cloud.rows.values()].map((r) =>
      hashRecord(r.record),
    )
    const deviceBefore = device.getLocal()
    await device.engine.keepBoth()
    const local = device.getLocal()
    expect(local.lists.map((l) => l.name)).toEqual([
      'Birthdays',
      'Christmas 2026 (from this device)',
    ])
    expect(local.products).toHaveLength(deviceBefore.products.length)
    expect(
      nameOf(local, local.products.find((p) => p.name === 'My edited UGG')!.id),
    ).toBe('My edited UGG')
    // No id from the device survives, so nothing collides with the cloud.
    const oldIds = new Set(deviceBefore.products.map((p) => p.id))
    expect(local.products.some((p) => oldIds.has(p.id))).toBe(false)
    for (const row of cloudRowsBefore) {
      expect(
        [...cloud.rows.values()].map((r) => hashRecord(r.record)),
      ).toContain(row)
    }
    expect(cloud.rows.size).toBeGreaterThan(cloudRowsBefore.length)
    expect(device.downloads[0]).toMatchObject({ label: 'before-keeping-both' })
    expect(device.engine.getStatus().phase).toBe('synced')
  })

  it('"keep both" that fails to upload leaves the device untouched', async () => {
    const { device, cloud } = setup()
    await device.engine.start()
    const before = device.getLocal()
    cloud.faults.push = { kind: 'network', message: 'offline' }
    await device.engine.keepBoth()
    expect(device.getLocal()).toBe(before)
    expect(device.engine.getStatus().phase).toBe('needs-setup')
  })

  it('"replace the cloud" needs the exact typed phrase and changes nothing without it', async () => {
    const { device, cloud } = setup()
    await device.engine.start()
    await device.engine.replaceCloud('replace cloud please')
    expect(cloud.log).not.toContain('deleteAll')
    expect(device.downloads).toEqual([])
    expect(device.engine.getStatus().error).toMatch(
      /Type REPLACE CLOUD exactly/,
    )
  })

  it('"replace the cloud": downloads BOTH backups first, then replaces the cloud with this device', async () => {
    const { device, cloud } = setup()
    await device.engine.start()
    const deviceBefore = device.getLocal()
    await device.engine.replaceCloud(REPLACE_PHRASE)
    expect(device.downloads.map((x) => x.label)).toEqual([
      'cloud-before-replace',
      'device-before-replace',
    ])
    expect(device.downloads[0]?.data.lists.map((l) => l.name)).toEqual([
      'Birthdays',
    ])
    expect(cloud.log.indexOf('deleteAll')).toBeGreaterThan(-1)
    expect(device.getLocal()).toBe(deviceBefore)
    expect(
      [...cloud.rows.values()].some(
        (r) => (r.record as { id?: string }).id === 'list_birthdays',
      ),
    ).toBe(false)
    expect(device.engine.getStatus().phase).toBe('synced')
  })

  it('"replace the cloud" stops before deleting if a backup cannot be saved', async () => {
    const { cloud } = shared()
    const device = createDevice({ cloud, failBackup: true })
    device.edit((d) => rename(d, UGG, 'x'))
    device.seedCloud(cloudData())
    await device.engine.start()
    await device.engine.replaceCloud(REPLACE_PHRASE)
    expect(cloud.log).not.toContain('deleteAll')
    expect(cloud.rows.size).toBeGreaterThan(0)
  })

  it('"replace the cloud" whose upload fails keeps the device data and says so', async () => {
    const { device, cloud } = setup()
    await device.engine.start()
    const before = device.getLocal()
    cloud.faults.push = { kind: 'server', message: 'boom' }
    await device.engine.replaceCloud(REPLACE_PHRASE)
    expect(device.getLocal()).toBe(before)
    expect(device.engine.getStatus().error).toMatch(
      /cloud was cleared but the upload did not finish/,
    )
    expect(device.engine.getStatus().setup?.cloudEmpty).toBe(true)
  })

  it('a device with only the sample data is recognised, so "use cloud" can be the default', async () => {
    const { cloud } = shared()
    const device = createDevice({ cloud })
    device.seedCloud({
      ...seed(),
      lists: [
        {
          id: 'list_birthdays',
          name: 'Birthdays',
          createdAt: '2026-11-01T00:00:00.000Z',
        },
      ],
      products: [],
      purchases: [],
    })
    await device.engine.start()
    expect(device.engine.getStatus().setup?.localIsSampleOnly).toBe(true)
    // An edited item is not "only the sample data".
    device.setLocal(rename(device.getLocal(), UGG, 'mine'))
    await device.engine.start()
    expect(device.engine.getStatus().setup?.localIsSampleOnly).toBe(false)
  })
})

async function synced(
  options: {
    clock?: { t: number }
    cloud?: ReturnType<typeof createMemoryCloud>
  } = {},
) {
  const device = createDevice(options)
  await device.engine.start()
  await device.engine.uploadLocal()
  return device
}

describe('ongoing sync', () => {
  it('pushes a local edit, and nothing else', async () => {
    const d = await synced()
    d.cloud.log.length = 0
    d.tick()
    d.edit((x) => rename(x, UGG, 'Renamed on device'))
    expect(d.engine.getStatus().pending).toBe(1)
    await d.engine.syncNow()
    expect(d.engine.getStatus()).toMatchObject({ phase: 'synced', pending: 0 })
    const cloudProduct = d.cloud.rows.get(`products:${UGG}`)?.record as {
      name: string
    }
    expect(cloudProduct.name).toBe('Renamed on device')
    expect(d.cloud.rows.size).toBe(11)
  })

  it('pulls an edit made on another device', async () => {
    const { clock, cloud } = shared()
    const d = await synced({ clock, cloud })
    clock.t += 5000
    const remote = d.getLocal().products.find((p) => p.id === UGG)!
    cloud.setRecord('products', UGG, {
      ...remote,
      name: 'From the other device',
    })
    await d.engine.syncNow()
    expect(nameOf(d.getLocal(), UGG)).toBe('From the other device')
    expect(d.engine.getStatus().pending).toBe(0)
  })

  it('does not write or loop when nothing changed', async () => {
    const d = await synced()
    d.commits.length = 0
    await d.engine.syncNow()
    await d.engine.syncNow()
    expect(d.commits).toEqual([])
    expect(d.cloud.log.filter((x) => x === 'push')).toHaveLength(1) // only the upload
  })

  it('edited on both sides: the later change wins and the other is kept as a note', async () => {
    const { clock, cloud } = shared()
    const d = await synced({ clock, cloud })
    clock.t += 1000
    d.edit((x) => rename(x, UGG, 'Device edit'))
    clock.t += 5000
    cloud.setRecord('products', UGG, {
      ...d.getLocal().products.find((p) => p.id === UGG)!,
      name: 'Cloud edit (later)',
    })
    await d.engine.syncNow()
    expect(nameOf(d.getLocal(), UGG)).toBe('Cloud edit (later)')
    const [note] = d.engine.getStatus().conflicts
    expect(note).toMatchObject({ table: 'products', kept: 'cloud' })
    expect((note?.discarded as { name: string }).name).toBe('Device edit')
  })

  it('edited on both sides: this device wins when it changed later, and pushes', async () => {
    const { clock, cloud } = shared()
    const d = await synced({ clock, cloud })
    clock.t += 1000
    cloud.setRecord('products', UGG, {
      ...d.getLocal().products.find((p) => p.id === UGG)!,
      name: 'Cloud edit (earlier)',
    })
    clock.t += 5000
    d.edit((x) => rename(x, UGG, 'Device edit (later)'))
    // The device notes when it changed things as it happens.
    await d.engine.syncNow()
    expect(nameOf(d.getLocal(), UGG)).toBe('Device edit (later)')
    expect(
      (cloud.rows.get(`products:${UGG}`)?.record as { name: string }).name,
    ).toBe('Device edit (later)')
    expect(d.engine.getStatus().conflicts[0]).toMatchObject({
      kept: 'this-device',
    })
  })

  it('price history is merged by id from both sides, nothing lost', async () => {
    const { clock, cloud } = shared()
    const d = await synced({ clock, cloud })
    clock.t += 1000
    d.edit((x) => withObservation(x, 'observation_local', 15000))
    cloud.setRecord(
      'price_observations',
      'observation_remote',
      makeObservation({
        id: 'observation_remote',
        productId: UGG,
        observedCents: 14000,
      }),
    )
    await d.engine.syncNow()
    expect(
      d
        .getLocal()
        .observations.map((o) => o.id)
        .sort(),
    ).toEqual(['observation_local', 'observation_remote'])
    expect(cloud.rows.has('price_observations:observation_local')).toBe(true)
    expect(
      d
        .getLocal()
        .observations.map((o) => o.observedCents)
        .sort(),
    ).toEqual([14000, 15000])
  })

  it('an append-only row is never rewritten by a push', async () => {
    const { clock, cloud } = shared()
    const d = await synced({ clock, cloud })
    d.edit((x) => withObservation(x, 'observation_a', 15000))
    await d.engine.syncNow()
    const before = cloud.rows.get('price_observations:observation_a')?.updatedAt
    clock.t += 5000
    await d.engine.syncNow()
    expect(cloud.rows.get('price_observations:observation_a')?.updatedAt).toBe(
      before,
    )
  })

  it('a deletion on another device removes it here when it was untouched here', async () => {
    const { clock, cloud } = shared()
    const d = await synced({ clock, cloud })
    clock.t += 1000
    cloud.removeRecord('products', SEED_PRODUCT_IDS.shorts)
    await d.engine.syncNow()
    expect(d.getLocal().products.map((p) => p.id)).not.toContain(
      SEED_PRODUCT_IDS.shorts,
    )
  })

  it('a deletion here reaches the cloud', async () => {
    const d = await synced()
    d.edit((x) => ({
      ...x,
      products: x.products.filter((p) => p.id !== SEED_PRODUCT_IDS.shorts),
    }))
    await d.engine.syncNow()
    expect(d.cloud.rows.has(`products:${SEED_PRODUCT_IDS.shorts}`)).toBe(false)
  })

  it('an item edited here but deleted elsewhere is kept, and the conflict is shown', async () => {
    const { clock, cloud } = shared()
    const d = await synced({ clock, cloud })
    d.edit((x) => rename(x, SEED_PRODUCT_IDS.shorts, 'Edited shorts'))
    clock.t += 1000
    cloud.removeRecord('products', SEED_PRODUCT_IDS.shorts)
    await d.engine.syncNow()
    expect(nameOf(d.getLocal(), SEED_PRODUCT_IDS.shorts)).toBe('Edited shorts')
    expect(cloud.rows.has(`products:${SEED_PRODUCT_IDS.shorts}`)).toBe(true)
    expect(d.engine.getStatus().conflicts[0]?.summary).toMatch(
      /deleted elsewhere but changed here/,
    )
  })

  it('an item deleted elsewhere keeps coming back if this device added a price to it', async () => {
    const { clock, cloud } = shared()
    const d = await synced({ clock, cloud })
    d.edit((x) => withObservation(x, 'observation_new', 15000))
    clock.t += 1000
    cloud.removeRecord('products', UGG)
    await d.engine.syncNow()
    expect(d.getLocal().products.map((p) => p.id)).toContain(UGG)
    expect(d.getLocal().observations.map((o) => o.id)).toContain(
      'observation_new',
    )
    expect(cloud.rows.has(`products:${UGG}`)).toBe(true)
  })

  it('a price added elsewhere to an item deleted here keeps the item', async () => {
    const { clock, cloud } = shared()
    const d = await synced({ clock, cloud })
    d.edit((x) => ({ ...x, products: x.products.filter((p) => p.id !== UGG) }))
    clock.t += 1000
    cloud.setRecord(
      'price_observations',
      'observation_remote',
      makeObservation({
        id: 'observation_remote',
        productId: UGG,
        observedCents: 14000,
      }),
    )
    await d.engine.syncNow()
    expect(d.getLocal().products.map((p) => p.id)).toContain(UGG)
    expect(d.getLocal().observations.map((o) => o.id)).toContain(
      'observation_remote',
    )
    expect(cloud.rows.has(`products:${UGG}`)).toBe(true)
  })

  it('refuses a merge that would make the data inconsistent and changes nothing', async () => {
    const { clock, cloud } = shared()
    const d = await synced({ clock, cloud })
    clock.t += 1000
    // Another device marked the item purchased but its purchase row has not arrived yet.
    const ugg = d.getLocal().products.find((p) => p.id === UGG)!
    cloud.setRecord('products', UGG, { ...ugg, status: 'purchased' })
    const before = d.getLocal()
    await d.engine.syncNow()
    expect(d.getLocal()).toBe(before)
    expect(d.engine.getStatus().phase).toBe('error')
    expect(d.engine.getStatus().error).toMatch(/inconsistent/)
  })
})

describe('offline and errors: nothing is dropped, nothing is falsely "synced"', () => {
  it('a failed pull shows offline, keeps edits as pending, and a retry pushes them', async () => {
    const d = await synced()
    d.edit((x) => rename(x, UGG, 'Edited offline'))
    d.cloud.faults.pull = {
      kind: 'network',
      message: 'You appear to be offline.',
    }
    await d.engine.syncNow()
    expect(d.engine.getStatus()).toMatchObject({ phase: 'offline', pending: 1 })
    expect(d.engine.getStatus().phase).not.toBe('synced')
    expect(nameOf(d.getLocal(), UGG)).toBe('Edited offline')
    expect(d.timers.length).toBeGreaterThan(0) // a retry is scheduled

    delete d.cloud.faults.pull
    await d.engine.syncNow()
    expect(d.engine.getStatus()).toMatchObject({ phase: 'synced', pending: 0 })
    expect(
      (d.cloud.rows.get(`products:${UGG}`)?.record as { name: string }).name,
    ).toBe('Edited offline')
  })

  it('a failed push is an error with the edit still pending; the scheduled retry succeeds', async () => {
    const d = await synced()
    d.edit((x) => rename(x, UGG, 'Edited'))
    d.cloud.faults.push = { kind: 'server', message: 'db down' }
    await d.engine.syncNow()
    expect(d.engine.getStatus()).toMatchObject({
      phase: 'error',
      pending: 1,
      error: 'db down',
    })
    delete d.cloud.faults.push
    const retry = d.timers.at(-1)!
    retry.fn()
    await vi.waitFor(() => expect(d.engine.getStatus().phase).toBe('synced'))
    expect(d.engine.getStatus().pending).toBe(0)
  })

  it('edits made across several failed attempts all arrive', async () => {
    const d = await synced()
    d.cloud.faults.push = { kind: 'network', message: 'offline' }
    d.edit((x) => rename(x, UGG, 'one'))
    await d.engine.syncNow()
    d.edit((x) => withObservation(x, 'observation_two', 10000))
    await d.engine.syncNow()
    delete d.cloud.faults.push
    await d.engine.syncNow()
    expect(
      (d.cloud.rows.get(`products:${UGG}`)?.record as { name: string }).name,
    ).toBe('one')
    expect(d.cloud.rows.has('price_observations:observation_two')).toBe(true)
    expect(d.engine.getStatus().pending).toBe(0)
  })

  it('an expired sign-in is reported as an error, not as offline or synced', async () => {
    const d = await synced()
    d.cloud.faults.pull = {
      kind: 'auth',
      message: 'Your sign-in has expired. Sign in again.',
    }
    await d.engine.syncNow()
    expect(d.engine.getStatus()).toMatchObject({
      phase: 'error',
      error: expect.stringMatching(/expired/),
    })
  })

  it('local edits schedule a debounced sync', async () => {
    const d = await synced()
    const before = d.timers.length
    d.edit((x) => rename(x, UGG, 'typing'))
    d.edit((x) => rename(x, UGG, 'typing more'))
    expect(d.timers.length).toBe(before + 2)
    expect(d.timers.at(-1)?.ms).toBe(1500)
    d.timers.at(-1)!.fn()
    await vi.waitFor(() => expect(d.engine.getStatus().pending).toBe(0))
  })

  it('stop() ends all activity', async () => {
    const d = await synced()
    d.engine.stop()
    d.cloud.log.length = 0
    d.edit((x) => rename(x, UGG, 'after stop'))
    await d.engine.syncNow()
    expect(d.cloud.log).toEqual([])
    expect(d.engine.getStatus().phase).toBe('inactive')
  })
})

describe('safety guards', () => {
  it('a cloud that went empty is not treated as "everything was deleted"', async () => {
    const d = await synced()
    const before = d.getLocal()
    d.cloud.rows.clear()
    await d.engine.syncNow()
    expect(d.getLocal()).toBe(before)
    expect(d.engine.getStatus().phase).toBe('needs-setup')
    expect(d.engine.getStatus().setup).toMatchObject({
      reason: 'cloud-reset',
      cloudEmpty: true,
    })
    // ...and the owner can put the device data back.
    await d.engine.uploadLocal()
    expect(d.engine.getStatus().phase).toBe('synced')
    expect(d.cloud.rows.size).toBe(11)
  })

  it('refuses to remove a large share of this device because the cloud did', async () => {
    const { clock, cloud } = shared()
    const d = await synced({ clock, cloud })
    clock.t += 1000
    for (const p of d.getLocal().products) cloud.removeRecord('products', p.id)
    // Only the list remains in the cloud, plus settings and purchases' rows are cascade-dropped here.
    for (const pu of d.getLocal().purchases)
      cloud.removeRecord('purchases', pu.id)
    const before = d.getLocal()
    await d.engine.syncNow()
    expect(d.getLocal()).toBe(before)
    expect(d.engine.getStatus()).toMatchObject({
      phase: 'needs-setup',
      setup: { reason: 'too-many-removals' },
    })
  })

  it('resetting the linkage keeps the data and asks again', async () => {
    const d = await synced()
    const before = d.getLocal()
    await d.engine.resetLinkage()
    expect(d.getLocal()).toBe(before)
    expect(d.engine.getStatus().phase).toBe('needs-setup')
    expect(d.engine.getStatus().setup?.uploadIsSafe).toBe(true) // the cloud is a copy of the device
  })

  it('a different account on the same device starts with its own first sign-in', async () => {
    const d = createDevice({ userId: 'user-2' })
    await d.engine.start()
    expect(d.engine.getStatus().phase).toBe('needs-setup')
  })
})

describe('counter used by tests', () => {
  it('is deterministic', () => {
    const t = counterTokens()
    expect([t(), t()]).toEqual(['t1', 't2'])
  })
})

describe('editing a recorded purchase syncs', () => {
  const HOODIE = SEED_PRODUCT_IDS.hoodie
  const PURCHASE = 'purchase_seed-aritzia-cozy-sweatfleece-hoodie'
  const DETAILS = {
    purchasedOn: '2026-11-20',
    paidCents: 4800,
    taxCents: 420,
    shippingCents: null,
    returnDeadline: '2026-12-20',
    retailer: 'Aritzia',
    note: 'Gift receipt',
  }

  /** Two devices on one account, both settled on the same data. */
  async function pair() {
    const { clock, cloud } = shared()
    const a = await synced({ clock, cloud })
    const b = createDevice({ clock, cloud, local: seed() })
    await b.engine.start()
    await b.engine.useCloud()
    return { clock, cloud, a, b }
  }

  async function apply<T>(d: Device, mutation: Mutation<T>) {
    const result = mutation(d.getLocal(), {
      clock: { nowIso: () => new Date(d.clock.t).toISOString() },
      token: () => `again${d.clock.t}`,
    })
    if (!result.ok) throw new Error(result.error)
    d.setLocal(result.value.data)
    d.engine.localChanged()
  }

  async function expectAgreement(a: Device, b: Device) {
    await a.engine.syncNow()
    await b.engine.syncNow()
    await a.engine.syncNow()
    for (const d of [a, b]) {
      expect(d.engine.getStatus()).toMatchObject({
        phase: 'synced',
        pending: 0,
        error: null,
      })
    }
    expect(b.getLocal().purchases).toEqual(a.getLocal().purchases)
    expect(b.getLocal().products).toEqual(a.getLocal().products)
  }

  const purchaseOf = (d: Device) =>
    d.getLocal().purchases.filter((p) => p.productId === HOODIE)
  const statusOf = (d: Device) =>
    d.getLocal().products.find((p) => p.id === HOODIE)?.status

  it('an edit reaches the cloud and the other device, including cleared fields', async () => {
    const { clock, cloud, a, b } = await pair()
    clock.t += 1000
    await apply(a, editPurchase(PURCHASE, DETAILS))
    await expectAgreement(a, b)
    expect(purchaseOf(b)[0]).toMatchObject(DETAILS)

    clock.t += 1000
    await apply(
      b,
      editPurchase(PURCHASE, { purchasedOn: null, paidCents: 5000 }),
    )
    await expectAgreement(b, a)
    expect(purchaseOf(a)[0]).toMatchObject({
      paidCents: 5000,
      taxCents: null,
      returnDeadline: null,
    })
    expect(purchaseOf(a)[0]?.note).toBeUndefined()
    expect(cloud.rows.get(`purchases:${PURCHASE}`)?.record).toEqual(
      purchaseOf(a)[0],
    )
  })

  it('two edits of the same purchase: the later one wins and the other is kept', async () => {
    const { clock, a, b } = await pair()
    clock.t += 1000
    await apply(a, editPurchase(PURCHASE, { ...DETAILS, paidCents: 4000 }))
    clock.t += 1000
    await apply(b, editPurchase(PURCHASE, { ...DETAILS, paidCents: 4500 }))
    clock.t += 1000
    await expectAgreement(b, a)
    expect(purchaseOf(a)[0]?.paidCents).toBe(4500)
    expect(a.engine.getStatus().conflicts).toHaveLength(1)
  })

  it.each(['the edit', 'the undo'])(
    'edited on one device and undone on the other, %s syncing first: the edit is kept',
    async (first) => {
      const { clock, a, b } = await pair()
      clock.t += 1000
      await apply(a, editPurchase(PURCHASE, DETAILS))
      await apply(b, undoPurchase(HOODIE))
      clock.t += 1000
      if (first === 'the edit') await expectAgreement(a, b)
      else await expectAgreement(b, a)
      expect(purchaseOf(a)).toHaveLength(1)
      expect(purchaseOf(a)[0]).toMatchObject(DETAILS)
      expect(statusOf(a)).toBe('purchased')
    },
  )

  it.each([
    ['edit', 'the edit'],
    ['edit', 'the re-record'],
    ['re-record', 'the edit'],
    ['re-record', 'the re-record'],
  ])(
    'edited on one device, undone and recorded again on the other: the later %s wins (%s syncs first)',
    async (later, first) => {
      const { clock, a, b } = await pair()
      const edit = () => apply(a, editPurchase(PURCHASE, DETAILS))
      const again = async () => {
        await apply(b, undoPurchase(HOODIE))
        await apply(
          b,
          recordPurchase(HOODIE, { purchasedOn: null, paidCents: 7000 }),
        )
      }
      clock.t += 1000
      await (later === 'edit' ? again() : edit())
      // The earlier change reaches the server clock before the later one is made.
      const earlier = later === 'edit' ? 'the re-record' : 'the edit'
      if (first === earlier) {
        await (later === 'edit' ? b : a).engine.syncNow()
      }
      clock.t += 1000
      await (later === 'edit' ? edit() : again())
      if (first !== earlier) {
        await (later === 'edit' ? a : b).engine.syncNow()
      }
      clock.t += 1000
      if (first === 'the edit') await expectAgreement(a, b)
      else await expectAgreement(b, a)
      expect(purchaseOf(a)).toHaveLength(1)
      expect(statusOf(a)).toBe('purchased')
    },
  )

  it('two purchases of one item already in the cloud resolve to the later one', async () => {
    const { clock, cloud, a, b } = await pair()
    clock.t += 1000
    // Both devices pushed a re-record before either had seen the other's.
    const original = purchaseOf(a)[0]!
    cloud.removeRecord('purchases', PURCHASE)
    cloud.setRecord('purchases', 'purchase_first', {
      ...original,
      id: 'purchase_first',
      paidCents: 1000,
    })
    await a.engine.syncNow()
    clock.t += 1000
    cloud.setRecord('purchases', 'purchase_second', {
      ...original,
      id: 'purchase_second',
      paidCents: 2000,
    })
    clock.t += 1000
    await expectAgreement(a, b)
    expect(purchaseOf(a).map((p) => p.id)).toEqual(['purchase_second'])
    expect(cloud.rows.has('purchases:purchase_first')).toBe(false)
  })
})
