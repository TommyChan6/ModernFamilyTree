// Face & body proportions of the 3D human (Character view → 3D style),
// measured on the real morphed mesh with standard anthropometric landmarks
// and judged against published population norms (anthropometry.ts). Pins the
// default woman and man, every preset, the ancestry extremes, children,
// elders and the randomizer inside the plausible range, so a future edit to
// the slider passes (catalog.ts) can't drift back into "something is off".
import { describe, it, expect, beforeAll } from 'vitest'
import { readFileSync } from 'fs'
import { gunzipSync } from 'zlib'
import { parseHumanAsset } from '../src/renderer/src/components/character/human3d/humanAsset'
import { applyTargets } from '../src/renderer/src/components/character/human3d/humanMorph'
import {
  shapeTargetWeights,
  plausibleHeight,
  maturityAge,
  ANATOMY_SHAPE,
  ANATOMY_ADULT_LENGTHS,
  ANCESTRY_SHAPE,
  IDEAL_SHAPE,
  SLIDER_BY_ID,
  BODY_STYLES,
  bodyStyleAmounts
} from '../src/renderer/src/components/character/human3d/catalog'
import {
  LANDMARKS,
  NORMS,
  resolveLandmarks,
  landmarkPositions,
  measureShape,
  eyeAperture,
  normFor,
  judge
} from '../src/renderer/src/components/character/human3d/anthropometry'
import {
  PRESETS_3D,
  RANDOM_SPREAD,
  randomizeModel3D,
  model3dForPerson,
  seeded
} from '../src/renderer/src/components/character/human3d/model3d'
import { defaultModel3D } from '../src/shared/character3d'

let asset
let cage
beforeAll(() => {
  const raw = gunzipSync(
    readFileSync('src/renderer/src/components/character/human3d/assets/human3d.bin')
  )
  asset = parseHumanAsset(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength))
  cage = new Float32Array(asset.vertexCount * 3)
})

// (realism checks judge the calibrated look: the 'realistic' body style —
// the game-proportion styles are pinned by their own targets below)
function look(body = {}, shape = {}) {
  const s = defaultModel3D()
  s.body.style = 'realistic'
  Object.assign(s.body, body)
  s.shape = shape
  return s
}

function measure(state, opts) {
  applyTargets(asset.base, asset.targets, shapeTargetWeights(state), cage)
  return measureShape(asset, cage, opts)
}

/** Measurements whose |z| exceeds `limit` (as readable strings). */
function outliers(state, limit, opts) {
  return judge(measure(state, opts), state.body)
    .filter((j) => Math.abs(j.z) > limit)
    .map((j) => `${j.key} ${j.value.toFixed(2)} vs ${j.mean.toFixed(2)}±${j.sd.toFixed(2)}`)
}

const WOMAN = { gender: 0.05, age: 24 }
const MAN = { gender: 0.95, age: 27 }

