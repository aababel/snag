import {
  Ban,
  CircleCheck,
  CircleHelp,
  Clock,
  PackageCheck,
  Scale,
  type LucideIcon,
} from 'lucide-react'
import { useState } from 'react'
import { RECOMMENDATION_LABELS, type RecommendationStatus } from '../../domain'

export type ChipKind = RecommendationStatus | 'PURCHASED' | 'SKIPPED'

const LOOKS: Record<
  ChipKind,
  { label: string; icon: LucideIcon; tone: string }
> = {
  BUY_NOW: {
    label: RECOMMENDATION_LABELS.BUY_NOW,
    icon: CircleCheck,
    tone: 'bg-buy-bg text-buy-fg',
  },
  CONSIDER: {
    label: RECOMMENDATION_LABELS.CONSIDER,
    icon: Scale,
    tone: 'bg-consider-bg text-consider-fg',
  },
  WAIT: {
    label: RECOMMENDATION_LABELS.WAIT,
    icon: Clock,
    tone: 'bg-wait-bg text-wait-fg',
  },
  UNKNOWN: {
    label: RECOMMENDATION_LABELS.UNKNOWN,
    icon: CircleHelp,
    tone: 'bg-unknown-bg text-unknown-fg',
  },
  PURCHASED: {
    label: 'Purchased',
    icon: PackageCheck,
    tone: 'bg-buy-bg text-buy-fg',
  },
  SKIPPED: {
    label: 'Skipped',
    icon: Ban,
    tone: 'bg-unknown-bg text-unknown-fg',
  },
}

/**
 * Status is always an icon plus a word, never color alone. The one motion
 * moment in the app: when an item newly becomes Buy now, the chip settles in.
 */
export function StatusChip({ kind }: { kind: ChipKind }) {
  const [shown, setShown] = useState(kind)
  const [settle, setSettle] = useState(false)
  if (shown !== kind) {
    setShown(kind)
    setSettle(kind === 'BUY_NOW')
  }
  const { label, icon: Icon, tone } = LOOKS[kind]
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-chip px-2.5 py-1 text-xs font-medium ${tone} ${settle ? 'animate-settle' : ''}`}
    >
      <Icon aria-hidden="true" size={14} />
      {label}
    </span>
  )
}
