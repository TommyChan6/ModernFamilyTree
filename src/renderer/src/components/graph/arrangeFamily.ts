// Pure "arrange" math shared by the Graph and the Timeline — no D3, Three,
// store or DOM. Two one-click tidy-ups next to Refresh layout:
//
//   • Siblings by age — the children of one father or one mother read in birth
//     order, left → right (eldest first) or right → left. Half-siblings join
//     the same run (they share a parent), so both parents' broods come out in
//     order. Each child carries the partners standing beside them.
//   • Couples together — partners side by side, the man on the left, on the
//     right, or a coin toss per couple.
//
// Both are SCOPED: with people selected only they move (a child also counts
// when one of its parents is selected, so selecting a mother sorts her brood).
//
// The graph works on x positions (y is kept: Generation rows and Birth's year
// axis stay valid); the timeline works on its lane order.

import { toOrdinal } from '../../../../shared/calendarMath'
import type { DateValue, SymmetryRole } from '../../../../shared/types'
import { FAMILY_GAP, NODE_GAP, SPOUSE_GAP } from './familyTreeLayout'

export type SiblingOrder = 'ltr' | 'rtl'
export type CoupleOrder = 'maleLeft' | 'maleRight' | 'random'
export const SIBLING_ORDERS: readonly SiblingOrder[] = ['ltr', 'rtl']
export const COUPLE_ORDERS: readonly CoupleOrder[] = ['maleLeft', 'maleRight', 'random']

export interface ArrangePerson {
  id: string
  gender?: string | null
  birth?: DateValue | null
}
export interface ArrangeRelationship {
  type: string
  person_a_id: string
  person_b_id: string
}
export interface Pt {
  x: number
  y: number
}
export type Scope = ReadonlySet<string> | null | undefined

export interface FamilyIndex {
  byId: Map<string, ArrangePerson>
  parentsOf: Map<string, string[]>
  childrenOf: Map<string, string[]>
  partnersOf: Map<string, string[]>
}

const legacyRoleOf = (type: string): SymmetryRole =>
  type === 'parent_child' || type === 'adopted'
    ? 'vertical'
    : type === 'spouse'
      ? 'horizontal'
      : 'none'

function push(map: Map<string, string[]>, key: string, value: string): void {
  const arr = map.get(key)
  if (!arr) map.set(key, [value])
  else if (!arr.includes(value)) arr.push(value)
}

/** Parents / children / partners from the type registry's symmetryRole, like
 *  the family-tree layout: partners = couples plus unmarried co-parents. */
export function familyIndex(
  persons: readonly ArrangePerson[],
  relationships: readonly ArrangeRelationship[],
  typeRoles?: ReadonlyMap<string, SymmetryRole> | null
): FamilyIndex {
  const byId = new Map<string, ArrangePerson>()
  for (const p of persons) byId.set(p.id, p)
  const parentsOf = new Map<string, string[]>()
  const childrenOf = new Map<string, string[]>()
  const spousesOf = new Map<string, string[]>()
  for (const r of relationships) {
    const a = r.person_a_id
    const b = r.person_b_id
    if (a === b || !byId.has(a) || !byId.has(b)) continue
    const role = typeRoles?.get(r.type) ?? legacyRoleOf(r.type)
    if (role === 'vertical') {
      push(parentsOf, b, a)
      push(childrenOf, a, b)
    } else if (role === 'horizontal') {
      push(spousesOf, a, b)
      push(spousesOf, b, a)
    }
  }
  const partnersOf = new Map<string, string[]>()
  for (const [id, s] of spousesOf) partnersOf.set(id, [...s])
  for (const ps of parentsOf.values()) {
    if (ps.length !== 2 || spousesOf.has(ps[0]) || spousesOf.has(ps[1])) continue
    push(partnersOf, ps[0], ps[1])
    push(partnersOf, ps[1], ps[0])
  }
  return { byId, parentsOf, childrenOf, partnersOf }
}

/** People the selection reaches: the selected ids (null = everyone). */
export function scopeOf(ids: readonly string[] | null | undefined): Set<string> | null {
  return ids && ids.length ? new Set(ids) : null
}

// ── Siblings ────────────────────────────────────────────────────────────────

/** Runs of siblings to sort: children joined by a shared father or mother
 *  (union over shared parents), two or more each. In a scope, a child takes
 *  part when it is selected or one of its parents is. */