describe('anthropometric landmarks', () => {
  it('resolves every landmark, mirrored pairs symmetric across the midline', () => {
    const res = resolveLandmarks(asset)
    for (const def of LANDMARKS)
      for (const key of def.mirror ? [def.id + '.l', def.id + '.r'] : [def.id])
        expect(res.byKey.get(key)?.candidates.length, key).toBeGreaterThan(0)
    const P = landmarkPositions(res, asset.base)
    for (const def of LANDMARKS.filter((d) => d.mirror)) {
      const l = P.get(def.id + '.l')
      const r = P.get(def.id + '.r')
      expect(l[0], def.id).toBeGreaterThan(0)
      expect(r[0], def.id).toBeCloseTo(-l[0], 2)
      expect(r[1], def.id).toBeCloseTo(l[1], 2)
    }
    // the profile reads top → bottom
    const y = (k) => P.get(k)[1]
    const order = ['v', 'tr', 'g', 'n', 'prn', 'sn', 'ls', 'sto', 'li', 'pg', 'gn']
    for (let i = 1; i < order.length; i++)
      expect(y(order[i - 1]), `${order[i - 1]} above ${order[i]}`).toBeGreaterThan(y(order[i]))
  })

  it('sees the eye opening from the front around the pupil', () => {
    applyTargets(asset.base, asset.targets, shapeTargetWeights(look(WOMAN)), cage)
    const e = eyeAperture(asset, cage, 'l')
    expect(e.mrd1).toBeGreaterThan(2.5)
    expect(e.mrd2).toBeGreaterThan(3.5)
    expect(e.height).toBeCloseTo(e.mrd1 + e.mrd2, 5)
    // a real eye shows ≈ 26 mm of the eyeball between the canthi
    expect(e.width).toBeGreaterThan(24)
    expect(e.width).toBeLessThan(30)
  })

  it('blends norms over sex and ancestry with a mixture spread', () => {
    const cau = normFor('al-al', { gender: 0, age: 25, african: 0, asian: 0, caucasian: 1 })
    const afr = normFor('al-al', { gender: 0, age: 25, african: 1, asian: 0, caucasian: 0 })
    const mix = normFor('al-al', { gender: 0, age: 25, african: 1, asian: 0, caucasian: 1 })
    expect(cau.mean).toBeCloseTo(NORMS['al-al'].pop.caucasian[0])
    expect(mix.mean).toBeCloseTo((cau.mean + afr.mean) / 2)
    expect(mix.sd).toBeGreaterThan(Math.max(cau.sd, afr.sd))
    const man = normFor('en-ex', { gender: 1, age: 25, african: 0, asian: 0, caucasian: 1 })
    expect(man.mean).toBeCloseTo(NORMS['en-ex'].pop.caucasian[2])
  })
})

describe('calibration passes', () => {
  it('only reference sliders / targets the asset has', () => {
    const tables = [
      ANATOMY_SHAPE,
      ANATOMY_ADULT_LENGTHS,
      IDEAL_SHAPE,
      ...Object.values(ANCESTRY_SHAPE)
    ]
    for (const t of tables)
      for (const id of Object.keys(t)) {
        if (id.includes('/')) expect(asset.targets.has(id), id).toBe(true)
        else expect(SLIDER_BY_ID.has(id), id).toBe(true)
      }
    for (const id of Object.keys(RANDOM_SPREAD)) expect(SLIDER_BY_ID.has(id), id).toBe(true)
  })

  it('keeps the height slider on a plausible adult scale', () => {
    expect(plausibleHeight(0.5)).toBe(0.5)
    const H = (g, h) => measure(look({ gender: g, age: 30, height: h }), { eyes: false }).stature
    expect(H(0.05, 0)).toBeGreaterThan(1400)
    expect(H(0.05, 1)).toBeLessThan(1880)
    expect(H(0.95, 0)).toBeGreaterThan(1500)
    expect(H(0.95, 1)).toBeLessThan(2010)
    // head size follows stature only weakly
    const tall = measure(look({ gender: 0.95, age: 30, height: 1 }), { eyes: false })
    const mid = measure(look({ gender: 0.95, age: 30, height: 0.5 }), { eyes: false })
    expect(tall['zy-zy'] / mid['zy-zy']).toBeLessThan(1.06)
  })

  it('treats an 18-year-old as an adult and grows children on the CDC curve', () => {
    expect(maturityAge(18, 0)).toBe(25)
    expect(maturityAge(11, 1)).toBe(11)
    expect(maturityAge(40, 0.5)).toBe(40)
    const at = (age, g) => measure(look({ gender: g, age }), { eyes: false })
    expect(at(18, 0.05)['v-gn']).toBeCloseTo(at(25, 0.05)['v-gn'], 1)
    // CDC median stature 144 cm for 11-year-olds of either sex
    for (const g of [0.05, 0.95]) {
      const kid = at(11, g)
      expect(kid.stature).toBeGreaterThan(1380)
      expect(kid.stature).toBeLessThan(1500)
      // a child's head is a bigger share of the body (≈ 6.8–7.2 heads)
      expect(kid.headRatio).toBeGreaterThan(0.135)
      expect(kid.headRatio).toBeLessThan(0.155)
    }
  })
})

