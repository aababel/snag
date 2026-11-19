import { fireEvent, screen, waitFor } from '@testing-library/react'
import { renderApp } from '../shared/test/renderApp'

describe('App shell', () => {
  it('shows the home page with a main navigation', () => {
    renderApp('/')
    expect(screen.getByRole('heading', { name: 'Home' })).toBeInTheDocument()
    expect(
      screen.getAllByRole('navigation', { name: 'Main' }).length,
    ).toBeGreaterThan(0)
  })

  it.each([
    ['/lists', 'Lists'],
    ['/calendar', 'Calendar'],
    ['/purchases', 'Purchases'],
    ['/settings', 'Settings'],
  ])('renders %s', (path, heading) => {
    renderApp(path)
    expect(screen.getByRole('heading', { name: heading })).toBeInTheDocument()
  })

  it('shows a friendly page for unknown routes', () => {
    renderApp('/nope')
    expect(
      screen.getByRole('heading', { name: 'Page not found' }),
    ).toBeInTheDocument()
  })
})

describe('theme preference', () => {
  it('applies and persists the chosen theme', async () => {
    const { store } = renderApp('/settings')

    fireEvent.click(screen.getByRole('radio', { name: 'Dark' }))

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
