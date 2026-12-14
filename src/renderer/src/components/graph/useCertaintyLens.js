// The graph's CERTAINTY LENS (sources.ts confidence) + the always-on dotted
// look of uncertain bonds.
//
//  - Off: an uncertain bond (confidence < certain) runs DOTTED (the line
//    shader's bead body; sparser per step, packed into the existing aDash —
//    no new attribute) and a touch fainter. "Ended" stays dashed.
//  - On (graph Relationships pane switch / palette): solid facts stay crisp,
//    shaky bonds dissolve into stippled dots in the step colour and fade with
//    their confidence, and people whose facts are uncertain ring in the step
//    colour and recede a little. Turning it on ripples outward from the
//    selected person (hop rank → the renderer's setRankReveal, so the reveal
//    costs one restyle, not one per frame).
//
// Every map here is rebuilt only when the data / toggle / theme changes;
// linkVisual / nodeVisual just read them.
import { computed, watch } from 'vue'
import { certaintyColor, linkCertainty, nodeCertainty, rippleRanks } from '../sources/certainty'
import { confidenceLevel } from '../../../../shared/sources'

const STEP_MS = 120
const DUR_MS = 420
const reduced = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

export function useCertaintyLens({ store, ctx, spaceActive, markNodeStyles, markLinkStyles }) {
  const active = computed(() => store.certaintyLens && !spaceActive.value)

  /** rel id → LinkCertainty (uncertain bonds only). */
  const linkLooks = computed(() => {
    const out = new Map()
    for (const r of store.relationships) {
      const lc = linkCertainty(r.confidence)
      if (lc) out.set(r.id, lc)
    }
    return out
  })

  /** person id → { level, c } for people with any uncertain value (lens only). */
  const nodeLooks = computed(() => {
    if (!active.value) return null
    const slots = {}
    for (const d of store.fieldDefs) if (d.slot && !slots[d.slot]) slots[d.slot] = d.id
    const out = new Map()
    for (const [pid, rows] of store.fieldValuesOf) {
      const nc = nodeCertainty([...rows.values()], slots)
      if (nc.weakest != null) out.set(pid, { level: confidenceLevel(nc.weakest), c: nc.weakest })
    }
    return out
  })

  const counts = computed(() => {
    if (!active.value) return null
    const c = [0, 0, 0, 0]
    for (const r of store.relationships) c[linkLooks.value.get(r.id)?.level || 0]++
    return { links: c, people: nodeLooks.value?.size || 0 }
  })

  // ── the ripple ────────────────────────────────────────────────────────────
  let ranks = null // person id → hop rank while a reveal runs
  let revealT0 = 0
  let raf = 0
  function startRipple() {
    if (reduced() || !ctx.renderer) return
    let from = store.selectedPersonId
    if (!from) {
      // Nobody selected: ripple from the best-connected person.
      const deg = new Map()
      for (const r of store.relationships) {
        deg.set(r.person_a_id, (deg.get(r.person_a_id) || 0) + 1)
        deg.set(r.person_b_id, (deg.get(r.person_b_id) || 0) + 1)
      }
      let best = -1
      for (const [id, n] of deg) if (n > best) ((best = n), (from = id))
    }
    if (!from) return
    ranks = rippleRanks(from, store.relationships, 10)
    revealT0 = performance.now()
    ctx.renderer.setRankReveal({
      t0: revealT0,
      step: STEP_MS,
      dur: DUR_MS,
      nodeFloor: 0.1,
      linkFloor: 0.05
    })
    cancelAnimationFrame(raf)
    const total = 11 * STEP_MS + DUR_MS + 60
    const tick = () => {
      if (performance.now() - revealT0 < total && active.value) {
        ctx.renderer?.requestRedraw()
        raf = requestAnimationFrame(tick)
        return
      }
      ranks = null
      revealT0 = 0
      ctx.renderer?.setRankReveal(null)
      markNodeStyles()
      markLinkStyles()
    }
    raf = requestAnimationFrame(tick)
  }
  const rankOf = (id) => (ranks ? Math.min(ranks.get(id) ?? 10, 10) : null)

  // ── what linkVisual / nodeVisual read ─────────────────────────────────────
  /** Dotted look for an uncertain bond (lens on or off), or null. Mutates the
   *  passed style fields through the returned patch. */
  function linkPatch(d) {
    const lc = linkLooks.value.get(d.id)
    const on = active.value
    if (!lc) {
      if (!on) return null
      // Lens on: a certain bond stays crisp — a little stronger than usual.
      return {
        certain: true,
        revealRank: ranks ? Math.max(rankOf(d.person_a_id), rankOf(d.person_b_id)) : null
      }
    }
    const light = store.isLightTheme
    const patch = {
      certain: false,
      body: 'dotted',
      // A NEGATIVE dash length is a spacing multiplier: round beads on plain
      // lines, spaced ink dots (点) on brush strokes — never the ended dash.
      dashLen: -lc.spacing,
      dashGap: 0,
      opacity: lc.opacity,
      color: null,
      revealRank: null
    }
    if (on) {
      patch.color = certaintyColor(lc.level, light)
      patch.opacity = 0.18 + 0.55 * (1 - lc.level / 4)
      patch.revealRank = ranks ? Math.max(rankOf(d.person_a_id), rankOf(d.person_b_id)) : null
    }
    return patch
  }

  /** Lens-only node look: { ring, opacityMul, revealRank } or null. */
  function nodePatch(n) {
    if (!active.value) return null
    const nl = nodeLooks.value?.get(n.id)
    const revealRank = ranks ? rankOf(n.id) : null
    if (!nl) return { ring: null, opacityMul: 1, revealRank }
    return {
      ring: certaintyColor(nl.level, store.isLightTheme),
      opacityMul: 0.5 + 0.5 * (1 - nl.level / 4),
      revealRank
    }
  }

  watch(active, (on) => {
    markNodeStyles()
    markLinkStyles()
    if (on) startRipple()
    else {
      cancelAnimationFrame(raf)
      ranks = null
      ctx.renderer?.setRankReveal(null)
    }
  })
  watch([linkLooks, nodeLooks, () => store.isLightTheme], () => {
    markNodeStyles()
    markLinkStyles()
  })

  return { active, counts, linkPatch, nodePatch, startRipple }
}
