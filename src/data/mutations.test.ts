import { createSeedData, SEED_LIST_ID, SEED_PRODUCT_IDS } from '../domain'
import type { SnagData } from '../domain'
import { counterTokens, FIXED_NOW, fixedClock } from '../shared/test/factories'
import {
  addList,
  addObservation,
  addProduct,
  addTask,
  deleteList,
  deleteProduct,
  deleteTask,
  recordPurchase,
  rescheduleTask,
  replaceAll,
  setAvailability,
  setImageIfEmpty,
  setSettings,
  setTarget,
  setProductStatus,
  setTaskDone,
  undoPurchase,
  editPurchase,
  updateList,
  updateProduct,
  type Deps,
  type Mutation,
  type ProductInput,
} from './mutations'

// One counter for the whole file so ids never repeat across mutations.
const token = counterTokens()
function deps(): Deps {
  return { clock: fixedClock, token }
}

function run<T>(data: SnagData, mutation: Mutation<T>) {
  const result = mutation(data, deps())
  if (!result.ok) throw new Error(`Expected success: ${result.error}`)
  return result.value
}

function fails<T>(data: SnagData, mutation: Mutation<T>): string {
  const result = mutation(data, deps())
  if (result.ok) throw new Error('Expected failure')
  return result.error
}

const seed = () => createSeedData(fixedClock)

const input: ProductInput = {
  name: 'Test jacket',
  referenceCents: 20000,
  targetCents: 15000,
  considerCents: null,
  availability: 'unknown',
}

describe('lists', () => {
  it('adds, renames, and deletes a list with all of its data', () => {
    const added = run(seed(), addList({ name: 'Birthdays', occasion: '' }))
    expect(added.value.name).toBe('Birthdays')
    expect(added.value.occasion).toBeUndefined()
    expect(added.data.lists).toHaveLength(2)

    const renamed = run(
      added.data,
      updateList(added.value.id, { name: 'Birthdays 2027' }),
    )
    expect(renamed.value.name).toBe('Birthdays 2027')

    // The seed list holds purchased items, so they must be undone first.
    const undone = run(
      run(seed(), undoPurchase(SEED_PRODUCT_IDS.backpack)).data,
      undoPurchase(SEED_PRODUCT_IDS.hoodie),
    ).data
    const emptied = run(undone, deleteList(SEED_LIST_ID))
    expect(emptied.data.lists).toHaveLength(0)
    expect(emptied.data.products).toHaveLength(0)
    expect(emptied.data.purchases).toHaveLength(0)
  })

  it('refuses to delete a list that holds purchased items, and changes nothing', () => {
    const before = seed()
    const message = fails(before, deleteList(SEED_LIST_ID))
    expect(message).toMatch(/undo the purchase/i)
    expect(message).toContain('Supreme Fleece Backpack')
    expect(before.lists).toHaveLength(1)
    expect(before.purchases).toHaveLength(2)
  })

  it('rejects blank names and unknown lists', () => {
    expect(fails(seed(), addList({ name: '   ' }))).toMatch(/name/i)
    expect(fails(seed(), updateList('list_nope', { name: 'x' }))).toMatch(
      /no longer/,
    )
    expect(fails(seed(), deleteList('list_nope'))).toMatch(/no longer/)
  })
})

