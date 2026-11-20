import { useEffect, useState } from 'react'
import { toIsoDate } from '../../domain/dates'

/** How often a visible page rechecks the date. Cheap: one `Date` per tick. */
const CHECK_EVERY_MS = 30_000

/**
 * Today's local date as `YYYY-MM-DD`, kept current. A page left open overnight
 * (or a phone app resumed the next morning) must not keep showing yesterday as
 * "today", so it re-reads the clock on a timer and whenever the page regains
 * visibility or focus. Timers pause in background tabs, hence the events.
 */
export function useToday(): string {
  const [today, setToday] = useState(() => toIsoDate(new Date()))

  useEffect(() => {
    const update = () => setToday(toIsoDate(new Date()))
    const onVisible = () => {
      if (document.visibilityState === 'visible') update()
    }
    const timer = setInterval(update, CHECK_EVERY_MS)
    window.addEventListener('focus', update)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      clearInterval(timer)
      window.removeEventListener('focus', update)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [])

  return today
}