describe('default faces and bodies', () => {
  for (const [name, body] of [
    ['woman', WOMAN],
    ['man', MAN],
    ['woman, realistic', { ...WOMAN, ideal: 0 }],
    ['man, realistic', { ...MAN, ideal: 0 }],
    ['woman, fully idealized', { ...WOMAN, ideal: 1 }],
    ['man, fully idealized', { ...MAN, ideal: 1 }]
  ])
    it(`${name}: every measurement within ±1.75 SD of the norm`, () => {
      expect(outliers(look(body), 1.75)).toEqual([])
    })

  it('has real eye fissures, open lids and a 7.5-head figure', () => {
    for (const body of [WOMAN, MAN]) {
      const s = look(body)
      const j = new Map(judge(measure(s), s.body).map((x) => [x.key, x]))
      // the original complaint: small, sleepy eyes in a short face
      expect(Math.abs(j.get('en-ex').z), 'en-ex').toBeLessThan(1.25)
      expect(Math.abs(j.get('mrd1').z), 'mrd1').toBeLessThan(1)
      expect(Math.abs(j.get('mrd2').z), 'mrd2').toBeLessThan(1)
      expect(Math.abs(j.get('headRatio').z), 'head').toBeLessThan(1)
      expect(Math.abs(j.get('eyeLevel').z), 'eye level').toBeLessThan(1)
      expect(Math.abs(j.get('biacromial/H').z), 'shoulders').toBeLessThan(1.25)
    }
  })

  it('builds an adult, not a gangly teenager: girths and legs on ANSUR II', () => {
    for (const body of [WOMAN, MAN]) {
      const s = look(body)
      const j = new Map(judge(measure(s, { eyes: false }), s.body).map((x) => [x.key, x]))
      // the complaint: stick limbs on a long, thin neck (neck −2…−4 SD,
      // forearm −2, wrist −3) and an underweight trunk (−1.3 SD everywhere)
      for (const k of [
        'neckG/H',
        'upperArmG/H',
        'forearmG/H',
        'wristG/H',
        'thighG/H',
        'calfG/H',
        'waistG/H',
        'buttockG/H',
        'crotch/H'
      ])
        expect(Math.abs(j.get(k)?.z ?? 99), `${k} g=${body.gender}`).toBeLessThan(1.25)
    }
    // girths follow the build: a heavy body isn't judged against them
    const heavy = look({ ...WOMAN, weight: 0.95 })
    expect(
      judge(measure(heavy, { eyes: false }), heavy.body).some((x) => x.key === 'waistG/H')
    ).toBe(false)
  })

  it('puts the average adult ON the ANSUR II means, not a slim −1 SD', () => {
    // the complaint: the realistic body still looked wrong — every girth sat
    // 0.7–0.9 SD under the mean (a uniformly thin, teenage build), the chest
    // flat, the buttocks shallow and her neck 2 cm short. Fitted to ANSUR II
    // (≤ 35 y, ratios of stature); the average build must land near z = 0.
    const core = [
      'neckG/H',
      'upperArmG/H',
      'forearmG/H',
      'wristG/H',
      'thighG/H',
      'calfG/H',
      'waistG/H',
      'buttockG/H',
      'chestG/H',
      'chestDepth/H',
      'waistDepth/H',
      'buttockDepth/H',
      'ankleG/H',
      'biacromial/H',
      'hipBreadth/H',
      'crotch/H',
      'thigh/H',
      'shank/H',
      'armSpan/H',
      'brachial',
      'neckLen/H'
    ]
    for (const body of [WOMAN, MAN]) {
      const s = look(body)
      const j = new Map(judge(measure(s, { eyes: false }), s.body).map((x) => [x.key, x]))
      for (const k of core)
        expect(Math.abs(j.get(k)?.z ?? 99), `${k} g=${body.gender}`).toBeLessThan(0.9)
      // (a smooth flank / a skin vertex over the acromion: looser)
      for (const k of ['waistBreadth/H', 'shSlope/H'])
        expect(Math.abs(j.get(k)?.z ?? 99), `${k} g=${body.gender}`).toBeLessThan(1.6)
    }
  })

  it('shapes the lips like lips: bow over a fuller lower lip, upper set back', () => {
    for (const body of [WOMAN, MAN]) {
      const m = measure(look(body), { eyes: false })
      // the lower lip sits closer to the nose–chin line than the upper one
      expect(m.lipStep, 'lip step').toBeGreaterThan(1)
      expect(m.upperLipShare, 'upper red lip share').toBeGreaterThan(0.33)
      expect(m.upperLipShare, 'upper red lip share').toBeLessThan(0.5)
      // both lips behind (or on) Ricketts' line, neither sucked in
      expect(m.eLineUpper).toBeLessThan(0)
      expect(m.eLineUpper).toBeGreaterThan(-7)
    }
  })

  it('gives every default a natural chin: lower third, projection, crease, neck angle', () => {
    for (const g of [0.05, 0.95])
      for (const k of ['african', 'asian', 'caucasian', 'mix']) {
        const body = { gender: g, age: 25 }
        if (k !== 'mix') Object.assign(body, { african: 0, asian: 0, caucasian: 0, [k]: 1 })
        const m = measure(look(body), { eyes: false })
        const tag = `${k} g=${g}`
        // the complaint: a long, pointed chin under a short upper lip (sto–gn
        // was 2.9 × sn–sto), a deep crease under the lower lip, a soft chin–neck
        expect(m.lowerFaceRatio, `lower third ${tag}`).toBeGreaterThan(1.7)
        expect(m.lowerFaceRatio, `lower third ${tag}`).toBeLessThan(2.35)
        expect(m.mentolabialDepth, `crease ${tag}`).toBeGreaterThan(1)
        expect(m.mentolabialDepth, `crease ${tag}`).toBeLessThan(5.6)
        expect(m.mentolabialAngle, `crease angle ${tag}`).toBeGreaterThan(112)
        // the chin sits behind the lower lip, not under it (or ahead of it);
        // African lips are fuller and further forward
        expect(m.chinProjection, `chin ${tag}`).toBeLessThan(0.5)
        expect(m.chinProjection, `chin ${tag}`).toBeGreaterThan(k === 'african' ? -9 : -5)
        expect(m.cervicomental, `chin–neck angle ${tag}`).toBeGreaterThan(100)
        expect(m.cervicomental, `chin–neck angle ${tag}`).toBeLessThan(126)
      }
  })

  it('seeds a person look inside the norms', () => {
    const m = model3dForPerson({ gender: 'female', birth: { year: 2000 } }, 2026, 7)
    m.body.style = 'realistic'
    expect(outliers(m, 1.75)).toEqual([])
  })
})

