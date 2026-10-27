import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative, sep } from 'node:path'

// Source-level WCAG guard rails (the same style as uiIcons.test.js: a plain file
// scan, no DOM). They pin the rules the accessibility pass established so they
// can't quietly regress. Each rule lists its deliberate exceptions inline.
const ROOT = join(process.cwd(), 'src', 'renderer', 'src')

function walk(dir, out = []) {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f)
    if (statSync(p).isDirectory()) walk(p, out)
    else out.push(p)
  }
  return out
}
const rel = (p) => relative(ROOT, p).split(sep).join('/')
const FILES = walk(ROOT)
const VUE = FILES.filter((f) => f.endsWith('.vue'))
const read = (f) => readFileSync(f, 'utf8')

/** The <template> part of an SFC (style/script blocks removed). */
function templateOf(src) {
  return src.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<script[\s\S]*?<\/script>/g, '')
}

/** Opening tags in markup: [{ name, attrs, index }] — quote-aware, so `=>` in attributes is safe. */
function openTags(markup) {
  const tags = []
  const re = /<([a-zA-Z][\w-]*)/g
  let m
  while ((m = re.exec(markup))) {
    let i = re.lastIndex
    let quote = null
    while (i < markup.length) {
      const c = markup[i]
      if (quote) {
        if (c === quote) quote = null
      } else if (c === '"' || c === "'") quote = c
      else if (c === '>') break
      i++
    }
    tags.push({ name: m[1], attrs: markup.slice(re.lastIndex, i), index: m.index })
    re.lastIndex = i
  }
  return tags
}
const line = (src, index) => src.slice(0, index).split('\n').length

describe('canvas elements', () => {
  it('every <canvas> is either hidden from AT or has a role', () => {
    const bad = []
    for (const f of VUE) {
      const src = read(f)
      const tpl = templateOf(src)
      for (const t of openTags(tpl)) {
        if (t.name !== 'canvas') continue
        if (/aria-hidden|\brole\s*=|:role\s*=/.test(t.attrs)) continue
        bad.push(`${rel(f)}:${line(tpl, t.index)}`)
      }
    }
    expect(bad).toEqual([])
  })
})

describe('click targets', () => {
  const NON_INTERACTIVE = new Set([
    'div',
    'span',
    'li',
    'article',
    'section',
    'g',
    'path',
    'svg',
    'td',
    'tr',
    'p',
    'img'
  ])
  // @click.self / @click.stop are backdrops and propagation guards, not controls.
  const CLICK = /@click(?!\.self|\.stop\b)|v-on:click(?!\.self|\.stop\b)/
  // `data-click-redundant` marks a mouse convenience (stage, card, delegated grid) whose
  // action is also reachable through a real keyboard-operable control inside it.
  const KEYBOARD =
    /data-click-redundant|v-clickable|\brole\s*=|:role\s*=|@keydown|@keyup|@keypress|tabindex|aria-hidden/

  it('no div/span/li/svg shape handles @click without a role, tabindex, key handler or v-clickable', () => {
    const bad = []
    for (const f of VUE) {
      const tpl = templateOf(read(f))
      for (const t of openTags(tpl)) {
        if (!NON_INTERACTIVE.has(t.name)) continue
        if (CLICK.test(t.attrs) && !KEYBOARD.test(t.attrs))
          bad.push(`${rel(f)}:${line(tpl, t.index)} <${t.name}>`)
      }
    }
    expect(bad).toEqual([])
  })
})

describe('form fields', () => {
  it('password inputs never disable autocomplete', () => {
    const bad = []
    for (const f of VUE) {
      const tpl = templateOf(read(f))
      for (const t of openTags(tpl)) {
        if (t.name !== 'input' || !/type\s*=\s*["']password["']/.test(t.attrs)) continue
        if (/autocomplete\s*=\s*["']off["']/.test(t.attrs))
          bad.push(`${rel(f)}:${line(tpl, t.index)}`)
      }
    }
    expect(bad).toEqual([])
  })

  it('static <img> elements declare alt text', () => {
    const bad = []
    for (const f of VUE) {
      const tpl = templateOf(read(f))
      for (const t of openTags(tpl)) {
        if (t.name === 'img' && !/(^|\s):?alt\b|v-bind=/.test(t.attrs))
          bad.push(`${rel(f)}:${line(tpl, t.index)}`)
      }
    }
    expect(bad).toEqual([])
  })
})

describe('styles', () => {
  const STYLED = FILES.filter((f) => f.endsWith('.vue') || f.endsWith('.css'))
  const styleBlocks = (f) =>
    f.endsWith('.css')
      ? read(f)
      : [...read(f).matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join('\n')

  // Purely decorative glyphs (sparkles, the circular seal lettering) are not
  // readable text; everything else must stay at or above the 11px floor.
  const DECORATIVE = /spark|seal-arc/

  it('no readable text below 11px', () => {
    const bad = []
    for (const f of STYLED) {
      const css = styleBlocks(f).replace(/\/\*[\s\S]*?\*\//g, '')
      for (const rule of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
        if (DECORATIVE.test(rule[1])) continue
        for (const m of rule[2].matchAll(/font-size:\s*(\d+(?:\.\d+)?)px/g)) {
          if (parseFloat(m[1]) < 11)
            bad.push(`${rel(f)}: ${rule[1].trim().replace(/\s+/g, ' ')} ${m[0]}`)
        }
      }
    }
    expect(bad).toEqual([])
  })

  it('a rule that removes the outline provides a focus style for the same element', () => {
    const bad = []
    for (const f of STYLED) {
      // `/* a11y:focus-managed — why */` marks a rule whose element is not a tab stop of its
      // own, or whose focus ring is drawn by a parent (:focus-within).
      const css = styleBlocks(f)
        .replace(/\/\*\s*a11y:focus-managed[\s\S]*?\*\//g, '--a11y-focus-managed: 1;')
        .replace(/\/\*[\s\S]*?\*\//g, '')
      const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({
        sel: m[1].trim(),
        body: m[2]
      }))
      const focusSelectors = rules.filter((r) => /:focus/.test(r.sel)).map((r) => r.sel)
      for (const r of rules) {
        if (!/outline:\s*(none|0)\b/.test(r.body)) continue
        if (/--a11y-focus-managed/.test(r.body)) continue
        if (/:focus/.test(r.sel)) continue // the rule IS a focus state (e.g. :focus { outline: none; box-shadow… })
        // Every comma-part of the selector needs a matching :focus rule on its last class/tag.
        for (const part of r.sel.split(',')) {
          const base = (part.match(/[.#][\w-]+|(?<![\w-])[a-z][\w-]*(?![\w-])/gi) || []).pop()
          if (!base) continue
          if (!focusSelectors.some((s) => s.includes(base)))
            bad.push(`${rel(f)}: ${part.trim().replace(/\s+/g, ' ')}`)
        }
      }
    }
    expect(bad).toEqual([])
  })
})
