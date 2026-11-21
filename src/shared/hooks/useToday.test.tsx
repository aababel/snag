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

describe('useToday in Los Angeles around daylight-saving changes', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('rolls over at local midnight when the clocks go back (Nov 1 to Nov 2, 2026)', () => {
    // 23:59:40 PST on Nov 1, expressed in UTC.
    vi.setSystemTime(new Date('2026-11-02T07:59:40.000Z'))
    render(<Today />)
    expect(screen.getByText('2026-11-01')).toBeInTheDocument()
    act(() => {
      vi.advanceTimersByTime(30_000)
    })
    expect(screen.getByText('2026-11-02')).toBeInTheDocument()
  })

  it('shows the 25-hour day on Nov 1 as one day, not two', () => {
    // 01:30 PDT (first pass) and 01:30 PST (second pass) are the same date.
    vi.setSystemTime(new Date('2026-11-01T08:30:00.000Z'))
    render(<Today />)
    expect(screen.getByText('2026-11-01')).toBeInTheDocument()
    act(() => {
      vi.setSystemTime(new Date('2026-11-01T09:30:00.000Z'))
      vi.advanceTimersByTime(30_000)
    })
    expect(screen.getByText('2026-11-01')).toBeInTheDocument()
  })

  it('rolls over at local midnight when the clocks go forward (Mar 7 to Mar 8, 2026)', () => {
    vi.setSystemTime(new Date('2026-03-08T07:59:40.000Z')) // 23:59:40 PST Mar 7
    render(<Today />)
    expect(screen.getByText('2026-03-07')).toBeInTheDocument()
    act(() => {
      vi.advanceTimersByTime(30_000)
    })
    expect(screen.getByText('2026-03-08')).toBeInTheDocument()
  })

  it('does not call it tomorrow at 23:30 local just because UTC has moved on', () => {
    vi.setSystemTime(new Date('2026-11-21T07:30:00.000Z')) // 23:30 PST Nov 20
    render(<Today />)
    expect(screen.getByText('2026-11-20')).toBeInTheDocument()
  })
})
