import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { renderApp } from '../shared/test/renderApp'

describe('App shell', () => {
  it('shows the home page with a main navigation', async () => {
    renderApp('/')
    expect(
      await screen.findByRole('heading', { name: 'Home' }),
    ).toBeInTheDocument()
    expect(
      screen.getAllByRole('navigation', { name: 'Main' }).length,
    ).toBeGreaterThan(0)
  })

  it.each([
    ['/lists', 'Lists'],
    ['/purchases', 'Purchases'],
    ['/settings', 'Settings'],
  ])('renders %s', async (path, heading) => {
    renderApp(path)
    expect(
      await screen.findByRole('heading', { name: heading, level: 1 }),
    ).toBeInTheDocument()
  })

  it('has no Calendar tab: the calendar is part of Home', async () => {
    renderApp('/')
    await screen.findByRole('heading', { name: 'Home', level: 1 })
    for (const nav of screen.getAllByRole('navigation', { name: 'Main' })) {
      expect(within(nav).queryByRole('link', { name: 'Calendar' })).toBeNull()
      expect(
        within(nav)
          .getAllByRole('link')
          .map((link) => link.textContent),
      ).toEqual(['Home', 'Lists', 'Purchases', 'Settings'])
    }
    // The calendar grid is on Home.
    expect(
      screen.getAllByRole('button', { name: /^[A-Z][a-z]{2} \d+, \d{4}/ })
        .length,
    ).toBeGreaterThan(27)
  })

  it('redirects the old /calendar address to Home', async () => {
    renderApp('/calendar')
    expect(
      await screen.findByRole('heading', { name: 'Home', level: 1 }),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('heading', { name: 'Calendar', level: 1 }),
    ).toBeNull()
  })

  it('keeps a selected-day query parameter working through the redirect', async () => {
    renderApp('/calendar?date=2026-11-25')
    expect(
      await screen.findByRole('heading', { name: 'Nov 25, 2026', level: 2 }),
    ).toBeInTheDocument()
    // The calendar grid is on Home.
    expect(
      screen.getAllByRole('button', { name: /^[A-Z][a-z]{2} \d+, \d{4}/ })
        .length,
    ).toBeGreaterThan(27)
  })

  it('ignores a malformed or impossible date parameter', async () => {
    for (const date of ['nope', '2026-02-31', '2026-13-01', '']) {
      const { unmount } = renderApp(`/?date=${date}`)
      await screen.findByRole('heading', { name: 'Home', level: 1 })
      expect(
        screen.queryByRole('heading', { name: /\d{4}$/, level: 2 })
          ?.textContent,
      ).toMatch(/^[A-Z][a-z]+ \d{4}$/) // only the month heading, no day agenda
      unmount()
    }
  })

  it('shows a friendly page for unknown routes', async () => {
    renderApp('/nope')
    expect(
      await screen.findByRole('heading', { name: 'Page not found' }),
    ).toBeInTheDocument()
  })
})

describe('theme preference', () => {
  it('applies and persists the chosen theme', async () => {
    const { store } = renderApp('/settings')

    fireEvent.click(await screen.findByRole('radio', { name: 'Dark' }))

    await waitFor(() =>
      expect(document.documentElement.dataset.theme).toBe('dark'),
    )
    await waitFor(async () => {
      const saved = await store.read('theme', (v) => ({
        ok: true as const,
        value: v,
      }))
      expect(saved).toEqual({ ok: true, value: 'dark' })
    })
  })
})
