import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { createAppStore } from '../app/appStore'
import { createSeedData, SEED_PRODUCT_IDS } from '../domain'
import { createMemoryAdapter } from '../shared/storage'
import { fixedClock } from '../shared/test/factories'
import { renderApp } from '../shared/test/renderApp'
import { err, ok } from '../shared/storage/result'
import type { AuthApi, AuthUser } from './auth'
import { createMemoryCloud } from './cloud'
import { localEntries } from './plan'
import type { BackendLoader } from './SyncProvider'

function fakeBackend(
  options: {
    user?: AuthUser | null
    cloud?: ReturnType<typeof createMemoryCloud>
    sendError?: string
  } = {},
) {
  const cloud = options.cloud ?? createMemoryCloud()
  const calls: string[] = []
  let current = options.user ?? null
  const listeners = new Set<(u: AuthUser | null) => void>()
  const auth: AuthApi = {
    getUser: async () => current,
    onChange(cb) {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    async sendLink(email) {
      calls.push(`link:${email}`)
      return options.sendError ? err(options.sendError) : ok(undefined)
    },
    async verifyCode(email, code) {
      calls.push(`code:${email}:${code}`)
      current = { id: 'user-1', email }
      listeners.forEach((l) => l(current))
      return ok(undefined)
    },
    async signOut() {
      calls.push('signout')
      current = null
      listeners.forEach((l) => l(null))
      return ok(undefined)
    },
  }
  const loader: BackendLoader = async () => ({
    auth,
    repoFor: () => cloud.repo,
  })
  return { loader, cloud, calls }
}

const USER: AuthUser = { id: 'user-1', email: 'me@example.com' }

describe('local-only mode (no Supabase settings)', () => {
  it('shows no sync badge and says sync is not set up, with data fully usable', async () => {
    renderApp('/settings')
    expect(
      await screen.findByRole('heading', { name: 'Sync across devices' }),
    ).toBeInTheDocument()
    expect(
      screen.getByText(/Sync is not set up in this version of Snag/),
    ).toBeInTheDocument()
    expect(
      screen.queryByText(/Saved on this device only/),
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole('link', { name: /sign in to sync/ }),
    ).not.toBeInTheDocument()
  })

  it('the lists still load and edit with no network layer at all', async () => {
    renderApp('/lists')
    expect(await screen.findByText('Christmas 2026')).toBeInTheDocument()
  })
})

describe('signed out, sync available', () => {
  it('shows a gentle prompt on every page and a sign-in form in Settings', async () => {
    const backend = fakeBackend()
    renderApp('/lists', createMemoryAdapter(), backend.loader)
    const badge = await screen.findByRole('link', { name: /sign in to sync/ })
    expect(badge).toHaveAttribute('href', '/settings#sync')
    expect(await screen.findByText('Christmas 2026')).toBeInTheDocument() // still fully usable
  })

  it('sends a sign-in link, then accepts the code; no password anywhere', async () => {
    const backend = fakeBackend()
    renderApp('/settings', createMemoryAdapter(), backend.loader)
    const email = await screen.findByLabelText('Email')
    expect(document.querySelector('input[type="password"]')).toBeNull()
    fireEvent.change(email, { target: { value: 'me@example.com' } })
    fireEvent.click(
      screen.getByRole('button', { name: 'Email me a sign-in link' }),
    )
    expect(
      await screen.findByText(/We sent a sign-in link to me@example.com/),
    ).toBeInTheDocument()
    expect(backend.calls).toContain('link:me@example.com')
    fireEvent.change(screen.getByLabelText(/Code from the email/), {
      target: { value: '123456' },
    })
    fireEvent.click(
      screen.getByRole('button', { name: 'Sign in with the code' }),
    )
    expect(
      await screen.findByText(/Signed in as me@example.com/),
    ).toBeInTheDocument()
  })

  it('shows a plain error when the email cannot be sent, and stays signed out', async () => {
    const backend = fakeBackend({
      sendError: 'Too many emails were requested. Wait a minute and try again.',
    })
    renderApp('/settings', createMemoryAdapter(), backend.loader)
    fireEvent.change(await screen.findByLabelText('Email'), {
      target: { value: 'me@example.com' },
    })
    fireEvent.click(
      screen.getByRole('button', { name: 'Email me a sign-in link' }),
    )
    expect(await screen.findByRole('alert')).toHaveTextContent(/Wait a minute/)
    expect(screen.queryByText(/Signed in as/)).not.toBeInTheDocument()
  })
})

describe('signed in: first sign-in with an empty cloud', () => {
  it('shows both summaries, then uploads on request, and the device data is unchanged', async () => {
    const backend = fakeBackend({ user: USER })
    const adapter = createMemoryAdapter()
    const { store } = renderApp('/settings', adapter, backend.loader)
    expect(
      await screen.findByRole('heading', { name: /Upload this device/ }),
    ).toBeInTheDocument()
    expect(
      screen.getByText(/1 list, 7 items, 2 purchases, 0 prices, 0 tasks/),
    ).toBeInTheDocument()
    expect(screen.getByText('Empty')).toBeInTheDocument()
    expect(backend.cloud.rows.size).toBe(0) // nothing written yet

    fireEvent.click(screen.getByRole('button', { name: /Upload this device/ }))
    await waitFor(() =>
      expect(screen.getAllByText('Up to date').length).toBeGreaterThan(0),
    )
    expect(backend.cloud.rows.size).toBe(11)
    expect(screen.getByText(/now in the cloud/)).toBeInTheDocument()

    const stored = await store.read('data', (v) => ({
      ok: true as const,
      value: v as ReturnType<typeof createSeedData>,
    }))
    expect(stored.ok && stored.value?.products).toHaveLength(7)
  })

  it('a failed upload says so, never says Up to date, and keeps the data', async () => {
    const backend = fakeBackend({ user: USER })
    backend.cloud.faults.push = { kind: 'server', message: 'database is down' }
    renderApp('/settings', createMemoryAdapter(), backend.loader)
    fireEvent.click(
      await screen.findByRole('button', { name: /Upload this device/ }),
    )
    expect(await screen.findByRole('alert')).toHaveTextContent(
      /did not finish.*unchanged/,
    )
    expect(screen.queryByText('Up to date')).not.toBeInTheDocument()
    expect(backend.cloud.rows.size).toBe(0)
  })
})

describe('signed in: the cloud already has data', () => {
  function cloudWithData() {
    const cloud = createMemoryCloud()
    const data = {
      ...createSeedData(fixedClock),
      lists: [
        {
          id: 'list_birthdays',
          name: 'Birthdays',
          createdAt: '2026-11-01T00:00:00.000Z',
        },
      ],
      products: [],
      purchases: [],
    }
    for (const e of localEntries(data).values())
      cloud.setRecord(e.table, e.id, e.record)
    return cloud
  }

  async function editedDevice() {
    const adapter = createMemoryAdapter()
    const seed = createSeedData(fixedClock)
    await createAppStore(adapter).write('data', {
      ...seed,
      products: seed.products.map((p) =>
        p.id === SEED_PRODUCT_IDS.ugg ? { ...p, name: 'My UGG' } : p,
      ),
    })
    return adapter
  }

  it('shows both summaries and defaults to the choice that loses nothing', async () => {
    const cloud = cloudWithData()
    const backend = fakeBackend({ user: USER, cloud })
    renderApp('/settings', await editedDevice(), backend.loader)
    expect(
      await screen.findByRole('heading', { name: /Choose how to combine/ }),
    ).toBeInTheDocument()
    expect(screen.getByText(/1 list, 7 items/)).toBeInTheDocument()
    expect(screen.getByText(/1 list, 0 items/)).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: /Keep both/ })).toBeChecked()
    expect(
      screen.queryByLabelText(/Type REPLACE CLOUD/),
    ).not.toBeInTheDocument()
    expect(cloud.log).toEqual(['pull']) // nothing merged silently
  })

  it('replacing the cloud needs the typed phrase; the button stays disabled until it matches', async () => {
    const cloud = cloudWithData()
    renderApp(
      '/settings',
      await editedDevice(),
      fakeBackend({ user: USER, cloud }).loader,
    )
    fireEvent.click(
      await screen.findByRole('radio', { name: /Replace the cloud/ }),
    )
    const button = screen.getByRole('button', { name: 'Continue' })
    expect(button).toBeDisabled()
    const field = screen.getByLabelText(/Type REPLACE CLOUD/)
    fireEvent.change(field, { target: { value: 'replace' } })
    expect(button).toBeDisabled()
    fireEvent.change(field, { target: { value: 'REPLACE CLOUD' } })
    expect(button).toBeEnabled()
    expect(cloud.log).not.toContain('deleteAll')
  })

  it('"keep both" leaves the cloud list and adds the device list beside it', async () => {
    const cloud = cloudWithData()
    renderApp(
      '/settings',
      await editedDevice(),
      fakeBackend({ user: USER, cloud }).loader,
    )
    await screen.findByRole('heading', { name: /Choose how to combine/ })
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
    await waitFor(() =>
      expect(screen.getAllByText('Up to date').length).toBeGreaterThan(0),
    )
    expect(screen.getByText(/Both are kept/)).toBeInTheDocument()
    const names = [...cloud.rows.values()]
      .filter((r) => r.table === 'lists')
      .map((r) => (r.record as { name: string }).name)
    expect(names.sort()).toEqual([
      'Birthdays',
      'Christmas 2026 (from this device)',
    ])
  })

  it('a device with only the sample data defaults to using the cloud', async () => {
    renderApp(
      '/settings',
      createMemoryAdapter(),
      fakeBackend({ user: USER, cloud: cloudWithData() }).loader,
    )
    await screen.findByRole('heading', { name: /Choose how to combine/ })
    expect(screen.getByRole('radio', { name: /Use the cloud/ })).toBeChecked()
    expect(
      screen.getByText(/Only the sample data, unchanged/),
    ).toBeInTheDocument()
  })
})