describe('presets', () => {
  for (const p of PRESETS_3D.filter((x) => !x.beauty))
    it(`${p.id} stays plausible for either sex`, () => {
      for (const g of [0.05, 0.95]) {
        const s = look({ gender: g, age: 25 })
        p.apply(s)
        // (a preset's face is judged on the calibrated body; a preset that
        // picks a game-proportion style is checked against that style below)
        s.body.style = 'realistic'
        expect(outliers(s, 2), `${p.id} g=${g}`).toEqual([])
        if (s.body.age < 18 || s.body.age > 65) {
          const m = measure(s)
          expect(m.mrd1, 'lids clear the iris').toBeGreaterThan(2.5)
          expect(m.headRatio).toBeGreaterThan(0.125)
          expect(m.headRatio).toBeLessThan(0.155)
        }
      }
    })
})

// The beauty-filter presets (idol / actress) are meant to sit outside the
// measured population on the "beauty" measures — a V-line jaw, enlarged eyes,
// a narrow small nose, a short lower face, small lips set behind the
// nose–chin line. They are exempt from the ±2 SD caps on exactly these
// (named below); everything else is still judged, the exempt measures only
// against a ±5 SD sanity bound, and the mesh must stay sound.
const BEAUTY_EXEMPT = {
  'go-go': 'V-line: narrow jaw angles',
  'zy-zy': 'small face',
  eLineUpper: 'lips behind the E-line',
  eLineLower: 'lips behind the E-line',
  lipStep: 'lips behind the E-line',
  convexity: 'straight beauty profile',
  'en-ex': 'enlarged eyes',
  'ex-ex': 'enlarged eyes',
  'en-en': 'enlarged eyes',
  mrd1: 'eye aperture',
  mrd2: 'eye aperture',
  'al-al': 'narrow nose',
  'n-sn': 'short nose / midface',
  'sn-gn': 'short lower face',
  'sn-sto': 'short lower face',
  'tr-n': 'face length',
  'ch-ch': 'small mouth',
  'ls-sto': 'small lips',
  'sto-li': 'small lips'
}

