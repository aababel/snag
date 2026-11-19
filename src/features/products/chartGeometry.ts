import type { PriceObservation } from '../../domain'

export interface ChartSize {
  width: number
  height: number
  /** Space reserved for axis labels. */
  padding: { top: number; right: number; bottom: number; left: number }
}

export interface ChartPoint {
  x: number
  y: number
  observation: PriceObservation
}

export interface ChartGeometry {
  points: ChartPoint[]
  /** Y position of the buy target line, or `null` if there is no target. */
  targetY: number | null
  minCents: number
  maxCents: number
  /** Polyline path through the points ("M x y L x y ..."), or "" for none. */
  path: string
}

const DAY_MS = 86_400_000

function dayNumber(isoDate: string): number {
  return Math.round(Date.parse(`${isoDate}T00:00:00Z`) / DAY_MS)
}

/**
 * Pure layout for the price history chart: dates map linearly to x (so a gap of
 * a week looks like a week) and prices to y. The y range always includes the
 * target so the line is visible, with a little headroom.
 * `history` must be oldest first (see `historyFor`).
 */
export function buildChart(
  history: readonly PriceObservation[],
  targetCents: number | null,
  size: ChartSize,
): ChartGeometry {
  const { width, height, padding } = size
  const innerW = width - padding.left - padding.right
  const innerH = height - padding.top - padding.bottom

  const values = history.map((o) => o.observedCents)
  if (targetCents !== null) values.push(targetCents)
  if (values.length === 0) {
    return { points: [], targetY: null, minCents: 0, maxCents: 0, path: '' }
  }

  const low = Math.min(...values)
  const high = Math.max(...values)
  // Equal values would collapse the range; pad by 10% (or $1 minimum).
  const headroom = Math.max(
    Math.round((high - low) * 0.1),
    high === low ? 100 : 0,
  )
  const minCents = Math.max(0, low - headroom)
  const maxCents = high + headroom
  const yFor = (cents: number) =>
    padding.top + innerH - ((cents - minCents) / (maxCents - minCents)) * innerH

  const first = history[0] ? dayNumber(history[0].observedOn) : 0
  const last = history.at(-1) ? dayNumber(history.at(-1)?.observedOn ?? '') : 0
  const span = last - first
  const xFor = (isoDate: string) =>
    span === 0
      ? padding.left + innerW / 2
      : padding.left + ((dayNumber(isoDate) - first) / span) * innerW

  const points = history.map((observation) => ({
    x: xFor(observation.observedOn),
    y: yFor(observation.observedCents),
    observation,
  }))
  const path = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ')

  return {
    points,
    targetY: targetCents === null ? null : yFor(targetCents),
    minCents,
    maxCents,
    path,
  }
}
