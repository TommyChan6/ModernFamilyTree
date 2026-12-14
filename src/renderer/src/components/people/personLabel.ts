// Accessible names for the Directory's person tiles. Several mediums encode
// gender (and the departed) by colour/shape alone, so the spoken label carries
// the same facts as text: "Name, Female, b. 1950 – d. 2010".
import { translate as t } from '../../i18n'
import { genderLabel } from '../../lib/dataLabels'
import { yearText } from '../../lib/yearText'

interface PersonLike {
  name?: string | null
  gender?: string | null
  birth?: { year?: number | null } | null
  death?: { year?: number | null } | null
}

/** "b. 1950 – d. 2010" / "b. 1950" / "d. 2010" / '' when no year is known. */
export function lifeSpanLabel(p: PersonLike): string {
  const b = p.birth?.year ? yearText(p.birth) : ''
  const d = p.death?.year ? yearText(p.death) : ''
  if (b && d)
    return `${t('directory.common.born', { year: b })} – ${t('directory.common.died', { year: d })}`
  if (b) return t('directory.common.born', { year: b }) as string
  if (d) return t('directory.common.died', { year: d }) as string
  return ''
}

/** Name + gender text + life span, comma separated (empty parts dropped). */
export function personLabel(
  p: PersonLike,
  opts: { gender?: boolean; life?: boolean } = {}
): string {
  const { gender = true, life = true } = opts
  const parts = [
    p.name || (t('directory.common.unnamed') as string),
    gender ? genderLabel(p.gender) : '',
    life ? lifeSpanLabel(p) : ''
  ]
  return parts.filter(Boolean).join(', ')
}