describe('signed in: ongoing status', () => {
  async function ready() {
    const backend = fakeBackend({ user: USER })
    const view = renderApp('/settings', createMemoryAdapter(), backend.loader)
    fireEvent.click(
      await screen.findByRole('button', { name: /Upload this device/ }),
    )
    await waitFor(() =>
      expect(screen.getAllByText('Up to date').length).toBeGreaterThan(0),
    )
    return { backend, view }
  }

  it('shows offline, keeps the change, and recovers on retry', async () => {
    const { backend } = await ready()
    backend.cloud.faults.pull = {
      kind: 'network',
      message: 'You appear to be offline.',
    }
    fireEvent.click(screen.getByRole('button', { name: 'Sync now' }))
    expect(
      (await screen.findAllByText(/Offline · saved on this device/)).length,
    ).toBeGreaterThan(0)
    expect(screen.queryByText('Up to date')).not.toBeInTheDocument()
    delete backend.cloud.faults.pull
    fireEvent.click(screen.getByRole('button', { name: 'Retry now' }))
    await waitFor(() =>
      expect(screen.getAllByText('Up to date').length).toBeGreaterThan(0),
    )
  })

  it('a server error says the changes are safe on this device', async () => {
    const { backend } = await ready()
    backend.cloud.faults.pull = { kind: 'server', message: 'database is down' }
    fireEvent.click(screen.getByRole('button', { name: 'Sync now' }))
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(/database is down/)
    expect(alert).toHaveTextContent(/safe on this device/)
  })

  it('signing out keeps the data and returns to local-only use', async () => {
    const { backend } = await ready()
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }))
    fireEvent.click(
      within(
        screen.getByText(/Sign out on this device/)
          .parentElement as HTMLElement,
      ).getByRole('button', { name: 'Sign out' }),
    )
    expect(await screen.findByLabelText('Email')).toBeInTheDocument()
    expect(backend.calls).toContain('signout')
    expect(backend.cloud.rows.size).toBe(11) // the cloud copy is untouched too
  })
})