export function siblingClusters(index: FamilyIndex, scope?: Scope): string[][] {
  const takesPart = (c: string): boolean => {
    if (!scope) return true
    if (scope.has(c)) return true
    return (index.parentsOf.get(c) ?? []).some((p) => scope.has(p))
  }
  const root = new Map<string, string>()
  const find = (x: string): string => {
    let r = x
    while (root.get(r) !== r) r = root.get(r) as string
    let c = x
    while (c !== r) {
      const next = root.get(c) as string
      root.set(c, r)
      c = next
    }
    return r
  }
  for (const [, kids] of index.childrenOf) {
    const part = kids.filter(takesPart)
    for (const k of part) if (!root.has(k)) root.set(k, k)
    for (let i = 1; i < part.length; i++) {
      const a = find(part[0])
      const b = find(part[i])
      if (a !== b) root.set(b, a)
    }
  }
  const groups = new Map<string, string[]>()
  for (const id of root.keys()) {
    const r = find(id)
    const g = groups.get(r)
    if (g) g.push(id)
    else groups.set(r, [id])
  }
  return [...groups.values()].filter((g) => g.length > 1)
}

/** Birth order, left → right as asked: 'ltr' = eldest on the left, undated at
 *  the young end; 'rtl' mirrors it. Ties keep their current order. */
export function chronoSort(
  ids: readonly string[],
  index: FamilyIndex,
  order: SiblingOrder,
  posOf: (id: string) => number
): string[] {
  const born = (id: string): number => toOrdinal(index.byId.get(id)?.birth) ?? NaN
  const sign = order === 'rtl' ? -1 : 1
  return [...ids].sort((a, b) => {
    const ba = born(a)
    const bb = born(b)
    const da = Number.isFinite(ba)
    const db = Number.isFinite(bb)
    if (da !== db) return (da ? -1 : 1) * sign // undated at the young end
    if (da && ba !== bb) return (ba - bb) * sign
    return posOf(a) - posOf(b)
  })
}

/** Each sibling with the partners standing beside it (not siblings in the same
 *  run, within `reach` of it, not already claimed) — they move as one unit. */
function siblingUnits(
  cluster: readonly string[],
  index: FamilyIndex,
  near: (sib: string, partner: string) => boolean
): Map<string, string[]> {
  const inRun = new Set(cluster)
  const claimed = new Set(cluster)
  const units = new Map<string, string[]>()
  for (const c of cluster) {
    const unit = [c]
    for (const p of index.partnersOf.get(c) ?? []) {
      if (inRun.has(p) || claimed.has(p) || !near(c, p)) continue
      claimed.add(p)
      unit.push(p)
    }
    units.set(c, unit)
  }
  return units
}

// ── Graph: packed family rows ───────────────────────────────────────────────
//
// Both graph arranges re-lay the family rows they touch as packed lists, the
// way a tidy tree is drawn:
//   • each blood child is a unit with the partners joined to it, side by side
//     `spouseGap` apart;
//   • siblings sit `siblingGap` apart (birth order, or their current order for
//     Couples), but never closer than what hangs below them allows: every unit
//     carries the outline of its descendants (left and right edge per row) and
//     cousins keep `familyGap`, so a large brood pushes its uncles aside;
//   • each family is centred under its parents (a couple's midpoint), and the
//     families hanging from one person are ordered by where they hang, so the
//     parent → child lines never cross — half-siblings by different partners
//     stay in separate runs for that reason;
//   • everyone below a re-laid row is re-laid too, so their lines stay short.
// Rows keep their y with `keepY` (Birth: y is the birth year); otherwise each
// row is levelled and partners join their spouse's row. People outside the
// touched families stay where they are.

export interface FamilyPackOptions {
  scope?: Scope
  /** Birth order for each row, or null to keep each row's current order. */
  siblingOrder?: SiblingOrder | null
  /** Sides for each couple, or null to keep their current sides. */
  coupleOrder?: CoupleOrder | null
  /** Partners nearer than this (x) count as together and move as one. */
  reach?: number
  spouseGap?: number
  siblingGap?: number
  familyGap?: number
  keepY?: boolean
  rng?: () => number
}

/** Left and right edge per row, relative to a block's own x. */
type Contour = Map<number, { lo: number; hi: number }>

interface Laid {
  off: Map<string, number>
  contour: Contour
}

interface PackUnit {
  root: string
  members: string[]
  off: Map<string, number>
  fams: PackFamily[]
}

interface PackFamily {
  key: string
  parents: string[]
  kids: string[]
  /** Unit the family hangs from; null = its parents stay where they are. */
  host: PackUnit | null
  /** Where its line leaves: host-relative, or absolute for a root family. */
  attach: number
}

interface PackBlock {
  desired: number
  contour: Contour
  top: number
  parents: readonly string[]
}

const FAM_SEP = '\u0000'

function pushTo<K, V>(map: Map<K, V[]>, key: K, value: V): void {
  const arr = map.get(key)
  if (arr) arr.push(value)
  else map.set(key, [value])
}

const mean = (xs: readonly number[]): number => xs.reduce((s, v) => s + v, 0) / xs.length

function mergeContour(into: Contour, from: Contour, dx: number, dk = 0): void {
  for (const [k, iv] of from) {
    const cur = into.get(k + dk)
    if (!cur) into.set(k + dk, { lo: iv.lo + dx, hi: iv.hi + dx })
    else {
      cur.lo = Math.min(cur.lo, iv.lo + dx)
      cur.hi = Math.max(cur.hi, iv.hi + dx)
    }
  }
}

