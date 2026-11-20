import { act, render, screen } from '@testing-library/react'
import { useToday } from './useToday'

function Today() {
  return <p>{useToday()}</p>
}

describe('useToday', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('moves to the next day after local midnight without any interaction', () => {
    vi.setSystemTime(new Date(2026, 10, 19, 23, 59, 30))
    render(<Today />)
    expect(screen.getByText('2026-11-19')).toBeInTheDocument()

    act(() => {
      vi.advanceTimersByTime(60_000)
    })
    expect(screen.getByText('2026-11-20')).toBeInTheDocument()
  })

  it('refreshes when the page becomes visible again', () => {
    vi.setSystemTime(new Date(2026, 10, 19, 22, 0, 0))
    render(<Today />)

    // The device slept through midnight; timers did not run.
    vi.setSystemTime(new Date(2026, 10, 20, 8, 0, 0))
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    expect(screen.getByText('2026-11-20')).toBeInTheDocument()
  })

  it('refreshes on window focus and stops listening when unmounted', () => {
    vi.setSystemTime(new Date(2026, 10, 19, 22, 0, 0))
    const view = render(<Today />)
    vi.setSystemTime(new Date(2026, 10, 20, 8, 0, 0))
    act(() => {
      window.dispatchEvent(new Event('focus'))
    })
    expect(screen.getByText('2026-11-20')).toBeInTheDocument()
    view.unmount()
    expect(vi.getTimerCount()).toBe(0)
  })
})