describe('beauty presets', () => {
  const beauty = PRESETS_3D.filter((p) => p.beauty)
  it('marks the East Asian celebrity looks', () => {
    expect(beauty.map((p) => p.id)).toEqual(expect.arrayContaining(['idol-f', 'idol-m', 'actress']))
  })
  for (const p of beauty)
    it(`${p.id}: sound mesh, plausible body, caps lifted only on the named beauty measures`, () => {
      const s = look({ gender: 0.5, age: 25 })
      p.apply(s)
      s.body.style = 'realistic'
      const m = measure(s)
      // every landmark found, the profile still reads top → bottom
      const P = landmarkPositions(resolveLandmarks(asset), cage)
      for (const [k, v] of P) for (const c of v) expect(Number.isFinite(c), k).toBe(true)
      const y = (k) => P.get(k)[1]
      const order = ['v', 'tr', 'g', 'n', 'prn', 'sn', 'ls', 'sto', 'li', 'pg', 'gn']
      for (let i = 1; i < order.length; i++)
        expect(y(order[i - 1]), order[i]).toBeGreaterThan(y(order[i]))
      // the stacked sliders turn no more visible face quads inside out than
      // the same body's plain face (MakeHuman's asian macro already folds a
      // few in the alar and commissure creases); slivers under a quarter of
      // the median face quad, deep inside a crease, don't count
      const q = asset.groups.body.quads
      const B = asset.base
      const nrm = (X, i) => {
        const d1 = [0, 1, 2].map((k) => X[q[i + 2] * 3 + k] - X[q[i] * 3 + k])
        const d2 = [0, 1, 2].map((k) => X[q[i + 3] * 3 + k] - X[q[i + 1] * 3 + k])
        return [
          d1[1] * d2[2] - d1[2] * d2[1],
          d1[2] * d2[0] - d1[0] * d2[2],
          d1[0] * d2[1] - d1[1] * d2[0]
        ]
      }
      const face = []
      for (let i = 0; i < q.length; i += 4) if (B[q[i] * 3 + 1] >= 5.8) face.push(i)
      const area = face.map((i) => Math.hypot(...nrm(B, i)))
      const median = area.slice().sort((x, y) => x - y)[area.length >> 1]
      const flips = () => {
        let n = 0
        face.forEach((i, k) => {
          if (area[k] < median / 4) return
          const a = nrm(B, i)
          const b = nrm(cage, i)
          if (a[0] * b[0] + a[1] * b[1] + a[2] * b[2] < 0) n++
        })
        return n
      }
      const flipped = flips()
      const plain = look({ ...s.body })
      measure(plain, { eyes: false })
      expect(flipped, 'inverted face quads').toBeLessThanOrEqual(flips() + 4)
      // a plausible adult and open eyes
      expect(m.stature).toBeGreaterThan(1500)
      expect(m.stature).toBeLessThan(1950)
      expect(m.mrd1, 'lids clear the iris').toBeGreaterThan(2)
      expect(m.mrd2).toBeGreaterThan(3)
      for (const j of judge(m, s.body)) {
        const cap = j.key in BEAUTY_EXEMPT ? 5 : 2
        expect(
          Math.abs(j.z),
          `${p.id} ${j.key} ${j.value.toFixed(2)} z=${j.z.toFixed(2)}`
        ).toBeLessThan(cap)
      }
    })
})