/** Tight left → right packing: each block's least offset from the first so
 *  that on every row it shares with earlier blocks it clears all of them. */
function tightOffsets(
  blocks: readonly PackBlock[],
  gapOf: (row: number, prev: PackBlock, b: PackBlock) => number
): number[] {
  const at: number[] = []
  const right = new Map<number, number>()
  blocks.forEach((b, i) => {
    let p = i ? at[i - 1] : 0
    if (i) {
      let need = -Infinity
      for (const [k, iv] of b.contour) {
        const r = right.get(k)
        if (r !== undefined) need = Math.max(need, r + gapOf(k, blocks[i - 1], b) - iv.lo)
      }
      if (need > -Infinity) p = need
    }
    at.push(p)
    for (const [k, iv] of b.contour) right.set(k, Math.max(right.get(k) ?? -Infinity, p + iv.hi))
  })
  return at
}

/** Blocks in a fixed order, each as near its `desired` x as the packing
 *  allows (least squares): x_i − offsets_i must not decrease, which pooling
 *  adjacent violators solves exactly. */
function isotonicPlace(desired: readonly number[], offsets: readonly number[]): number[] {
  const val: number[] = []
  const wt: number[] = []
  const len: number[] = []
  for (let i = 0; i < desired.length; i++) {
    val.push(desired[i] - offsets[i])
    wt.push(1)
    len.push(1)
    while (val.length > 1 && val[val.length - 2] > val[val.length - 1]) {
      const n = val.length
      const w = wt[n - 2] + wt[n - 1]
      val[n - 2] = (val[n - 2] * wt[n - 2] + val[n - 1] * wt[n - 1]) / w
      wt[n - 2] = w
      len[n - 2] += len[n - 1]
      val.pop()
      wt.pop()
      len.pop()
    }
  }
  const out: number[] = []
  for (let b = 0; b < val.length; b++) {
    for (let j = 0; j < len[b]; j++) out.push(val[b] + offsets[out.length])
  }
  return out
}

function placeChain(
  blocks: readonly PackBlock[],
  gapOf: (row: number, prev: PackBlock, b: PackBlock) => number
): number[] {
  return isotonicPlace(
    blocks.map((b) => b.desired),
    tightOffsets(blocks, gapOf)
  )
}

/** Blocks that are free to keep their order or not (separate families):
 *  only those whose outlines come within `clearance` on a shared row are
 *  packed together, and the groups grow until nothing overlaps. */
function placeApart(
  blocks: readonly PackBlock[],
  gapOf: (row: number, prev: PackBlock, b: PackBlock) => number,
  clearance: number
): number[] {
  const xs = blocks.map((b) => b.desired)
  const up = blocks.map((_, i) => i)
  const find = (i: number): number => {
    while (up[i] !== i) {
      up[i] = up[up[i]]
      i = up[i]
    }
    return i
  }
  for (let round = 0; round <= blocks.length; round++) {
    let joined = false
    const byRow = new Map<number, [number, number, number][]>()
    blocks.forEach((b, i) => {
      for (const [k, iv] of b.contour) pushTo(byRow, k, [xs[i] + iv.lo, xs[i] + iv.hi, i])
    })
    for (const spans of byRow.values()) {
      spans.sort((a, b) => a[0] - b[0])
      let edge = -Infinity
      let owner = -1
      for (const [lo, hi, i] of spans) {
        if (owner >= 0 && lo < edge + clearance) {
          const a = find(owner)
          const c = find(i)
          if (a !== c) {
            up[c] = a
            joined = true
          }
        }
        if (hi > edge) {
          edge = hi
          owner = i
        }
      }
    }
    if (round && !joined) break
    const groups = new Map<number, number[]>()
    blocks.forEach((_, i) => pushTo(groups, find(i), i))
    for (const g of groups.values()) {
      if (g.length < 2) continue
      g.sort((a, b) => blocks[a].desired - blocks[b].desired || a - b)
      const placed = placeChain(
        g.map((i) => blocks[i]),
        gapOf
      )
      g.forEach((i, j) => (xs[i] = placed[j]))
    }
  }
  return xs
}

/** Moves the couples whose partners are both outside the re-laid rows: a
 *  couple already together swaps when needed, otherwise the married-in
 *  partner joins the blood relative (a second partner one gap further out). */
