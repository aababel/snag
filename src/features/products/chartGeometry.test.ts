import { makeObservation } from '../../shared/test/factories'
import { buildChart } from './chartGeometry'

const size = {
  width: 300,
  height: 200,
  padding: { top: 10, right: 10, bottom: 30, left: 40 },
}

describe('buildChart', () => {
  it('returns an empty chart for no data', () => {
    expect(buildChart([], null, size)).toEqual({
      points: [],
      targetY: null,
      minCents: 0,
      maxCents: 0,
      path: '',
    })
  })

  it('maps dates linearly to x and higher prices to smaller y', () => {
    const history = [
      makeObservation({ observedOn: '2026-11-01', observedCents: 10000 }),
      makeObservation({ observedOn: '2026-11-11', observedCents: 20000 }),
      makeObservation({ observedOn: '2026-11-21', observedCents: 15000 }),
    ]
    const chart = buildChart(history, null, size)
    const [a, b, c] = chart.points
    expect(a?.x).toBe(40)
    expect(c?.x).toBe(290)
    expect(b?.x).toBe(165) // midpoint of the date range
    expect((b?.y ?? 0) < (a?.y ?? 0)).toBe(true)
    expect(chart.path.startsWith('M 40.0')).toBe(true)
    expect(chart.path.split('L')).toHaveLength(3)
  })

  it('centres a single observation and keeps it inside the plot', () => {
    const chart = buildChart(
      [makeObservation({ observedCents: 9000 })],
      null,
      size,
    )
    expect(chart.points[0]?.x).toBe(165)
    const y = chart.points[0]?.y ?? -1
    expect(y).toBeGreaterThanOrEqual(10)
    expect(y).toBeLessThanOrEqual(170)
  })

  it('includes the target in the y range so its line is drawn', () => {
    const history = [makeObservation({ observedCents: 20000 })]
    const chart = buildChart(history, 14500, size)
    expect(chart.targetY).not.toBeNull()
    expect(chart.minCents).toBeLessThanOrEqual(14500)
    expect((chart.targetY ?? 0) > (chart.points[0]?.y ?? 0)).toBe(true)
  })

  it('draws only the target when there are no observations', () => {
    const chart = buildChart([], 14500, size)
    expect(chart.points).toEqual([])
    expect(chart.targetY).not.toBeNull()
  })
})