describe('products', () => {
  it('adds a wanted product to a list', () => {
    const { data, value } = run(seed(), addProduct(SEED_LIST_ID, input))
    expect(value.status).toBe('wanted')
    expect(value.listId).toBe(SEED_LIST_ID)
    expect(data.products).toHaveLength(8)
  })

  it('rejects a product for a missing list or with a bad consider price', () => {
    expect(fails(seed(), addProduct('list_nope', input))).toMatch(/no longer/)
    expect(
      fails(seed(), addProduct(SEED_LIST_ID, { ...input, considerCents: 100 })),
    ).toMatch(/consider/i)
  })

  it('updates fields but keeps id, status, and creation time', () => {
    const { value } = run(
      seed(),
      updateProduct(SEED_PRODUCT_IDS.ugg, { ...input, name: 'UGG renamed' }),
    )
    expect(value).toMatchObject({
      id: SEED_PRODUCT_IDS.ugg,
      name: 'UGG renamed',
      status: 'wanted',
      createdAt: '2026-11-19T12:00:00.000Z',
    })
    expect(fails(seed(), updateProduct('product_nope', input))).toMatch(
      /no longer/,
    )
  })

  it('changes availability', () => {
    const { value } = run(
      seed(),
      setAvailability(SEED_PRODUCT_IDS.ugg, 'out-of-stock'),
    )
    expect(value.availability).toBe('out-of-stock')
  })

  it('skips and restores a product', () => {
    const skipped = run(
      seed(),
      setProductStatus(SEED_PRODUCT_IDS.shorts, 'skipped'),
    )
    expect(skipped.value.status).toBe('skipped')
    const back = run(
      skipped.data,
      setProductStatus(SEED_PRODUCT_IDS.shorts, 'wanted'),
    )
    expect(back.value.status).toBe('wanted')
    expect(
      fails(seed(), setProductStatus(SEED_PRODUCT_IDS.backpack, 'skipped')),
    ).toMatch(/undo the purchase/i)
  })

  it('deletes a product with its observations, purchase, and tasks', () => {
    let data = seed()
    data = run(
      data,
      addObservation({
        productId: SEED_PRODUCT_IDS.ugg,
        observedCents: 15000,
        observedOn: '2026-11-18',
      }),
    ).data
    data = run(
      data,
      addTask({
        title: 'Check UGG',
        kind: 'price-check',
        dueOn: null,
        productId: SEED_PRODUCT_IDS.ugg,
        sourceNote: null,
      }),
    ).data
    const afterUgg = run(data, deleteProduct(SEED_PRODUCT_IDS.ugg)).data
    expect(afterUgg.observations).toHaveLength(0)
    expect(afterUgg.tasks).toHaveLength(0)
    // A purchased product cannot be deleted: that would silently erase what
    // was spent. The purchase has to be undone first.
    expect(fails(data, deleteProduct(SEED_PRODUCT_IDS.backpack))).toMatch(
      /undo the purchase/i,
    )
    const undone = run(data, undoPurchase(SEED_PRODUCT_IDS.backpack)).data
    expect(
      run(undone, deleteProduct(SEED_PRODUCT_IDS.backpack)).data.products,
    ).toHaveLength(6)
    expect(fails(data, deleteProduct('product_nope'))).toMatch(/no longer/)
  })
})

describe('observations', () => {
  it('appends dated observations and keeps all of them', () => {
    let data = seed()
    for (const cents of [16000, 15500]) {
      data = run(
        data,
        addObservation({
          productId: SEED_PRODUCT_IDS.ugg,
          observedCents: cents,
          observedOn: '2026-11-18',
        }),
      ).data
    }
    expect(data.observations.map((o) => o.observedCents)).toEqual([
      16000, 15500,
    ])
  })

  it('rejects unknown products and bad prices', () => {
    expect(
      fails(
        seed(),
        addObservation({
          productId: 'product_nope',
          observedCents: 1,
          observedOn: '2026-11-18',
        }),
      ),
    ).toMatch(/no longer/)
    expect(
      fails(
        seed(),
        addObservation({
          productId: SEED_PRODUCT_IDS.ugg,
          observedCents: -1,
          observedOn: '2026-11-18',
        }),
      ),
    ).toBeTruthy()
  })
})

describe('purchases', () => {
  it('records and undoes a purchase', () => {
    const bought = run(
      seed(),
      recordPurchase(SEED_PRODUCT_IDS.ugg, {
        purchasedOn: '2026-11-18',
        paidCents: 14500,
        taxCents: 1160,
      }),
    )
    expect(bought.data.purchases).toHaveLength(3)
    expect(
      bought.data.products.find((p) => p.id === SEED_PRODUCT_IDS.ugg)?.status,
    ).toBe('purchased')
    const undone = run(bought.data, undoPurchase(SEED_PRODUCT_IDS.ugg))
    expect(undone.data.purchases).toHaveLength(2)
    expect(
      undone.data.products.find((p) => p.id === SEED_PRODUCT_IDS.ugg)?.status,
    ).toBe('wanted')
  })

  it('rejects double purchases and unknown products', () => {
    expect(
      fails(
        seed(),
        recordPurchase(SEED_PRODUCT_IDS.backpack, {
          purchasedOn: null,
          paidCents: 1,
        }),
      ),
    ).toMatch(/already/)
    expect(
      fails(
        seed(),
        recordPurchase('product_nope', { purchasedOn: null, paidCents: 1 }),
      ),
    ).toMatch(/no longer/)
    expect(fails(seed(), undoPurchase(SEED_PRODUCT_IDS.ugg))).toMatch(
      /no purchase/,
    )
    expect(fails(seed(), undoPurchase('product_nope'))).toMatch(/no longer/)
  })
})