function placeLooseCouples(
  live: Map<string, Pt>,
  index: FamilyIndex,
  pairs: readonly [string, string][],
  order: CoupleOrder,
  { gap, keepY, rng }: { gap: number; keepY: boolean; rng: () => number },
  moved: Map<string, Pt>
): void {
  const sides = new Map<string, { l: number; r: number }>()
  const side = (id: string): { l: number; r: number } => {
    let s = sides.get(id)
    if (!s) sides.set(id, (s = { l: 0, r: 0 }))
    return s
  }
  for (const [a, b] of pairs) {
    const pa = live.get(a) as Pt
    const pb = live.get(b) as Pt
    const left = leftPartner(index, a, b, order, rng) ?? (pa.x <= pb.x ? a : b)
    const right = left === a ? b : a
    const pl = live.get(left) as Pt
    const pr = live.get(right) as Pt
    const together =
      Math.abs(pa.x - pb.x) <= gap * 1.5 && (keepY || Math.abs(pa.y - pb.y) <= gap * 0.75)
    if (together) {
      if (pl.x > pr.x) {
        const x = pl.x
        pl.x = pr.x
        pr.x = x
        moved.set(left, pl)
        moved.set(right, pr)
      }
      side(left).r++
      side(right).l++
      continue
    }
    const [anchor, mover] = anchorOf(index, a, b)
    const pAnchor = live.get(anchor) as Pt
    const pMover = live.get(mover) as Pt
    const goLeft = mover === left
    const s = side(anchor)
    const k = (goLeft ? s.l : s.r) + 1
    if (goLeft) s.l++
    else s.r++
    if (goLeft) side(mover).r++
    else side(mover).l++
    pMover.x = pAnchor.x + (goLeft ? -1 : 1) * gap * k
    if (!keepY) pMover.y = pAnchor.y
    moved.set(mover, pMover)
  }
}

/** Graph: re-lays the family rows an arrange touches (see above) and returns
 *  the new position of everyone who moved. */