describe('ancestry and the randomizer', () => {
  it('keeps every ancestry extreme within ±3 SD of its own population', () => {
    for (const g of [0.05, 0.95])
      for (const k of ['african', 'asian', 'caucasian']) {
        const s = look({ gender: g, age: 25, african: 0, asian: 0, caucasian: 0, [k]: 1 })
        // known gap: the upper red lip is read off the shared lip mask, which
        // stays thinner than the 13 mm African-American mean — pushing the
        // lip further renders a caricature, so it is held to ±4 SD
        const off = outliers(s, 3).filter((o) => !(k === 'african' && o.startsWith('ls-sto')))
        expect(off, `${k} g=${g}`).toEqual([])
        expect(outliers(s, 4), `${k} g=${g}`).toEqual([])
      }
  })

  it('randomizes faces that stay plausible', () => {
    let total = 0
    let wild = 0
    const worst = []
    for (let i = 1; i <= 24; i++) {
      const s = randomizeModel3D(look(), seeded(i * 7919 + 13))
      const j = judge(measure(s, { eyes: i % 4 === 0 }), s.body)
      total += j.length
      for (const x of j) {
        if (Math.abs(x.z) > 2.5) wild++
        if (Math.abs(x.z) > 4) worst.push(`#${i} ${x.key} z=${x.z.toFixed(1)}`)
      }
    }
    expect(worst).toEqual([])
    expect(wild / total).toBeLessThan(0.03)
  })
})

// ── Body-proportion styles (catalog.ts BODY_STYLES) ──────────────────────────
// Game / 3D-animation proportions depart from the measured norms on purpose
// (a smaller head, longer legs, a broader male frame, a narrower waist), so
// each style is pinned by its own design targets instead.
function styled(style, body = {}, extra = {}) {
  const s = defaultModel3D()
  Object.assign(s.body, { style, ...body }, extra)
  return s
}

/** The proportions a character artist reads off a figure. */
function figure(state) {
  const m = measure(state)
  const j = new Map(judge(m, state.body).map((x) => [x.key, x]))
  return {
    m,
    heads: 1 / m.headRatio,
    crotch: m['crotch/H'],
    shoulderHip: m.biacromial / m.hipBreadth,
    waistHip: m['waistMinG/H'] / m['buttockG/H'],
    hand: m['handLength/H'],
    neckZ: j.get('neckG/H')?.z ?? 0,
    stature: m.stature
  }
}

