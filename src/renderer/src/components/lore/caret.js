// Where a character offset sits inside a <textarea>, in px from the textarea's
// content box (scroll not subtracted), via a hidden mirror div that copies
// the textarea's text metrics. Used to anchor the [[ autocomplete at the caret.

const COPY = [
  'boxSizing',
  'width',
  'paddingTop',
  'paddingRight',
  'paddingBottom',
  'paddingLeft',
  'borderTopWidth',
  'borderRightWidth',
  'borderBottomWidth',
  'borderLeftWidth',
  'fontFamily',
  'fontSize',
  'fontWeight',
  'fontStyle',
  'letterSpacing',
  'lineHeight',
  'tabSize',
  'textTransform',
  'wordSpacing',
  'textIndent'
]

let mirror = null

/** { x, y, line } — the top-left of the character at `pos`, and the line height. */
export function caretOffset(textarea, pos) {
  if (!mirror) {
    mirror = document.createElement('div')
    mirror.setAttribute('aria-hidden', 'true')
    Object.assign(mirror.style, {
      position: 'absolute',
      visibility: 'hidden',
      top: '0',
      left: '-9999px',
      whiteSpace: 'pre-wrap',
      overflowWrap: 'break-word',
      overflow: 'hidden'
    })
    document.body.appendChild(mirror)
  }
  const cs = getComputedStyle(textarea)
  for (const k of COPY) mirror.style[k] = cs[k]
  mirror.style.width = textarea.clientWidth + 'px'
  mirror.style.boxSizing = 'border-box'
  mirror.style.borderWidth = '0'
  mirror.textContent = textarea.value.slice(0, pos)
  const mark = document.createElement('span')
  mark.textContent = textarea.value.slice(pos, pos + 1) || '.'
  mirror.appendChild(mark)
  const lineH = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.5 || 20
  return { x: mark.offsetLeft, y: mark.offsetTop, line: lineH }
}