export function arrangeFamilyXY(
  pos: ReadonlyMap<string, Pt>,
  index: FamilyIndex,
  opts: FamilyPackOptions = {}
): Map<string, Pt> {
  const {
    scope,
    siblingOrder = null,
    coupleOrder = null,
    spouseGap = SPOUSE_GAP,
    siblingGap = NODE_GAP,
    familyGap = NODE_GAP + FAMILY_GAP,
    keepY = false,
    rng = Math.random
  } = opts
  const reach = opts.reach ?? spouseGap * 2.5
  const live = new Map<string, Pt>()
  for (const [id, p] of pos) live.set(id, { x: p.x, y: p.y })
  const moved = new Map<string, Pt>()
  const has = (id: string): boolean => live.has(id)
  const at = (id: string): Pt => live.get(id) as Pt
  const parentsOf = (id: string): string[] => index.parentsOf.get(id) ?? []
  const parentsIn = (id: string): string[] => parentsOf(id).filter(has)
  const kidsIn = (id: string): string[] => (index.childrenOf.get(id) ?? []).filter(has)
  // Families by all their parents, drawn or not.
  const famKey = (id: string): string => [...parentsOf(id)].sort().join(FAM_SEP)
  const famKids = new Map<string, string[]>()
  for (const id of live.keys()) if (parentsOf(id).length) pushTo(famKids, famKey(id), id)
  const pairs = couplePairs(index).filter(([a, b]) => has(a) && has(b))
  const pairInScope = (a: string, b: string): boolean => !scope || scope.has(a) || scope.has(b)
  const joins = (a: string, b: string): boolean =>
    (coupleOrder !== null && pairInScope(a, b)) || Math.abs(at(a).x - at(b).x) <= reach

  // 1. The rows to re-lay: everyone's (no scope); the rows of the selected and
  //    their children (Siblings); the rows of each selected couple's blood
  //    relative and their children (Couples).
  const rows = new Set<string>()
  const pending: string[] = []
  const addRow = (key: string): void => {
    if (rows.has(key)) return
    rows.add(key)
    pending.push(key)
  }
  const rowOf = (id: string): void => {
    if (parentsOf(id).length) addRow(famKey(id))
  }
  const rowsBelow = (id: string): void => {
    for (const c of kidsIn(id)) addRow(famKey(c))
  }
  if (!scope) for (const key of famKids.keys()) addRow(key)
  else if (coupleOrder === null) {
    for (const id of scope) {
      if (!has(id)) continue
      rowOf(id)
      rowsBelow(id)
    }
  } else {
    for (const [a, b] of pairs) {
      if (!pairInScope(a, b)) continue
      rowOf(anchorOf(index, a, b)[0])
      rowsBelow(a)
      rowsBelow(b)
    }
  }

  // 2. Who is re-laid: those rows' children and every row below them, plus the
  //    partners that join them (and those partners' own children).
  const laid = new Set<string>()
  const joinedTo = new Map<string, string>()
  const drain = (): void => {
    while (pending.length) {
      for (const kid of famKids.get(pending.pop() as string) ?? []) {
        if (laid.has(kid)) continue
        laid.add(kid)
        rowsBelow(kid)
      }
    }
  }
  const inLayout = (id: string): boolean => laid.has(id) || joinedTo.has(id)
  const chainRoot = (id: string): string => {
    let r = id
    for (let n = 0; joinedTo.has(r) && n <= joinedTo.size; n++) r = joinedTo.get(r) as string
    return r
  }
  drain()
  for (let changed = true; changed;) {
    changed = false
    for (const [a, b] of pairs) {
      const ia = inLayout(a)
      const ib = inLayout(b)
      if (!ia && !ib) continue
      // A partner with no row of their own here (married in) always comes
      // along; two with rows of their own only if they stand together.
      const marriedIn = !laid.has(a) || !laid.has(b)
      if (!joins(a, b) && !(marriedIn && pairInScope(a, b))) continue
      let anchor: string
      let mover: string
      if (ia && ib) {
        const ja = joinedTo.has(a)
        const jb = joinedTo.has(b)
        if (ja && jb) continue
        ;[anchor, mover] = ja ? [a, b] : jb ? [b, a] : anchorOf(index, a, b)
      } else [anchor, mover] = ia ? [a, b] : [b, a]
      if (joinedTo.has(mover) || chainRoot(anchor) === mover) continue
      joinedTo.set(mover, anchor)
      changed = true
      rowsBelow(mover)
      drain()
    }
  }

  // 3. Couples arrange: couples with neither partner in a re-laid row.
  if (coupleOrder !== null) {
    const loose = pairs.filter(([a, b]) => pairInScope(a, b) && !inLayout(a) && !inLayout(b))
    placeLooseCouples(live, index, loose, coupleOrder, { gap: spouseGap, keepY, rng }, moved)
  }

  // 4. Units: each re-laid child with the partners joined to it (and theirs),
  //    each on its side — by the rule for Couples, else where they stand.
  const followers = new Map<string, string[]>()
  for (const [m, a] of joinedTo) pushTo(followers, a, m)
  const sideOf = (c: string, m: string): number => {
    const rule =
      coupleOrder !== null && pairInScope(c, m) ? leftPartner(index, c, m, coupleOrder, rng) : null
    if (rule) return rule === m ? -1 : 1
    const dx = at(m).x - at(c).x
    return dx < 0 || (dx === 0 && m < c) ? -1 : 1
  }
  const unitOf = new Map<string, PackUnit>()
  for (const root of laid) {
    if (joinedTo.has(root)) continue
    const members = [root]
    const room = new Map<string, { l: number; r: number }>()
    const roomOf = (id: string): { l: number; r: number } => {
      let s = room.get(id)
      if (!s) room.set(id, (s = { l: 0, r: 0 }))
      return s
    }
    const queue = [root]
    for (let q = 0; q < queue.length; q++) {
      const c = queue[q]
      for (const m of followers.get(c) ?? []) {
        if (members.includes(m)) continue
        const s = roomOf(c)
        const ix = members.indexOf(c)
        if (sideOf(c, m) < 0) {
          members.splice(ix - s.l, 0, m)
          s.l++
          roomOf(m).r++
        } else {
          members.splice(ix + 1 + s.r, 0, m)
          s.r++
          roomOf(m).l++
        }
        queue.push(m)
      }
    }
    const r0 = members.indexOf(root)
    const unit: PackUnit = {
      root,
      members,
      off: new Map(members.map((m, i) => [m, (i - r0) * spouseGap])),
      fams: []
    }
    for (const m of members) unitOf.set(m, unit)
  }

  // 5. Families: a row's children under the unit holding most of their
  //    parents; with none, under the parents where they stand (root family).
  const roots: PackFamily[] = []
  for (const key of rows) {
    const kids = (famKids.get(key) ?? []).filter((k) => laid.has(k) && !joinedTo.has(k))
    if (!kids.length) continue
    const parents = parentsIn(kids[0])
    let host: PackUnit | null = null
    let best = 0
    for (const p of parents) {
      const u = unitOf.get(p)
      if (!u) continue
      const n = parents.filter((q) => unitOf.get(q) === u).length
      if (n > best) {
        best = n
        host = u
      }
    }
    if (host) {
      const h = host
      const attach = mean(
        parents.filter((p) => unitOf.get(p) === h).map((p) => h.off.get(p) as number)
      )
      h.fams.push({ key, parents, kids, host: h, attach })
    } else {
      // Under the parents where they stand (where the children are, if the
      // parents aren't drawn).
      const anchors = parents.length ? parents : kids
      roots.push({ key, parents, kids, host: null, attach: mean(anchors.map((p) => at(p).x)) })
    }
  }

  // 6. Lay out bottom-up: siblings packed tight and centred, a unit's families
  //    placed under where they hang. Each child is laid once (loops in the
  //    data are left where they are).
  const gapOf = (row: number, prev: PackBlock, b: PackBlock): number =>
    row === prev.top && row === b.top && prev.parents.some((p) => b.parents.includes(p))
      ? siblingGap
      : familyGap
  const done = new Set<string>()
  const famOrder = (a: PackFamily, b: PackFamily): number =>
    a.attach - b.attach || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0)
  const layUnit = (u: PackUnit): Laid => {
    const offs = [...u.off.values()]
    const off = new Map(u.off)
    const contour: Contour = new Map([[0, { lo: Math.min(...offs), hi: Math.max(...offs) }]])
    const fams: { f: PackFamily; laid: Laid }[] = []
    for (const f of [...u.fams].sort(famOrder)) {
      const l = layFamily(f)
      if (l) fams.push({ f, laid: l })
    }
    const xs = placeChain(
      fams.map(({ f, laid: l }) => ({
        desired: f.attach,
        contour: l.contour,
        top: 0,
        parents: f.parents
      })),
      gapOf
    )
    fams.forEach(({ laid: l }, i) => {
      for (const [id, o] of l.off) off.set(id, xs[i] + o)
      mergeContour(contour, l.contour, xs[i], 1)
    })
    return { off, contour }
  }
  const layFamily = (f: PackFamily): Laid | null => {
    const kids = f.kids.filter((k) => !done.has(k))
    if (!kids.length) return null
    for (const k of kids) done.add(k)
    const ordered = siblingOrder
      ? chronoSort(kids, index, siblingOrder, (id) => at(id).x)
      : [...kids].sort((a, b) => at(a).x - at(b).x || (a < b ? -1 : 1))
    const subs = ordered.map((k) => layUnit(unitOf.get(k) as PackUnit))
    const p = tightOffsets(
      subs.map((s) => ({ desired: 0, contour: s.contour, top: 0, parents: f.parents })),
      (row) => (row === 0 ? siblingGap : familyGap)
    )
    const mid = (p[0] + p[p.length - 1]) / 2
    const off = new Map<string, number>()
    const contour: Contour = new Map()
    subs.forEach((s, i) => {
      for (const [id, o] of s.off) off.set(id, p[i] - mid + o)
      mergeContour(contour, s.contour, p[i] - mid)
    })
    return { off, contour }
  }

  // 7. Root families: under their parents, packed apart from each other on the
  //    rows they share (rows counted in generations from the founders).
  const genMemo = new Map<string, number>()
  const genOf = (id: string): number => {
    const known = genMemo.get(id)
    if (known !== undefined) return known
    genMemo.set(id, 0) // loop guard
    let g = 0
    for (const p of parentsIn(id)) g = Math.max(g, genOf(p) + 1)
    genMemo.set(id, g)
    return g
  }
  const rootLaid: { f: PackFamily; laid: Laid }[] = []
  for (const f of [...roots].sort(famOrder)) {
    const l = layFamily(f)
    if (l) rootLaid.push({ f, laid: l })
  }
  const rootBlocks = rootLaid.map(({ f, laid: l }) => {
    const base = genOf(f.kids[0])
    const contour: Contour = new Map()
    mergeContour(contour, l.contour, 0, base)
    return { desired: f.attach, contour, top: base, parents: f.parents }
  })
  const rootXs = placeApart(rootBlocks, gapOf, familyGap)
  const targetX = new Map<string, number>()
  rootLaid.forEach(({ laid: l }, i) => {
    for (const [id, o] of l.off) targetX.set(id, rootXs[i] + o)
  })

  // 8. Rows level out (not with keepY): the children of one unit — or of root
  //    families sharing a parent — take the mean of their current y; partners
  //    take their spouse's.
  const targetY = new Map<string, number>()
  if (!keepY) {
    const level = (fams: readonly PackFamily[]): void => {
      const kids = fams.flatMap((f) => f.kids.filter((k) => targetX.has(k)))
      if (!kids.length) return
      const y = mean(kids.map((k) => at(k).y))
      for (const k of kids) for (const m of (unitOf.get(k) as PackUnit).members) targetY.set(m, y)
    }
    for (const u of new Set(unitOf.values())) level(u.fams)
    const up = new Map<string, string>()
    const find = (id: string): string => {
      let r = id
      while (up.has(r) && up.get(r) !== r) r = up.get(r) as string
      return r
    }
    for (const f of roots) {
      for (const p of f.parents) if (!up.has(p)) up.set(p, p)
      for (const p of f.parents.slice(1)) {
        const a = find(f.parents[0])
        const b = find(p)
        if (a !== b) up.set(b, a)
      }
    }
    const byFounders = new Map<string, PackFamily[]>()
    for (const f of roots) pushTo(byFounders, find(f.parents[0]), f)
    for (const g of byFounders.values()) level(g)
  }

  for (const [id, x] of targetX) {
    const p = at(id)
    const y = targetY.get(id) ?? p.y
    if (Math.abs(p.x - x) > 1e-6 || Math.abs(p.y - y) > 1e-6) {
      p.x = x
      p.y = y
      moved.set(id, p)
    }
  }
  return moved
}

