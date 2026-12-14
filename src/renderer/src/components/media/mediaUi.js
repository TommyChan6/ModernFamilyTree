// Small shared bits of the media UI (components/media/).

/** UiIcon name per attachment kind. */
export const KIND_ICONS = { audio: 'audio-lines', video: 'film', pdf: 'file-text' }

/** The record's year as display text ('' when undated). */
export function mediaYear(m) {
  const y = m?.date?.year
  return y == null ? '' : String(y)
}

/** "1 page" / "12 pages" (the i18n layer has no plurals). */
export function pagesLabel(t, n) {
  return n === 1 ? t('media.pageOne') : t('media.pages', { n })
}