describe('setSettings', () => {
  it('saves the budget and the margin together', () => {
    const { settings } = run(seed(), setSettings(250000, 20)).data
    expect(settings).toMatchObject({
      budgetCents: 250000,
      considerMarginPercent: 20,
    })
  })

  it('saves the suggestion discount, and leaves it alone when omitted', () => {
    const set = run(seed(), setSettings(null, 15, 30)).data
    expect(set.settings.suggestionDiscountPercent).toBe(30)
    const kept = run(set, setSettings(null, 15)).data
    expect(kept.settings.suggestionDiscountPercent).toBe(30)
  })

  it.each([0, 91, 12.5])('rejects a suggestion discount of %s', (bad) => {
    expect(fails(seed(), setSettings(null, 15, bad))).toBeTruthy()
  })

  it('clears the budget with null and keeps the margin within bounds', () => {
    const set = run(seed(), setSettings(100000, 15)).data
    expect(run(set, setSettings(null, 20)).data.settings).toMatchObject({
      budgetCents: null,
      considerMarginPercent: 20,
    })
  })

  it('changes neither when one of them is invalid', () => {
    const before = seed()
    expect(fails(before, setSettings(250000, 150))).toBeTruthy()
    expect(before.settings.budgetCents).toBeNull()
  })
})

describe('tasks', () => {
  it('adds, completes, reopens, and deletes a task', () => {
    const added = run(
      seed(),
      addTask({
        title: 'Check Nordstrom',
        kind: 'price-check',
        dueOn: '2026-11-27',
        productId: SEED_PRODUCT_IDS.ugg,
        sourceNote: null,
      }),
    )
    const done = run(added.data, setTaskDone(added.value.id, true))
    expect(done.value.done).toBe(true)
    expect(done.value.completedAt).not.toBeNull()
    const reopened = run(done.data, setTaskDone(added.value.id, false))
    expect(reopened.value.completedAt).toBeNull()
    expect(
      run(reopened.data, deleteTask(added.value.id)).data.tasks,
    ).toHaveLength(0)
    expect(fails(seed(), setTaskDone('task_nope', true))).toMatch(/no longer/)
    expect(fails(seed(), deleteTask('task_nope'))).toMatch(/no longer/)
  })

  it('reschedules a task, clears its date, and changes nothing else', () => {
    const added = run(
      seed(),
      addTask({
        title: 'Check Nordstrom',
        kind: 'price-check',
        dueOn: '2026-11-27',
        productId: SEED_PRODUCT_IDS.ugg,
        sourceNote: null,
      }),
    )
    const moved = run(added.data, rescheduleTask(added.value.id, '2026-12-04'))
    expect(moved.value).toEqual({ ...added.value, dueOn: '2026-12-04' })
    expect(moved.data.tasks).toEqual([moved.value])
    const cleared = run(moved.data, rescheduleTask(added.value.id, null))
    expect(cleared.value).toEqual({ ...added.value, dueOn: null })
  })

  it('keeps the completion time when a completed task is rescheduled', () => {
    const added = run(
      seed(),
      addTask({
        title: 'Buy wrapping paper',
        kind: 'custom',
        dueOn: '2026-11-19',
        productId: null,
        sourceNote: null,
      }),
    )
    const done = run(added.data, setTaskDone(added.value.id, true))
    const later: Deps = {
      clock: { nowIso: () => '2026-12-25T08:00:00.000Z' },
      token,
    }
    const result = rescheduleTask(added.value.id, '2026-12-01')(
      done.data,
      later,
    )
    expect(result.ok && result.value.value).toMatchObject({
      dueOn: '2026-12-01',
      done: true,
      completedAt: FIXED_NOW,
    })
  })

  it('rejects an impossible date and an unknown task', () => {
    const added = run(
      seed(),
      addTask({
        title: 'Check',
        kind: 'custom',
        dueOn: null,
        productId: null,
        sourceNote: null,
      }),
    )
    expect(
      fails(added.data, rescheduleTask(added.value.id, '2026-02-30')),
    ).toBeTruthy()
    expect(added.data.tasks[0]?.dueOn).toBeNull()
    expect(fails(seed(), rescheduleTask('task_nope', null))).toMatch(
      /no longer/,
    )
  })

  it('requires a source for promotions', () => {
    expect(
      fails(
        seed(),
        addTask({
          title: 'Sale',
          kind: 'promotion',
          dueOn: null,
          productId: null,
          sourceNote: null,
        }),
      ),
    ).toMatch(/source/i)
  })
})

describe('replaceAll', () => {
  it('accepts valid data and rejects invalid data without partial changes', () => {
    const incoming = JSON.parse(JSON.stringify(seed())) as unknown
    expect(run(seed(), replaceAll(incoming)).data.products).toHaveLength(7)
    expect(fails(seed(), replaceAll({ lists: 1 }))).toBeTruthy()
  })
})