/** Graph: siblings in birth order, packed (see arrangeFamilyXY). */
export function arrangeSiblingsXY(
  pos: ReadonlyMap<string, Pt>,
  index: FamilyIndex,
  order: SiblingOrder,
  opts: Omit<FamilyPackOptions, 'siblingOrder' | 'coupleOrder'> = {}
): Map<string, Pt> {
  return arrangeFamilyXY(pos, index, { ...opts, siblingOrder: order, coupleOrder: null })
}

/** Timeline: the lane order with each run of siblings in birth order. The
 *  run's lanes keep their places; each sibling brings the partners within
 *  `reach` lanes, seated beside it in their current left/right order. */
export function arrangeSiblingsOrder(
  order: readonly string[],
  index: FamilyIndex,
  sibOrder: SiblingOrder,
  { scope, reach = 2 }: { scope?: Scope; reach?: number } = {}
): string[] {
  let cur = [...order]
  for (const raw of siblingClusters(index, scope)) {
    const at = new Map(cur.map((id, i) => [id, i]))
    const cluster = raw.filter((id) => at.has(id))
    if (cluster.length < 2) continue
    const units = siblingUnits(cluster, index, (c, p) => {
      const a = at.get(c)
      const b = at.get(p)
      return a != null && b != null && Math.abs(a - b) <= reach
    })
    for (const u of units.values()) u.sort((a, b) => (at.get(a) as number) - (at.get(b) as number))
    const want = chronoSort(cluster, index, sibOrder, (id) => at.get(id) as number)
    const owner = new Map<string, string>()
    for (const [sib, u] of units) for (const m of u) owner.set(m, sib)
    const isAnchor = new Set(cluster)
    const next: string[] = []
    let k = 0
    for (const id of cur) {
      if (!owner.has(id)) next.push(id)
      else if (isAnchor.has(id)) next.push(...(units.get(want[k++]) as string[]))
    }
    cur = next
  }
  return cur
}

