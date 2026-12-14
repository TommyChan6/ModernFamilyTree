// The lore hand-off: following a person link in a profile, the chip's avatar
// flies into the new person's portrait card while the page cross-fades to
// them (FLIP — the ghost is laid out at the card's FINAL box and animated from
// the chip's box with transform only). Reduced motion: no flight, a cut.

const reduce = () =>
  typeof window !== 'undefined' &&
  window.matchMedia &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** An element's box without the transforms its entrance animations are
 *  playing (offset* ignore transforms), in viewport px. */
function layoutRect(el) {
  let x = 0
  let y = 0
  let node = el
  while (node) {
    x += node.offsetLeft
    y += node.offsetTop
    const parent = node.offsetParent
    // scroll offsets of the scrollers between here and the offset parent
    for (let p = node.parentElement; p && p !== parent; p = p.parentElement) {
      x -= p.scrollLeft
      y -= p.scrollTop
    }
    if (parent) {
      x += parent.clientLeft - parent.scrollLeft
      y += parent.clientTop - parent.scrollTop
    }
    node = parent
  }
  return { left: x, top: y, width: el.offsetWidth, height: el.offsetHeight }
}

/**
 * Fly `fromEl` (a chip / row avatar) into the element `findTarget()` returns
 * once the next person's page has mounted. Call it right BEFORE navigating.
 */
export function flipAvatarTo(fromEl, findTarget, { duration = 640 } = {}) {
  if (!fromEl || reduce()) return
  const src = fromEl.matches?.('.lore-chip') ? fromEl.querySelector('.lore-chip-av') : fromEl
  if (!src) return
  const r0 = src.getBoundingClientRect()
  if (!r0.width) return
  const img = src.querySelector('img')
  const ghost = document.createElement('div')
  ghost.className = 'lore-flip-ghost'
  ghost.setAttribute('aria-hidden', 'true')
  if (img) {
    const copy = document.createElement('img')
    copy.src = img.currentSrc || img.src
    copy.alt = ''
    ghost.appendChild(copy)
  } else {
    ghost.textContent = src.textContent || ''
  }
  const cs = getComputedStyle(src)
  Object.assign(ghost.style, {
    left: r0.left + 'px',
    top: r0.top + 'px',
    width: r0.width + 'px',
    height: r0.height + 'px',
    background: cs.backgroundColor,
    color: cs.color
  })
  document.body.appendChild(ghost)

  // Two frames: the selection change renders the new page, then it lays out.
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      const target = findTarget()
      if (!target || !target.offsetWidth) {
        ghost.animate([{ opacity: 1 }, { opacity: 0, transform: 'scale(0.6)' }], {
          duration: 220,
          easing: 'ease-out'
        }).onfinish = () => ghost.remove()
        return
      }
      const r1 = layoutRect(target)
      const radius = getComputedStyle(target).borderRadius || '18px'
      // Lay the ghost out at the target's final box…
      Object.assign(ghost.style, {
        left: r1.left + 'px',
        top: r1.top + 'px',
        width: r1.width + 'px',
        height: r1.height + 'px',
        fontSize: Math.round(r1.width * 0.3) + 'px'
      })
      // …and play it back from the chip: uniform scale, centre to centre.
      const s = r0.width / r1.width
      const dx = r0.left + r0.width / 2 - (r1.left + r1.width / 2)
      const dy = r0.top + r0.height / 2 - (r1.top + r1.height / 2)
      const start = `translate(${dx}px, ${dy}px) scale(${s})`
      const flight = ghost.animate(
        [
          { transform: start, borderRadius: '50%', opacity: 1 },
          { transform: 'none', borderRadius: radius, opacity: 1, offset: 0.8 },
          { transform: 'none', borderRadius: radius, opacity: 0 }
        ],
        { duration, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' }
      )
      // the real card waits under the ghost, then takes over
      target.animate([{ opacity: 0 }, { opacity: 0, offset: 0.72 }, { opacity: 1 }], {
        duration,
        easing: 'linear'
      })
      flight.onfinish = () => ghost.remove()
      flight.oncancel = () => ghost.remove()
    })
  )
}
