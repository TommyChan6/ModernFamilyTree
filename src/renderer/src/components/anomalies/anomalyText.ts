// Display text for anomalies (shared by the editor, the Focus-pane section,
// menus, the roster badge and the profile). The data layer stores ids; the
// words come from the `anomalies.*` i18n block at render time.
import { translate as t } from '../../i18n'
import { anomalyKind, anomalyRole, yearOf } from '../../../../shared/anomalies'
import type { Anomaly } from '../../../../shared/types'

/** The kind's full name ("One soul, two bodies"). */
export function kindName(kind: string): string {
  return t(`anomalies.kinds.${anomalyKind(kind).id}.name`)
}
/** The kind's short name ("Twin soul"). */
export function kindShort(kind: string): string {
  return t(`anomalies.kinds.${anomalyKind(kind).id}.short`)
}
/** An anomaly's title: its own name, else its kind's name. */
export function anomalyTitle(a: Pick<Anomaly, 'name' | 'kind'>): string {
  return (a.name || '').trim() || kindName(a.kind)
}
/** The role the member at `index` plays ("Soul", "Life 2"). */
export function roleLabel(a: Pick<Anomaly, 'kind'>, index: number): string {
  return t(`anomalies.roles.${anomalyRole(a, index)}`, { n: index + 1 })
}
/** The role a person plays in an anomaly ('' when not a member). */
export function roleOf(a: Pick<Anomaly, 'kind' | 'person_ids'>, personId: string): string {
  const i = a.person_ids.indexOf(personId)
  return i < 0 ? '' : roleLabel(a, i)
}

const yr = (d: Anomaly['when']): string => {
  const y = yearOf(d)
  return y == null ? t('anomalies.canvas.unknown') : String(y)
}

/** One line of dates: the jumps ("1888 → 2024 · 2030 → 1066") or the span
 *  ("Since 1920" / "1920 – 1935"); '' when there are none. */
export function anomalyDates(a: Anomaly): string {
  const kind = anomalyKind(a.kind)
  if (kind.dates === 'jumps') {
    return (a.jumps || [])
      .map((j) => t('anomalies.canvas.jump', { from: yr(j.from), to: yr(j.to) }))
      .join(' · ')
  }
  if (kind.dates === 'span') {
    if (!a.when && !a.until) return ''
    if (a.when && !a.until) return t('anomalies.canvas.entered', { year: yr(a.when) })
    return `${yr(a.when)} – ${yr(a.until)}`
  }
  return ''
}