// ── Couples ─────────────────────────────────────────────────────────────────

/** Every partner pair once, kept when either partner is in scope. */
export function couplePairs(index: FamilyIndex, scope?: Scope): [string, string][] {
  const out: [string, string][] = []
  for (const [a, ps] of index.partnersOf) {
    for (const b of ps) {
      if (a >= b) continue
      if (scope && !scope.has(a) && !scope.has(b)) continue
      out.push([a, b])
    }
  }
  return out
}

/** Who sits on the left: by the rule when it can tell (one man, or one woman,
 *  in the couple), else null — keep their current sides. */
export function leftPartner(
  index: FamilyIndex,
  a: string,
  b: string,
  order: CoupleOrder,
  rng: () => number = Math.random
): string | null {
  if (order === 'random') return rng() < 0.5 ? a : b
  const g = (id: string): string => index.byId.get(id)?.gender ?? ''
  let man: string | null = null
  if (g(a) === 'male' && g(b) !== 'male') man = a
  else if (g(b) === 'male' && g(a) !== 'male') man = b
  else if (g(a) === 'female' && g(b) !== 'female') man = b
  else if (g(b) === 'female' && g(a) !== 'female') man = a
  if (!man) return null
  const other = man === a ? b : a
  return order === 'maleLeft' ? man : other
}

/** Which partner stays put when a couple is brought together: the one with
 *  parents in the tree (the blood relative), else the better connected. */
function anchorOf(index: FamilyIndex, a: string, b: string): [string, string] {
  const blood = (id: string): number => (index.parentsOf.get(id)?.length ? 1 : 0)
  const degree = (id: string): number =>
    (index.parentsOf.get(id)?.length ?? 0) +
    (index.childrenOf.get(id)?.length ?? 0) +
    (index.partnersOf.get(id)?.length ?? 0)
  const key = (id: string): number => blood(id) * 1e6 + degree(id)
  const ka = key(a)
  const kb = key(b)
  if (ka !== kb) return ka > kb ? [a, b] : [b, a]
  return a < b ? [a, b] : [b, a]
}

/** Graph: partners side by side `gap` apart on the chosen sides, and the rows
 *  they sit in re-packed around them (see arrangeFamilyXY): the married-in
 *  partner joins the blood relative, the siblings make room, the couple's
 *  children centre under them. Couples outside any family row just meet as
 *  before (a second partner one gap further out). `keepY` (Birth: y is the
 *  birth year) moves x only. */
export function arrangeCouplesXY(
  pos: ReadonlyMap<string, Pt>,
  index: FamilyIndex,
  order: CoupleOrder,
  { gap, ...opts }: Omit<FamilyPackOptions, 'siblingOrder' | 'coupleOrder'> & { gap?: number } = {}
): Map<string, Pt> {
  return arrangeFamilyXY(pos, index, {
    ...opts,
    spouseGap: gap ?? opts.spouseGap,
    siblingOrder: null,
    coupleOrder: order
  })
}