describe('body styles', () => {
  it('defaults to the natural game style; realistic adds no pass at all', () => {
    expect(defaultModel3D().body.style).toBe('natural')
    expect(BODY_STYLES.map((s) => s.id)).toEqual(
      expect.arrayContaining(['realistic', 'natural', 'heroic', 'idol', 'stylized'])
    )
    const real = BODY_STYLES.find((s) => s.id === 'realistic')
    expect(Object.keys(real.frame).length + Object.keys(real.soft).length).toBe(0)
    // strength 0 is the realistic look exactly
    const a = shapeTargetWeights(styled('realistic', WOMAN))
    const b = shapeTargetWeights(styled('idol', WOMAN, { stylize: 0 }))
    expect([...b.keys()].sort()).toEqual([...a.keys()].sort())
    for (const [k, v] of a) expect(b.get(k), k).toBeCloseTo(v, 9)
  })

  it('only references sliders the asset has', () => {
    for (const st of BODY_STYLES)
      for (const id of [...Object.keys(st.frame), ...Object.keys(st.soft)])
        expect(SLIDER_BY_ID.has(id), `${st.id}: ${id}`).toBe(true)
  })

  it('natural: an ≈ 8-head game figure with legs half the height', () => {
    const w = figure(styled('natural', WOMAN))
    const m = figure(styled('natural', MAN))
    for (const [f, who] of [
      [w, 'woman'],
      [m, 'man']
    ]) {
      expect(f.heads, who).toBeGreaterThan(7.75)
      expect(f.heads, who).toBeLessThan(8.25)
      expect(f.crotch, who).toBeGreaterThan(0.485)
      expect(f.crotch, who).toBeLessThan(0.51)
      // a slender neck is fine; a pencil neck is the "giraffe" cue
      expect(f.neckZ, who).toBeGreaterThan(-1.75)
    }
    // her shoulders ≈ her hips over a defined waist; his an inverted triangle
    expect(w.shoulderHip).toBeGreaterThan(0.95)
    expect(w.shoulderHip).toBeLessThan(1.1)
    expect(w.waistHip).toBeGreaterThan(0.62)
    expect(w.waistHip).toBeLessThan(0.72)
    expect(m.shoulderHip).toBeGreaterThan(1.2)
    expect(m.shoulderHip).toBeLessThan(1.4)
    expect(m.waistHip).toBeGreaterThan(0.72)
    expect(m.waistHip).toBeLessThan(0.86)
    // smaller hands than the measured norm (0.111 / 0.110 H)
    expect(w.hand).toBeLessThan(0.104)
    expect(m.hand).toBeLessThan(0.108)
    // still a person's height at the Height slider's middle
    expect(w.stature).toBeGreaterThan(1600)
    expect(w.stature).toBeLessThan(1720)
    expect(m.stature).toBeGreaterThan(1720)
    expect(m.stature).toBeLessThan(1820)
  })

  it('heroic, idol and stylized push their own silhouettes', () => {
    const hw = figure(styled('heroic', WOMAN))
    const hm = figure(styled('heroic', MAN))
    expect(hw.heads).toBeGreaterThan(8)
    expect(hm.heads).toBeGreaterThan(7.95)
    expect(hm.shoulderHip).toBeGreaterThan(1.35)
    expect(hw.shoulderHip).toBeGreaterThan(1.05)
    const iw = figure(styled('idol', WOMAN))
    const im = figure(styled('idol', MAN))
    for (const f of [iw, im]) {
      expect(f.heads).toBeGreaterThan(8.05)
      expect(f.crotch).toBeGreaterThan(0.495)
    }
    expect(iw.hand).toBeLessThan(0.098)
    expect(iw.waistHip).toBeLessThan(0.7)
    const sw = figure(styled('stylized', WOMAN))
    const sm = figure(styled('stylized', MAN))
    expect(sw.waistHip).toBeLessThan(0.63)
    expect(sm.shoulderHip).toBeGreaterThan(1.35)
    // none of them thins the neck into a stalk or inflates the head
    for (const f of [hw, hm, iw, im, sw, sm]) {
      expect(f.neckZ).toBeGreaterThan(-2.5)
      expect(f.heads).toBeLessThan(8.6)
    }
  })

  it('scales the head uniformly; only the face pass reshapes the face', () => {
    for (const body of [WOMAN, MAN]) {
      const r = measure(styled('realistic', body))
      for (const st of ['natural', 'heroic', 'idol', 'stylized']) {
        // the head scale alone (the style without its face pass) keeps the face
        const def = BODY_STYLES.find((x) => x.id === st)
        const face = def.face
        def.face = undefined
        let m
        try {
          m = measure(styled(st, body))
        } finally {
          def.face = face
        }
        expect(Math.abs(m.eyeLevel - r.eyeLevel), `${st} eye level`).toBeLessThan(0.012)
        const ratio = (x) => x['en-ex'] / x['zy-zy']
        expect(ratio(m) / ratio(r), `${st} eye / face width`).toBeGreaterThan(0.97)
        expect(ratio(m) / ratio(r), `${st} eye / face width`).toBeLessThan(1.03)
        // the face pass (deliberate: the game heroine / hero) — larger eyes in
        // a narrower face, the eyes still at mid-head
        const f = measure(styled(st, body))
        expect(Math.abs(f.eyeLevel - r.eyeLevel), `${st} face eye level`).toBeLessThan(0.025)
        expect(ratio(f) / ratio(r), `${st} face: eyes / face`).toBeGreaterThan(0.99)
        expect(ratio(f) / ratio(r), `${st} face: eyes / face`).toBeLessThan(1.1)
      }
    }
  })

  it('gives the game styles a pretty face that is still a face', () => {
    // the default woman: a softer, narrower jaw (V-taper, not a corner), larger
    // eyes, a smaller nose, lips behind the nose–chin line; the man: a cleaner
    // jaw. Beauty measures may leave the population (±5 SD, as the beauty
    // presets), everything else stays within ±2.5 SD of the norm
    for (const g of [0.05, 0.95])
      for (const k of ['asian', 'caucasian', 'african', 'mix']) {
        const body = { gender: g, age: 24 }
        if (k !== 'mix') Object.assign(body, { african: 0, asian: 0, caucasian: 0, [k]: 1 })
        const s = styled('natural', body)
        const r = measure(styled('realistic', body))
        const m = measure(s)
        const tag = `${k} g=${g}`
        for (const j of judge(m, s.body)) {
          // (the style's longer legs / smaller head are pinned above)
          if (/\/H$|headRatio|brachial|armSpan|crotch|eu-eu/.test(j.key)) continue
          const cap = j.key in BEAUTY_EXEMPT ? 5 : 2.5
          expect(Math.abs(j.z), `${tag} ${j.key} z=${j.z.toFixed(2)}`).toBeLessThan(cap)
        }
        // a jaw that tapers (go–go ≥ 0.62 × zy–zy: narrower reads as a corner)
        expect(m['go-go'] / m['zy-zy'], `jaw taper ${tag}`).toBeGreaterThan(0.62)
        expect(m.eLineUpper, `lips behind the E-line ${tag}`).toBeLessThan(0)
        expect(m.mrd1, `open lids ${tag}`).toBeGreaterThan(2.5)
        if (g < 0.5) {
          expect(m['go-go'] / m['zy-zy'], `softer jaw ${tag}`).toBeLessThan(r['go-go'] / r['zy-zy'])
          const er = (x) => x['en-ex'] / x['zy-zy']
          expect(er(m), `larger eyes ${tag}`).toBeGreaterThan(er(r))
          expect(m['al-al'] / m['zy-zy'], `smaller nose ${tag}`).toBeLessThan(
            r['al-al'] / r['zy-zy']
          )
        }
      }
  })

  it('fades in with adulthood, softens with age, and steps aside for big builds', () => {
    const amt = (body) => bodyStyleAmounts({ ...defaultModel3D().body, ...body })
    expect(amt({ age: 11 }).frame).toBe(0)
    expect(amt({ age: 25 }).frame).toBeCloseTo(1)
    expect(amt({ age: 90 }).frame).toBeCloseTo(0.5)
    expect(amt({ stylize: 0 }).frame).toBe(0)
    expect(amt({ stylize: 1 }).frame).toBeCloseTo(1.5)
    expect(amt({ weight: 1 }).soft).toBeLessThan(0.3)
    expect(amt({ muscle: 1 }).soft).toBeLessThan(0.55)
    // an 11-year-old keeps a child's head and legs in every style
    for (const g of [0.05, 0.95]) {
      const r = measure(styled('realistic', { gender: g, age: 11 }), { eyes: false })
      const s = measure(styled('idol', { gender: g, age: 11 }), { eyes: false })
      expect(Math.abs(s.headRatio - r.headRatio)).toBeLessThan(0.001)
      expect(Math.abs(s['crotch/H'] - r['crotch/H'])).toBeLessThan(0.002)
    }
    // a heavy body keeps its waist (absolute girth: the style's longer legs
    // alone make every girth a smaller share of the height)
    const waist = (s) => {
      const m = measure(s, { eyes: false })
      return m['waistMinG/H'] * m.stature
    }
    const heavyR = waist(styled('realistic', { ...WOMAN, weight: 0.95 }))
    expect(waist(styled('natural', { ...WOMAN, weight: 0.95 })) / heavyR).toBeGreaterThan(0.95)
  })

  it('keeps every preset sane in the default style', () => {
    for (const p of PRESETS_3D)
      for (const g of [0.05, 0.95]) {
        const s = defaultModel3D()
        Object.assign(s.body, { gender: g, age: 25 })
        p.apply(s)
        const f = figure(s)
        expect(f.heads, `${p.id} g=${g}`).toBeGreaterThan(6.4)
        expect(f.heads, `${p.id} g=${g}`).toBeLessThan(8.7)
        expect(f.crotch, `${p.id} g=${g}`).toBeLessThan(0.53)
        if (s.body.age >= 18 && s.body.age <= 65) expect(f.neckZ, p.id).toBeGreaterThan(-2.5)
      }
  })
})
