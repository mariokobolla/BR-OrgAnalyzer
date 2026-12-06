import {
  Briefcase,
  Building,
  CirclePlus,
  Scale,
  TrendingDown,
  TriangleAlert,
  UserMinus,
  UserPlus,
  UserRoundSearch,
  Users,
  Zap,
  type LucideIcon,
} from 'lucide-react'
import type { DiffFinding, FindingKind } from '../types.ts'

interface FindingStyle {
  /** Farben des Badges */
  badge: string
  /** Rahmen und Hintergrund der Kachel */
  tile: string
  icon: LucideIcon
}

/** Gelb = Versetzung (§ 99), Grün = neue Stelle, Lila = Höhergruppierung, Petrol = Fremdpersonal. */
export const FINDING_STYLES: Record<FindingKind, FindingStyle> = {
  VERSETZUNG_99: {
    badge: 'bg-yellow-100 text-yellow-900 ring-yellow-500/70',
    tile: 'border-yellow-400 bg-yellow-50',
    icon: TriangleAlert,
  },
  HOEHERGRUPPIERUNG: {
    badge: 'bg-purple-100 text-purple-900 ring-purple-500/60',
    tile: 'border-purple-400 bg-purple-50',
    icon: Zap,
  },
  RUECKGRUPPIERUNG: {
    badge: 'bg-rose-100 text-rose-900 ring-rose-500/60',
    tile: 'border-rose-400 bg-rose-50',
    icon: TrendingDown,
  },
  EINGRUPPIERUNG: {
    badge: 'bg-violet-100 text-violet-900 ring-violet-500/60',
    tile: 'border-violet-400 bg-violet-50',
    icon: Scale,
  },
  NEUE_STELLE_93: {
    badge: 'bg-green-100 text-green-900 ring-green-600/60',
    tile: 'border-green-500 bg-green-50',
    icon: CirclePlus,
  },
  ZUGANG_99: {
    badge: 'bg-green-100 text-green-900 ring-green-600/60',
    tile: 'border-green-500 bg-green-50',
    icon: UserPlus,
  },
  FUEHRUNGSSPANNE: {
    badge: 'bg-orange-100 text-orange-900 ring-orange-500/60',
    tile: 'border-orange-400 bg-orange-50',
    icon: Users,
  },
  WEGFALL: {
    badge: 'bg-red-100 text-red-900 ring-red-500/60',
    tile: 'border-red-400 bg-red-50',
    icon: UserMinus,
  },
  FREMDPERSONAL_92: {
    badge: 'bg-teal-100 text-teal-900 ring-teal-600/60',
    tile: 'border-teal-500 bg-teal-50',
    icon: Building,
  },
  STELLENAENDERUNG: {
    badge: 'bg-sky-100 text-sky-900 ring-sky-500/60',
    tile: 'border-sky-400 bg-sky-50',
    icon: Briefcase,
  },
  VERBLEIB_POOL: {
    badge: 'bg-amber-100 text-amber-900 ring-amber-500/60',
    tile: 'border-amber-400 bg-amber-50',
    icon: UserRoundSearch,
  },
}

/** Badge für Änderungen außerhalb der BR-Zuständigkeit. */
export const OUTSIDE_BADGE = 'bg-slate-100 text-slate-600 ring-slate-400/60'

/** Bestimmt bei mehreren Prüfpunkten, welcher die Kachelfarbe vorgibt. */
const TILE_PRIORITY: readonly FindingKind[] = [
  'NEUE_STELLE_93',
  'ZUGANG_99',
  'VERSETZUNG_99',
  'HOEHERGRUPPIERUNG',
  'RUECKGRUPPIERUNG',
  'EINGRUPPIERUNG',
  'FREMDPERSONAL_92',
  'WEGFALL',
  'STELLENAENDERUNG',
  'FUEHRUNGSSPANNE',
]

export function tileStyle(findings: readonly DiffFinding[], isBrRelevant: boolean): string {
  const relevant = findings.filter((finding) => finding.brRelevant)
  const kind = TILE_PRIORITY.find((candidate) => relevant.some((finding) => finding.kind === candidate))
  if (kind) return FINDING_STYLES[kind].tile
  if (findings.length > 0) return 'border-dashed border-slate-400 bg-slate-50'
  return isBrRelevant ? 'border-slate-200 bg-white' : 'border-slate-200 bg-slate-50'
}
