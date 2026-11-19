import { formatMoney, type Cents } from '../../domain/money'

/** Money with tabular figures that never wraps mid-amount. */
export function Money({ cents }: { cents: Cents }) {
  return <span className="money">{formatMoney(cents)}</span>
}