/** Timeline: partners in neighbouring lanes on the chosen sides — a couple
 *  already adjacent swaps when needed, otherwise the married-in partner's
 *  lane moves next to the blood relative's. */
export function arrangeCouplesOrder(
  order: readonly string[],
  index: FamilyIndex,
  coupleOrder: CoupleOrder,
  { scope, rng = Math.random }: { scope?: Scope; rng?: () => number } = {}
): string[] {
  const cur = [...order]
  const sides = new Map<string, { l: number; r: number }>()
  const side = (id: string): { l: number; r: number } => {
    let s = sides.get(id)
    if (!s) sides.set(id, (s = { l: 0, r: 0 }))
    return s
  }
  for (const [a, b] of couplePairs(index, scope)) {
    const ia = cur.indexOf(a)
    const ib = cur.indexOf(b)
    if (ia < 0 || ib < 0) continue
    const left = leftPartner(index, a, b, coupleOrder, rng) ?? (ia < ib ? a : b)
    const right = left === a ? b : a
    if (Math.abs(ia - ib) === 1) {
      const il = cur.indexOf(left)
      const ir = cur.indexOf(right)
      if (il > ir) {
        cur[il] = right
        cur[ir] = left
      }
      side(left).r++
      side(right).l++
      continue
    }
    const [anchor, mover] = anchorOf(index, a, b)
    const goLeft = mover === left
    cur.splice(cur.indexOf(mover), 1)
    const s = side(anchor)
    const ix = cur.indexOf(anchor)
    if (goLeft) cur.splice(Math.max(0, ix - s.l), 0, mover)
    else cur.splice(ix + 1 + s.r, 0, mover)
    if (goLeft) s.l++
    else s.r++
    if (goLeft) side(mover).r++
    else side(mover).l++
  }
  return cur
}

// ── Refresh, scoped to a selection ──────────────────────────────────────────

/** Graph: targets for a refresh that only moves the scope. The fresh layout is
 *  shifted onto the current picture — matched on the scope's unselected
 *  family (else every unselected node, else the scope's own centre) — so the
 *  selected people land in their fresh spots around the others. `alignY`
 *  false keeps the fresh y as is (Birth's absolute year axis). */
export function scopedRefreshTargets(
  current: ReadonlyMap<string, Pt>,
  fresh: Readonly<Record<string, Pt>>,
  scope: ReadonlySet<string>,
  index: FamilyIndex,
  { alignY = true }: { alignY?: boolean } = {}
): Record<string, Pt> {
  const kin = new Set<string>()
  for (const id of scope) {
    for (const m of [
      ...(index.parentsOf.get(id) ?? []),
      ...(index.childrenOf.get(id) ?? []),
      ...(index.partnersOf.get(id) ?? [])
    ]) {
      if (!scope.has(m)) kin.add(m)
    }
  }
  const offsetOver = (ids: Iterable<string>): Pt | null => {
    let sx = 0
    let sy = 0
    let n = 0
    for (const id of ids) {
      const c = current.get(id)
      const f = fresh[id]
      if (!c || !f) continue
      sx += c.x - f.x
      sy += c.y - f.y
      n++
    }
    return n ? { x: sx / n, y: sy / n } : null
  }
  const others = [...current.keys()].filter((id) => !scope.has(id))
  const off = offsetOver(kin) ?? offsetOver(others) ?? offsetOver(scope) ?? { x: 0, y: 0 }
  const out: Record<string, Pt> = {}
  for (const [id, c] of current) {
    const f = fresh[id]
    out[id] =
      scope.has(id) && f ? { x: f.x + off.x, y: f.y + (alignY ? off.y : 0) } : { x: c.x, y: c.y }
  }
  return out
}

/** Timeline: a refresh that only moves the scope — everyone else keeps their
 *  lane order and each selected life is seated after its predecessor in the
 *  fresh order. */
export function scopedRefreshOrder(
  current: readonly string[],
  fresh: readonly string[],
  scope: ReadonlySet<string>
): string[] {
  const out = current.filter((id) => !scope.has(id))
  const present = new Set(out)
  const freshAt = new Map(fresh.map((id, i) => [id, i]))
  // Selected ids the fresh order doesn't know (undated…) keep their relative
  // order at the end.
  const tail = current.filter((id) => scope.has(id) && !freshAt.has(id))
  for (let i = 0; i < fresh.length; i++) {
    const s = fresh[i]
    if (!scope.has(s) || present.has(s)) continue
    let j = i - 1
    while (j >= 0 && !present.has(fresh[j])) j--
    const at = j >= 0 ? out.indexOf(fresh[j]) + 1 : 0
    out.splice(at, 0, s)
    present.add(s)
  }
  for (const id of tail) if (!present.has(id)) out.push(id)
  return out
}