describe('setTarget', () => {
  it('changes only the target and the update time', () => {
    const before = seed()
    const product = before.products[1]!
    const after = run(before, setTarget(product.id, 12345)).data.products[1]!
    expect(after).toEqual({
      ...product,
      targetCents: 12345,
      updatedAt: after.updatedAt,
    })
  })

  it('fails for an item that no longer exists', () => {
    expect(fails(seed(), setTarget('product_gone', 100))).toBeTruthy()
  })
})

describe('setImageIfEmpty', () => {
  const link = 'https://shop.example.com/p'
  const withLink = (image?: string) => {
    const data = seed()
    const product = data.products[1]!
    data.products[1] = { ...product, url: link, imageUrl: image }
    return { data, id: product.id }
  }

  it('stores a found image for a product with a link and no image', () => {
    const { data, id } = withLink()
    const after = run(
      data,
      setImageIfEmpty(id, 'https://cdn.example.com/a.jpg', link),
    )
    expect(after.data.products[1]?.imageUrl).toBe(
      'https://cdn.example.com/a.jpg',
    )
  })

  it('never overwrites an image the owner entered', () => {
    const { data, id } = withLink('https://mine.example.com/photo.jpg')
    const after = run(
      data,
      setImageIfEmpty(id, 'https://cdn.example.com/a.jpg', link),
    )
    expect(after.data.products[1]?.imageUrl).toBe(
      'https://mine.example.com/photo.jpg',
    )
  })

  it('does nothing if the link changed while the request was running', () => {
    const { data, id } = withLink()
    const after = run(
      data,
      setImageIfEmpty(
        id,
        'https://cdn.example.com/a.jpg',
        'https://other.example.com/',
      ),
    )
    expect(after.data.products[1]?.imageUrl).toBeUndefined()
  })

  it('does nothing for a product that no longer exists, and rejects a non-https image', () => {
    const { data, id } = withLink()
    expect(
      run(
        data,
        setImageIfEmpty('product_gone', 'https://cdn.example.com/a.jpg', link),
      ).data,
    ).toEqual(data)
    expect(
      fails(data, setImageIfEmpty(id, 'javascript:alert(1)', link)),
    ).toBeTruthy()
    expect(
      fails(data, setImageIfEmpty(id, 'http://cdn.example.com/a.jpg', link)),
    ).toBeTruthy()
  })
})

describe('editing a recorded purchase', () => {
  const HOODIE = SEED_PRODUCT_IDS.hoodie
  const HOODIE_PURCHASE = 'purchase_seed-aritzia-cozy-sweatfleece-hoodie'
  const input = {
    purchasedOn: '2026-11-18',
    paidCents: 4800,
    taxCents: 420,
    shippingCents: 0,
    returnDeadline: '2026-12-18',
    retailer: 'Aritzia Online',
    note: 'Gift receipt',
  }

  it('replaces what was entered and keeps the identity of the record', () => {
    const before = seed()
    const original = before.purchases.find((p) => p.id === HOODIE_PURCHASE)!
    const after = run(before, editPurchase(HOODIE_PURCHASE, input)).data
    expect(after.purchases).toHaveLength(before.purchases.length)
    expect(after.purchases.find((p) => p.id === HOODIE_PURCHASE)).toEqual({
      ...input,
      id: HOODIE_PURCHASE,
      productId: HOODIE,
      recordedAt: original.recordedAt,
    })
    // The item itself is untouched: still purchased, nothing else rewritten.
    expect(after.products).toEqual(before.products)
    expect(after.observations).toEqual(before.observations)
  })

  it('clears optional fields that are left blank', () => {
    const filled = run(seed(), editPurchase(HOODIE_PURCHASE, input)).data
    const cleared = run(
      filled,
      editPurchase(HOODIE_PURCHASE, { purchasedOn: null, paidCents: 5000 }),
    ).value
    expect(cleared).toMatchObject({
      purchasedOn: null,
      paidCents: 5000,
      taxCents: null,
      shippingCents: null,
      returnDeadline: null,
    })
    expect(cleared.retailer).toBeUndefined()
    expect(cleared.note).toBeUndefined()
  })

  it('refuses invalid amounts and a purchase that is gone, changing nothing', () => {
    expect(
      fails(seed(), editPurchase(HOODIE_PURCHASE, { ...input, paidCents: -1 })),
    ).toBeTruthy()
    const undone = run(seed(), undoPurchase(HOODIE)).data
    expect(fails(undone, editPurchase(HOODIE_PURCHASE, input))).toMatch(
      /no longer/,
    )
  })
})
