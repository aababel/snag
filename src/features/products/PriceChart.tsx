import { formatMoney, type PriceObservation } from '../../domain'
import { formatDate } from '../../domain/dates'
import { buildChart, type ChartSize } from './chartGeometry'

const SIZE: ChartSize = {
  width: 340,
  height: 180,
  padding: { top: 12, right: 16, bottom: 28, left: 64 },
}

/**
 * Price history as a plain SVG line chart. Dates map to x in proportion to the
 * time between them. The dated list under it carries the same information as
 * text, so the chart itself is a summary for sighted users (role="img").
 */
export function PriceChart({
  history,
  targetCents,
}: {
  history: readonly PriceObservation[]
  targetCents: number | null
}) {
  const chart = buildChart(history, targetCents, SIZE)
  const { width, height, padding } = SIZE
  const first = history[0]
  const last = history.at(-1)

  const summary =
    first && last
      ? `Price history: ${history.length} ${history.length === 1 ? 'price' : 'prices'} seen, ` +
        `from ${formatDate(first.observedOn)} to ${formatDate(last.observedOn)}. ` +
        `Latest ${formatMoney(last.observedCents)}.` +
        (targetCents !== null
          ? ` Your target is ${formatMoney(targetCents)}.`
          : '')
      : 'No prices recorded yet.'

  const plotRight = width - padding.right
  const plotBottom = height - padding.bottom
  return (
    <svg
      role="img"
      aria-label={summary}
      viewBox={`0 0 ${width} ${height}`}
      className="h-auto w-full max-w-chart text-xs"
    >
      <line
        x1={padding.left}
        x2={plotRight}
        y1={plotBottom}
        y2={plotBottom}
        className="stroke-line-strong"
      />
      <text
        x={padding.left - 8}
        y={padding.top + 4}
        textAnchor="end"
        className="fill-muted"
      >
        {formatMoney(chart.maxCents)}
      </text>
      <text
        x={padding.left - 8}
        y={plotBottom}
        textAnchor="end"
        className="fill-muted"
      >
        {formatMoney(chart.minCents)}
      </text>

      {chart.targetY !== null && targetCents !== null ? (
        <>
          <line
            x1={padding.left}
            x2={plotRight}
            y1={chart.targetY}
            y2={chart.targetY}
            strokeDasharray="4 4"
            className="stroke-accent"
          />
          <text
            x={padding.left + 4}
            y={chart.targetY - 5}
            textAnchor="start"
            className="fill-accent"
          >
            Target {formatMoney(targetCents)}
          </text>
        </>
      ) : null}

      {chart.points.length > 1 ? (
        <path
          d={chart.path}
          fill="none"
          strokeWidth={2}
          strokeLinejoin="round"
          className="stroke-ink"
        />
      ) : null}
      {chart.points.map((p) => (
        <circle
          key={p.observation.id}
          cx={p.x}
          cy={p.y}
          r={4}
          className="fill-surface stroke-ink"
          strokeWidth={2}
        />
      ))}

      {first ? (
        <text
          x={chart.points[0]?.x ?? padding.left}
          y={height - 8}
          textAnchor={chart.points.length > 1 ? 'start' : 'middle'}
          className="fill-muted"
        >
          {formatDate(first.observedOn, false)}
        </text>
      ) : null}
      {last && chart.points.length > 1 ? (
        <text
          x={plotRight}
          y={height - 8}
          textAnchor="end"
          className="fill-muted"
        >
          {formatDate(last.observedOn, false)}
        </text>
      ) : null}
    </svg>
  )
}
