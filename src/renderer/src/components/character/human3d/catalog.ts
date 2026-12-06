// The 3D editor's slider catalogue: every MakeHuman modelling target the
// asset ships, grouped the way game character creators group them (Head,
// Eyes, Nose, Mouth, Jaw…, then Torso, Arms, Legs). Left/right pairs are
// ONE symmetric slider (`sides` keeps the per-side targets for asymmetry
// mode, stored as `id@l` / `id@r` offsets). Pure data + the pure
// state → target-weights function; no THREE.

import type { Human3DState } from '../../../../../shared/character3d'
import { addModifier, ageToMH, macroTargetWeights, type ModifierDef } from './humanMorph'

export interface ShapeSlider {
  id: string
  label: string
  /** Target names for the negative / positive end (both sides when paired). */
  min: string[]
  max: string[]
  /** Unipolar (0..1) blend shapes like "Oval". */
  unipolar?: boolean
  /** Per-side targets for asymmetry offsets. */
  sides?: { l: ModifierDef; r: ModifierDef }
  /** End labels shown under the slider (e.g. "Narrow" / "Wide"). */
  ends?: [string, string]
}

export interface ShapeGroup {
  id: string
  label: string
  /** Camera focus region for this group (see HumanStage.focusRegion). */
  focus: string
  /** Region on the face/body the stage highlights + sculpts by drag. */
  sliders: ShapeSlider[]
}

function single(
  id: string,
  label: string,
  min: string | null,
  max: string,
  ends?: [string, string]
): ShapeSlider {
  return { id, label, min: min ? [min] : [], max: [max], ends }
}

/** `base` like "nose-trans" with ends "down"/"up" → nose-trans-down / -up. */
function bi(
  base: string,
  lo: string,
  hi: string,
  label: string,
  ends?: [string, string]
): ShapeSlider {
  return single(`${base}-${lo}-${hi}`, label, `${base}-${lo}`, `${base}-${hi}`, ends)
}

/** A left/right pair: "{l,r}-{base}-{lo|hi}". */
function lr(
  base: string,
  lo: string,
  hi: string,
  label: string,
  ends?: [string, string]
): ShapeSlider {
  const side = (s: 'l' | 'r'): ModifierDef => ({
    id: `${s}-${base}`,
    min: `${s}-${base}-${lo}`,
    max: `${s}-${base}-${hi}`
  })
  return {
    id: `${base}-${lo}-${hi}`,
    label,
    min: [`l-${base}-${lo}`, `r-${base}-${lo}`],
    max: [`l-${base}-${hi}`, `r-${base}-${hi}`],
    sides: { l: side('l'), r: side('r') },
    ends
  }
}

function uni(target: string, label: string): ShapeSlider {
  return { id: target, label, min: [], max: [target], unipolar: true }
}

const SMALL_BIG: [string, string] = ['Smaller', 'Bigger']
const DOWN_UP: [string, string] = ['Down', 'Up']
const IN_OUT: [string, string] = ['In', 'Out']
const BACK_FWD: [string, string] = ['Back', 'Forward']
const NARROW_WIDE: [string, string] = ['Narrow', 'Wide']
const LESS_MORE: [string, string] = ['Less', 'More']

export const FACE_GROUPS: ShapeGroup[] = [
  {
    id: 'head',
    label: 'Head shape',
    focus: 'head',
    sliders: [
      uni('head-oval', 'Oval'),
      uni('head-round', 'Round'),
      uni('head-rectangular', 'Rectangular'),
      uni('head-square', 'Square'),
      uni('head-triangular', 'Triangular'),
      uni('head-invertedtriangular', 'Inverted triangle'),
      uni('head-diamond', 'Diamond'),
      bi('head-scale-horiz', 'decr', 'incr', 'Width', NARROW_WIDE),
      bi('head-scale-vert', 'decr', 'incr', 'Height', SMALL_BIG),
      bi('head-scale-depth', 'decr', 'incr', 'Depth', SMALL_BIG),
      bi('head-back-scale-depth', 'decr', 'incr', 'Back of head', SMALL_BIG),
      bi('head-fat', 'decr', 'incr', 'Fullness', LESS_MORE),
      bi('head-age', 'decr', 'incr', 'Face age', ['Younger', 'Older']),
      bi('head-angle', 'in', 'out', 'Tilt', IN_OUT),
      bi('head-trans', 'down', 'up', 'Head height', DOWN_UP),
      bi('head-trans', 'backward', 'forward', 'Head forward', BACK_FWD),
      bi('head-trans', 'in', 'out', 'Head sideways', IN_OUT)
    ]
  },
  {
    id: 'forehead',
    label: 'Forehead',
    focus: 'forehead',
    sliders: [
      bi('forehead-scale-vert', 'decr', 'incr', 'Height', ['Low', 'High']),
      bi('forehead-trans', 'backward', 'forward', 'Slope', BACK_FWD),
      bi('forehead-nubian', 'decr', 'incr', 'Brow bulge', LESS_MORE),
      bi('forehead-temple', 'decr', 'incr', 'Temples', ['Hollow', 'Full']),
      bi('eyebrows-trans', 'down', 'up', 'Brow height', DOWN_UP),
      bi('eyebrows-trans', 'backward', 'forward', 'Brow ridge', BACK_FWD),
      bi('eyebrows-angle', 'down', 'up', 'Brow angle', DOWN_UP)
    ]
  },
  {
    id: 'eyes',
    label: 'Eyes',
    focus: 'eyes',
    sliders: [
      lr('eye-scale', 'decr', 'incr', 'Size', SMALL_BIG),
      lr('eye-trans', 'in', 'out', 'Spacing', ['Close', 'Apart']),
      lr('eye-trans', 'down', 'up', 'Height', DOWN_UP),
      lr('eye-height1', 'decr', 'incr', 'Inner opening', ['Narrow', 'Open']),
      lr('eye-height2', 'decr', 'incr', 'Middle opening', ['Narrow', 'Open']),
      lr('eye-height3', 'decr', 'incr', 'Outer opening', ['Narrow', 'Open']),
      // (MakeHuman's corner1 targets move the OUTER corner, corner2 the inner)
      lr('eye-corner1', 'down', 'up', 'Outer corner (tilt)', DOWN_UP),
      lr('eye-corner2', 'down', 'up', 'Inner corner', DOWN_UP),
      lr('eye-push1', 'in', 'out', 'Inner depth', IN_OUT),
      lr('eye-push2', 'in', 'out', 'Outer depth', IN_OUT),
      lr('eye-epicanthus', 'in', 'out', 'Epicanthic fold', LESS_MORE),
      lr('eye-eyefold', 'down', 'up', 'Lid fold', DOWN_UP),
      lr('eye-eyefold', 'concave', 'convex', 'Lid fullness', ['Hollow', 'Full']),
      lr('eye-eyefold-angle', 'down', 'up', 'Lid angle', DOWN_UP),
      lr('eye-bag', 'decr', 'incr', 'Under-eye bags', LESS_MORE),
      lr('eye-bag-height', 'decr', 'incr', 'Bag height', DOWN_UP),
      lr('eye-bag', 'in', 'out', 'Bag depth', IN_OUT),
      bi('x-aegyosal', 'decr', 'incr', 'Aegyo-sal (eye smile)', LESS_MORE)
    ]
  },
  {
    id: 'nose',
    label: 'Nose',
    focus: 'nose',
    sliders: [
      bi('nose-scale-vert', 'decr', 'incr', 'Length', ['Short', 'Long']),
      bi('nose-scale-horiz', 'decr', 'incr', 'Width', NARROW_WIDE),
      bi('nose-scale-depth', 'decr', 'incr', 'Projection', ['Flat', 'Prominent']),
      bi('nose-trans', 'down', 'up', 'Height', DOWN_UP),
      bi('nose-trans', 'backward', 'forward', 'Depth', BACK_FWD),
      bi('nose-trans', 'in', 'out', 'Sideways', IN_OUT),
      bi('nose-width1', 'decr', 'incr', 'Bridge width', NARROW_WIDE),
      bi('nose-width2', 'decr', 'incr', 'Middle width', NARROW_WIDE),
      bi('nose-width3', 'decr', 'incr', 'Base width', NARROW_WIDE),
      bi('nose-hump', 'decr', 'incr', 'Bridge hump', LESS_MORE),
      bi('nose-curve', 'concave', 'convex', 'Profile curve', ['Concave', 'Convex']),
      bi('nose-greek', 'decr', 'incr', 'Greek line', LESS_MORE),
      bi('nose-point-width', 'decr', 'incr', 'Tip width', NARROW_WIDE),
      bi('nose-point', 'down', 'up', 'Tip angle', DOWN_UP),
      bi('nose-volume', 'decr', 'incr', 'Volume', LESS_MORE),
      bi('nose-nostrils-width', 'decr', 'incr', 'Nostril width', NARROW_WIDE),
      bi('nose-nostrils-angle', 'down', 'up', 'Nostril angle', DOWN_UP),
      bi('nose-flaring', 'decr', 'incr', 'Nostril flare', LESS_MORE),
      bi('nose-base', 'down', 'up', 'Base', DOWN_UP),
      bi('nose-septumangle', 'decr', 'incr', 'Septum angle', LESS_MORE),
      bi('nose-compression', 'compress', 'uncompress', 'Compression', ['Pinched', 'Relaxed'])
    ]
  },
  {
    id: 'mouth',
    label: 'Mouth & lips',
    focus: 'mouth',
    sliders: [
      bi('mouth-scale-horiz', 'decr', 'incr', 'Width', NARROW_WIDE),
      bi('mouth-scale-vert', 'decr', 'incr', 'Height', SMALL_BIG),
      bi('mouth-scale-depth', 'decr', 'incr', 'Depth', SMALL_BIG),
      bi('mouth-trans', 'down', 'up', 'Position', DOWN_UP),
      bi('mouth-trans', 'backward', 'forward', 'Protrusion', BACK_FWD),
      bi('mouth-trans', 'in', 'out', 'Sideways', IN_OUT),
      bi('mouth-upperlip-volume', 'decr', 'incr', 'Upper lip fullness', ['Thin', 'Full']),
      bi('mouth-lowerlip-volume', 'decr', 'incr', 'Lower lip fullness', ['Thin', 'Full']),
      bi('mouth-upperlip-height', 'decr', 'incr', 'Upper lip height', SMALL_BIG),
      bi('mouth-lowerlip-height', 'decr', 'incr', 'Lower lip height', SMALL_BIG),
      bi('mouth-upperlip-width', 'decr', 'incr', 'Upper lip width', NARROW_WIDE),
      bi('mouth-lowerlip-width', 'decr', 'incr', 'Lower lip width', NARROW_WIDE),
      bi('mouth-upperlip-middle', 'down', 'up', 'Upper lip centre', DOWN_UP),
      bi('mouth-lowerlip-middle', 'down', 'up', 'Lower lip centre', DOWN_UP),
      bi('mouth-upperlip-ext', 'down', 'up', 'Upper lip ends', DOWN_UP),
      bi('mouth-lowerlip-ext', 'down', 'up', 'Lower lip ends', DOWN_UP),
      bi('mouth-cupidsbow', 'decr', 'incr', "Cupid's bow", LESS_MORE),
      bi('mouth-cupidsbow-width', 'decr', 'incr', "Cupid's bow width", NARROW_WIDE),
      bi('mouth-angles', 'down', 'up', 'Corners', DOWN_UP),
      bi('mouth-philtrum-volume', 'decr', 'incr', 'Philtrum', LESS_MORE),
      bi('mouth-dimples', 'in', 'out', 'Dimples', IN_OUT),
      bi('mouth-laugh-lines', 'in', 'out', 'Laugh lines', IN_OUT)
    ]
  },
  {
    id: 'cheeks',
    label: 'Cheeks',
    focus: 'cheeks',
    sliders: [
      lr('cheek-bones', 'decr', 'incr', 'Cheekbones', ['Soft', 'High']),
      lr('cheek-volume', 'decr', 'incr', 'Fullness', ['Hollow', 'Full']),
      lr('cheek-inner', 'decr', 'incr', 'Inner cheek', LESS_MORE),
      lr('cheek-trans', 'down', 'up', 'Height', DOWN_UP),
      bi('x-cheekhollow', 'decr', 'incr', 'Cheek hollows', ['Full', 'Hollow'])
    ]
  },
  {
    id: 'jaw',
    label: 'Jaw & chin',
    focus: 'jaw',
    // (`x-…` targets are synthetic displacement fields — jawTargets.ts — that
    // fill the gaps in MakeHuman's chin/jaw set)
    sliders: [
      bi('chin-width', 'decr', 'incr', 'Chin width', NARROW_WIDE),
      bi('chin-height', 'decr', 'incr', 'Chin height', SMALL_BIG),
      bi('chin-prominent', 'decr', 'incr', 'Chin projection', ['Receding', 'Strong']),
      single('x-chin-shape', 'Chin shape', 'chin-triangle', 'x-chin-square', ['Pointed', 'Square']),
      single('x-chinfront', 'Chin front', 'x-chinfront-round', 'x-chinfront-flat', [
        'Round',
        'Flat'
      ]),
      bi('x-chinpoint', 'decr', 'incr', 'Chin point', ['Round', 'Pointed']),
      bi('x-chinpad', 'decr', 'incr', 'Chin pad', ['Flat', 'Full']),
      bi('x-sulcus', 'decr', 'incr', 'Lip–chin crease', LESS_MORE),
      bi('x-chintilt', 'back', 'forward', 'Chin tilt', BACK_FWD),
      bi('chin-cleft', 'decr', 'incr', 'Cleft', LESS_MORE),
      bi('x-jaw-angle', 'in', 'out', 'Jaw angle width', NARROW_WIDE),
      // (MakeHuman's "chin bones" drops the gonial angle: incr = lower)
      bi('chin-bones', 'decr', 'incr', 'Jaw angle height', ['High', 'Low']),
      bi('x-jaw-angle', 'backward', 'forward', 'Jaw angle position', BACK_FWD),
      bi('x-jawline', 'decr', 'incr', 'Jawline definition', ['Soft', 'Defined']),
      bi('x-vline', 'decr', 'incr', 'V-line taper', LESS_MORE),
      bi('chin-jaw-drop', 'decr', 'incr', 'Jaw depth', LESS_MORE),
      bi('x-jowl', 'decr', 'incr', 'Jowls', LESS_MORE),
      bi('x-lowerface', 'decr', 'incr', 'Lower face length', ['Short', 'Long']),
      bi('x-facesize', 'decr', 'incr', 'Lower face size', SMALL_BIG),
      bi('chin-prognathism', 'decr', 'incr', 'Underbite', LESS_MORE)
    ]
  },
  {
    id: 'ears',
    label: 'Ears',
    focus: 'ears',
    sliders: [
      lr('ear-scale', 'decr', 'incr', 'Size', SMALL_BIG),
      lr('ear-scale-vert', 'decr', 'incr', 'Height', SMALL_BIG),
      lr('ear-scale-depth', 'decr', 'incr', 'Depth', SMALL_BIG),
      lr('ear-trans', 'down', 'up', 'Position', DOWN_UP),
      lr('ear-trans', 'backward', 'forward', 'Forward', BACK_FWD),
      lr('ear-rot', 'backward', 'forward', 'Rotation', BACK_FWD),
      lr('ear-lobe', 'decr', 'incr', 'Lobe', SMALL_BIG),
      lr('ear-shape', 'pointed', 'triangle', 'Pointed ↔ triangle', ['Pointed', 'Triangle']),
      lr('ear-shape', 'square', 'round', 'Square ↔ round', ['Square', 'Round']),
      lr('ear-wing', 'decr', 'incr', 'Stick-out', LESS_MORE),
      lr('ear-flap', 'decr', 'incr', 'Flap', LESS_MORE)
    ]
  },
  {
    id: 'neck',
    label: 'Neck',
    focus: 'neck',
    sliders: [
      bi('neck-scale-horiz', 'decr', 'incr', 'Width', NARROW_WIDE),
      bi('neck-scale-depth', 'decr', 'incr', 'Depth', SMALL_BIG),
      bi('neck-scale-vert', 'decr', 'incr', 'Length', ['Short', 'Long']),
      bi('neck-double', 'decr', 'incr', 'Double chin', LESS_MORE),
      bi('neck-back-scale-depth', 'decr', 'incr', 'Nape', SMALL_BIG),
      bi('neck-trans', 'backward', 'forward', 'Forward', BACK_FWD),
      bi('neck-trans', 'down', 'up', 'Height', DOWN_UP),
      bi('measure-neck-circ', 'decr', 'incr', 'Thickness', ['Thin', 'Thick'])
    ]
  }
]

export const BODY_GROUPS: ShapeGroup[] = [
  {
    id: 'torso',
    label: 'Torso',
    focus: 'torso',
    sliders: [
      bi('measure-shoulder-dist', 'decr', 'incr', 'Shoulder width', NARROW_WIDE),
      bi('torso-vshape', 'decr', 'incr', 'V-shape', LESS_MORE),
      bi('torso-scale-horiz', 'decr', 'incr', 'Torso width', NARROW_WIDE),
      bi('torso-scale-depth', 'decr', 'incr', 'Torso depth', SMALL_BIG),
      bi('torso-scale-vert', 'decr', 'incr', 'Torso length', ['Short', 'Long']),
      bi('measure-napetowaist-dist', 'decr', 'incr', 'Back length', ['Short', 'Long']),
      bi('torso-muscle-pectoral', 'decr', 'incr', 'Pectorals', LESS_MORE),
      bi('torso-muscle-dorsi', 'decr', 'incr', 'Lats', LESS_MORE),
      bi('measure-bust-circ', 'decr', 'incr', 'Chest', SMALL_BIG),
      bi('measure-underbust-circ', 'decr', 'incr', 'Ribcage', SMALL_BIG),
      bi('measure-frontchest-dist', 'decr', 'incr', 'Chest spread', NARROW_WIDE),
      bi('breast-dist', 'decr', 'incr', 'Breast spacing', ['Close', 'Apart']),
      bi('breast-point', 'decr', 'incr', 'Breast shape', ['Round', 'Pointed']),
      bi('breast-trans', 'down', 'up', 'Breast height', DOWN_UP),
      bi('breast-volume-vert', 'down', 'up', 'Breast lift', DOWN_UP),
      bi('measure-waist-circ', 'decr', 'incr', 'Waist', ['Slim', 'Wide']),
      bi('stomach-pregnant', 'decr', 'incr', 'Belly', ['Flat', 'Round']),
      bi('stomach-tone', 'decr', 'incr', 'Abdominal tone', LESS_MORE),
      bi('stomach-navel', 'down', 'up', 'Navel height', DOWN_UP)
    ]
  },
  {
    id: 'hips',
    label: 'Hips',
    focus: 'hips',
    sliders: [
      bi('measure-hips-circ', 'decr', 'incr', 'Hips', ['Narrow', 'Wide']),
      bi('hip-scale-horiz', 'decr', 'incr', 'Hip width', NARROW_WIDE),
      bi('hip-scale-depth', 'decr', 'incr', 'Hip depth', SMALL_BIG),
      bi('hip-scale-vert', 'decr', 'incr', 'Hip height', SMALL_BIG),
      bi('hip-waist', 'down', 'up', 'Waistline', DOWN_UP),
      bi('measure-waisttohip-dist', 'decr', 'incr', 'Waist to hip', ['Short', 'Long']),
      bi('buttocks-volume', 'decr', 'incr', 'Glutes', LESS_MORE),
      bi('hip-trans', 'backward', 'forward', 'Pelvis tilt', BACK_FWD)
    ]
  },
  {
    id: 'arms',
    label: 'Arms & hands',
    focus: 'arms',
    sliders: [
      bi('measure-upperarm-length', 'decr', 'incr', 'Upper arm length', ['Short', 'Long']),
      bi('measure-lowerarm-length', 'decr', 'incr', 'Forearm length', ['Short', 'Long']),
      bi('measure-upperarm-circ', 'decr', 'incr', 'Upper arm size', ['Thin', 'Thick']),
      lr('upperarm-muscle', 'decr', 'incr', 'Biceps', LESS_MORE),
      lr('upperarm-shoulder-muscle', 'decr', 'incr', 'Deltoids', LESS_MORE),
      lr('upperarm-fat', 'decr', 'incr', 'Upper arm softness', LESS_MORE),
      lr('lowerarm-muscle', 'decr', 'incr', 'Forearm muscle', LESS_MORE),
      lr('lowerarm-fat', 'decr', 'incr', 'Forearm softness', LESS_MORE),
      bi('measure-wrist-circ', 'decr', 'incr', 'Wrist', ['Thin', 'Thick']),
      lr('hand-scale', 'decr', 'incr', 'Hand size', SMALL_BIG),
      lr('hand-fingers-length', 'decr', 'incr', 'Finger length', ['Short', 'Long']),
      lr('hand-fingers-diameter', 'decr', 'incr', 'Finger thickness', ['Slender', 'Thick']),
      lr('hand-fingers-distance', 'decr', 'incr', 'Finger spread', ['Close', 'Spread'])
    ]
  },
  {
    id: 'legs',
    label: 'Legs & feet',
    focus: 'legs',
    sliders: [
      bi('upperlegs-height', 'decr', 'incr', 'Thigh length', ['Short', 'Long']),
      bi('lowerlegs-height', 'decr', 'incr', 'Shin length', ['Short', 'Long']),
      bi('measure-thigh-circ', 'decr', 'incr', 'Thighs', ['Thin', 'Thick']),
      lr('upperleg-muscle', 'decr', 'incr', 'Quads', LESS_MORE),
      lr('upperleg-fat', 'decr', 'incr', 'Thigh softness', LESS_MORE),
      bi('measure-knee-circ', 'decr', 'incr', 'Knees', ['Slim', 'Thick']),
      bi('measure-calf-circ', 'decr', 'incr', 'Calves', ['Thin', 'Thick']),
      lr('lowerleg-muscle', 'decr', 'incr', 'Calf muscle', LESS_MORE),
      bi('measure-ankle-circ', 'decr', 'incr', 'Ankles', ['Slim', 'Thick']),
      lr('leg-valgus', 'decr', 'incr', 'Knee angle', ['Bowed', 'Knock']),
      lr('foot-scale', 'decr', 'incr', 'Foot size', SMALL_BIG)
    ]
  }
]

export const ALL_SHAPE_GROUPS = [...FACE_GROUPS, ...BODY_GROUPS]

export const SLIDER_BY_ID = new Map<string, ShapeSlider>(
  ALL_SHAPE_GROUPS.flatMap((g) => g.sliders.map((s) => [s.id, s] as const))
)

/** The macro sliders in the Body category (state.body keys). */
export const MACRO_SLIDERS: {
  key: string
  label: string
  ends: [string, string]
  min?: number
  max?: number
  step?: number
}[] = [
  { key: 'gender', label: 'Sex', ends: ['Female', 'Male'] },
  { key: 'age', label: 'Age', ends: ['11', '90'], min: 11, max: 90, step: 1 },
  { key: 'height', label: 'Height', ends: ['Petite', 'Tall'] },
  { key: 'weight', label: 'Weight', ends: ['Slender', 'Heavy'] },
  { key: 'muscle', label: 'Muscle', ends: ['Soft', 'Athletic'] },
  { key: 'proportions', label: 'Proportions', ends: ['Uncommon', 'Ideal'] },
  { key: 'ideal', label: 'Idealize', ends: ['Realistic', 'Idealized'] },
  { key: 'breastSize', label: 'Bust', ends: ['Small', 'Full'] },
  { key: 'breastFirmness', label: 'Bust firmness', ends: ['Soft', 'Firm'] }
]

export const ANCESTRY_KEYS = ['african', 'asian', 'caucasian'] as const

/**
 * The "idealize" beauty pass — what game creators start every face from:
 * slightly larger, lifted eyes, a refined nose, a defined cupid's bow with
 * corners that rest up rather than down, higher cheekbones, a cleaner jaw
 * and a longer neck. Slider id → [female, male] amount at idealize = 1
 * (the sex macro blends between them). It sums under the user's own sliders,
 * so every slider still reaches its full range.
 */
export const IDEAL_SHAPE: Record<string, [number, number]> = {
  // eyes: a touch larger and lifted at the outer corner (the anatomy pass
  // already gives them a real fissure length); no lower-lid drop = no stare
  'eye-scale-decr-incr': [0.2, 0.1],
  'eye-corner1-down-up': [0.22, 0.1],
  'eye-height2-decr-incr': [0.05, 0],
  'eye-bag-decr-incr': [-0.35, -0.3],
  // a narrower, more defined nose whose tip points forward, not up
  'nose-scale-horiz-decr-incr': [-0.25, -0.12],
  'nose-scale-vert-decr-incr': [-0.08, 0],
  'nose-point-width-decr-incr': [-0.3, -0.15],
  'nose-width1-decr-incr': [-0.15, -0.05],
  'nose-nostrils-width-decr-incr': [-0.22, -0.1],
  'nose-point-down-up': [-0.08, -0.05],
  // lips: a defined bow, set a little further behind the nose–chin line
  // (the anatomy pass already flattens MakeHuman's pout)
  'mouth-upperlip-volume-decr-incr': [-0.1, -0.1],
  'mouth-scale-depth-decr-incr': [-0.15, -0.15],
  'mouth-scale-horiz-decr-incr': [0.15, 0.05],
  'mouth-cupidsbow-decr-incr': [0.25, 0.1],
  'mouth-angles-down-up': [0.12, 0.08],
  'mouth-trans-backward-forward': [-0.05, 0],
  // a defined zygomatic prominence over some infraorbital fullness; a woman
  // keeps her cheek fullness (hollows read gaunt)
  'cheek-bones-decr-incr': [0.6, 0.5],
  'cheek-inner-decr-incr': [0.4, 0.3],
  'cheek-volume-decr-incr': [0.15, -0.1],
  // a clean jaw and a chin that carries the profile
  'chin-width-decr-incr': [-0.22, 0.15],
  // (her jaw angles a little in: MakeHuman's woman measures +0.7 SD across
  // the gonial angles — the "masculine, square" read)
  'x-jaw-angle-in-out': [-0.25, 0],
  'chin-bones-decr-incr': [-0.28, 0.3],
  'chin-prominent-decr-incr': [0.25, 0.25],
  'chin-height-decr-incr': [0, 0.1],
  'head-fat-decr-incr': [-0.05, -0.15],
  'forehead-temple-decr-incr': [0.12, 0.08],
  // (only a hint of extra neck length: a longer AND thinner neck was the
  // single biggest "giraffe" cue — ANSUR II puts a woman's neck at 0.20 H
  // round, MakeHuman's is 0.16 H before this pass thins it further)
  'neck-scale-vert-decr-incr': [0.04, 0],
  'neck-double-decr-incr': [-0.4, -0.4],
  // a man's V: shoulders and lats over the waist
  'torso-vshape-decr-incr': [0, 0.35]
}

/**
 * Anatomical calibration — ALWAYS on, under everything else. Measured on the
 * morphed mesh against published norms (anthropometry.ts; pinned by
 * tests/faceProportions.test.js), MakeHuman's macro targets leave a few
 * systematic errors that read as "something is off" in every face and body:
 *   · eye fissures ~5 mm short (en–ex ≈ 25 mm vs 30–31 mm, −3 SD in every
 *     ancestry) — small, beady eyes;
 *   · male upper lids hang ~2 mm low (MRD1 ≈ 1.5 mm vs 3.6) — a sleepy,
 *     vacant stare; elders far lower still;
 *   · a short face under a tall vault (n–gn −1.5 SD, eyes below mid-head);
 *   · narrow male shoulders (biacromial 0.21 H vs 0.24 H), small female feet
 *     (0.133 H vs 0.150 H), high elbows (upper arm short, forearm long);
 *   · an underweight build: girths 1–1.5 SD under ANSUR II, neck and
 *     forearms 2–4 SD (a gangly teenager), and short female legs.
 * Slider id (or a raw target name) → [female, male] (+ optional extra
 * [female, male] at old age, blended by MakeHuman's 'old' age weight).
 * Like the ideal pass it sums under the user's sliders, which keep their range.
 */
export const ANATOMY_SHAPE: Record<string, number[]> = {
  // eyes: a longer fissure (scale opens the lids, not the eyeball; the push
  // targets bring the canthi forward/out) and an upper lid that clears the iris
  'eye-scale-decr-incr': [0.35, 0.45],
  'eye-push1-in-out': [0.5, 0.5],
  'eye-push2-in-out': [0.15, 0.15],
  // … which pulls the inner corners together: set the eyes back apart
  'eye-trans-in-out': [0.35, 0.2],
  'expr/eye-left-opened-up': [0, 0.75, 0.45, 0.6],
  'expr/eye-right-opened-up': [0, 0.75, 0.45, 0.6],
  // relaxed lips: MakeHuman's rest mouth is pursed — a narrow mouth whose
  // lips bunch forward as a rounded pout ahead of corners drawn into the
  // cheek (front / 3/4 / profile renders at portrait distance). The corners
  // settle back and out, the mouth widens a little and the lip fronts
  // flatten; the E-line position barely moves (lips stay a few mm behind it)
  'expr/mouth-retraction': [0.32, 0.32],
  // lips lightly closed (not pushed out), corners at rest a hair up
  'expr/mouth-compression': [0.08, 0.08],
  'expr/mouth-corner-puller': [0.08, 0.06],
  'mouth-scale-horiz-decr-incr': [0.12, 0.12],
  'mouth-scale-depth-decr-incr': [-0.15, -0.15],
  // … and give the lips their anatomy: MakeHuman's are two smooth pillows
  // with a flat front, the upper as full as the lower. Real resting lips
  // have a Cupid's bow and tubercle, philtral columns, an upper red lip
  // thinner and set back from a lower one that shows more red but isn't
  // everted (a fuller lower lip read as a pout)
  'mouth-cupidsbow-decr-incr': [0.25, 0.2],
  'mouth-upperlip-middle-down-up': [0.2, 0.15],
  'mouth-philtrum-volume-decr-incr': [0.4, 0.25],
  'mouth-upperlip-volume-decr-incr': [-0.25, -0.3],
  'mouth-lowerlip-volume-decr-incr': [0, -0.05],
  'mouth-lowerlip-height-decr-incr': [0.15, 0.1],
  // the nose: a defined (not bulbous) tip, alae that don't flare, nostrils
  // tucked under the tip instead of showing from the front
  'nose-volume-decr-incr': [-0.2, -0.15],
  'nose-point-width-decr-incr': [-0.15, -0.1],
  'nose-flaring-decr-incr': [-0.3, -0.2],
  'nose-nostrils-angle-down-up': [0.3, 0.2],
  // face height: a little more lower face under the same vault, a longer
  // upper lip. Spread over the whole lower third (x-lowerface carries the
  // mouth down too) rather than all in the chin: chin height alone drops the
  // mandible 2 cm per unit and gave a long, pointed chin under a short upper
  // lip (sto–gn ≈ 2.9 × sn–sto vs the 2.0–2.2 measured)
  'chin-height-decr-incr': [0.3, 0.2],
  'x-lowerface-decr-incr': [0.3, 0.25],
  'mouth-trans-down-up': [-0.15, -0.15],
  // the chin (judged in front / 3/4 / profile renders and on the profile):
  // MakeHuman's reads as a separate ball — a round, fleshy pad standing out
  // of a weak jawline, a deep crease under the lower lip (5–6 mm vs 3.5 ± 2)
  // and a hollow beside it, receding ≈ 7.5 mm behind the lower lip (≈ 4.5
  // measured) over a soft chin–neck angle (≈ 130° vs 117 ± 10). A little
  // more projection, a flatter and rounder pad, the crease and the hollow
  // beside the chin filled, a crisp jaw border and a cleaner under-chin
  'chin-prominent-decr-incr': [0.3, 0.25],
  'x-sulcus-decr-incr': [-0.9, -0.7],
  'x-chinpad-decr-incr': [-0.2, -0.15],
  'x-chinfront': [0.25, 0.3],
  'x-chinpoint-decr-incr': [-0.3, -0.2],
  'x-jowl-decr-incr': [0.15, 0.2],
  'x-jawline-decr-incr': [0.35, 0.35],
  'neck-double-decr-incr': [-0.45, -0.45],
  // body (segment lengths + girths: see the ANSUR II block at the end)
  // MakeHuman's hands are modelled spread for rigging: a relaxed hand holds
  // its fingers together (the splay read as clawed hands beside the thighs)
  'hand-fingers-distance-decr-incr': [-0.5, -0.5],
  // body mass: MakeHuman's "average" young adult is underweight — every girth
  // 1–1.5 SD under ANSUR II (2012, ≤ 35 y, as ratios of stature) and the
  // limbs and neck far more (neck −2…−4 SD, forearm −2, wrist −3): stick
  // arms on a long, thin neck read as a gangly teenager, not an adult.
  // Muscle tone + neck depth here; the girths themselves are fitted below
  // (biceps/forearm judged relaxed, ≈ 15–25 / 6 mm under ANSUR's flexed values).
  // (neck depth, not just width: the width target also spreads the jaw angle)
  'neck-scale-depth-decr-incr': [0.8, 0.55],
  'upperarm-muscle-decr-incr': [0, 0.25],
  'upperarm-fat-decr-incr': [0.15, 0],
  'lowerarm-muscle-decr-incr': [0.25, 0.4],
  // (every girth target also spreads the pelvis — hip breadth +1.1 SD, a
  // pear-shaped figure, worst on a man — so the fit below narrows it back)
  'measure-hips-circ-decr-incr': [0.12, 0],
  'upperleg-muscle-decr-incr': [0, 0.2],
  'torso-muscle-pectoral-decr-incr': [0, 0.35],
  // ── ANSUR II body calibration (2026-11-14) ── fitted by least squares so the
  // average young adult (weight/muscle 0.5, realistic style, idealize 0.6)
  // lands on the ANSUR II means (≤ 35 y, ratios of stature) for every girth,
  // depth and segment length judged in anthropometry.ts — chest girth/depth
  // at the bust point, waist depth/breadth at the omphalion, buttock depth,
  // ankle, neck length — not the "fit, slim" −0.5…−1 SD it sat at before,
  // which read as a skinny teenager in every pose. Face measures were held
  // fixed during the fit. Pinned by tests/faceProportions.test.js.
  'measure-shoulder-dist-decr-incr': [0.48, 0.5],
  'torso-scale-depth-decr-incr': [0.5, 0.09],
  'measure-bust-circ-decr-incr': [0.21, 0.14],
  'measure-underbust-circ-decr-incr': [0.13, 0.27],
  'measure-waist-circ-decr-incr': [0.65, 0.94],
  // (the fit alone left a lower-belly bulge under a deep sway-back in
  // profile — judged in side renders: flatter belly, a little less pelvis depth)
  'stomach-pregnant-decr-incr': [-0.47, -0.48],
  'hip-scale-horiz-decr-incr': [-0.22, -0.06],
  'hip-scale-depth-decr-incr': [0.43, 0.4],
  'torso-scale-horiz-decr-incr': [0.1, 0.15],
  'buttocks-volume-decr-incr': [0.22, 0.3],
  'measure-upperarm-circ-decr-incr': [0.38, 0.26],
  'lowerarm-fat-decr-incr': [0.54, 0.4],
  'measure-wrist-circ-decr-incr': [-0.07, 0.14],
  'measure-thigh-circ-decr-incr': [0.3, 0.05],
  'upperleg-fat-decr-incr': [0.34, 0.38],
  'measure-calf-circ-decr-incr': [0.41, 0.28],
  'measure-ankle-circ-decr-incr': [0.42, 0.67],
  'measure-neck-circ-decr-incr': [0.62, 0.37],
  'measure-upperarm-length-decr-incr': [0.42, 0.38],
  'measure-lowerarm-length-decr-incr': [0.23, -0.42],
  'upperarm-shoulder-muscle-decr-incr': [0.12, 0.08],
  'foot-scale-decr-incr': [0.45, 0.09],
  'hand-scale-decr-incr': [0.24, -0.28]
}

/**
 * Per-ancestry calibration on top (weighted by the normalized ancestry mix),
 * where one of MakeHuman's ethnic targets misses its population's measured
 * means: the caucasian face has a short upper lip and lower face (sn–sto
 * 12–15 mm vs 20–22) and a broad nose (al–al +3 SD); the african one a thin,
 * short upper lip (red lip 7 mm vs 13; sn–sto 17–19 vs 24–26).
 */
/**
 * Adult segment lengths from the same ANSUR II fit, kept apart from
 * ANATOMY_SHAPE because they only apply once grown (× 1 − the child share of
 * the age blend): a child keeps MakeHuman's child proportions, whose stature
 * is already lifted onto the CDC curve (childHeightBoost). Her neck was once
 * cut short to cure a "giraffe" read that really came from its THINNESS; at
 * the ANSUR girth it has its measured length back.
 */
export const ANATOMY_ADULT_LENGTHS: Record<string, number[]> = {
  'upperlegs-height-decr-incr': [0.18, 0.19],
  'lowerlegs-height-decr-incr': [0.28, -0.14],
  'neck-scale-vert-decr-incr': [0.25, 0.12]
}

export const ANCESTRY_SHAPE: Record<'african' | 'asian' | 'caucasian', Record<string, number[]>> = {
  caucasian: {
    'mouth-trans-down-up': [-0.8, -0.75],
    'chin-height-decr-incr': [0, 0.2],
    // (the white male chin already projects: ahead of the lower lip otherwise)
    'chin-prominent-decr-incr': [0, -0.25],
    'nose-scale-horiz-decr-incr': [-0.55, -0.4],
    'nose-nostrils-width-decr-incr': [-0.2, -0.1]
  },
  african: {
    'mouth-trans-down-up': [-0.4, -0.5],
    'mouth-upperlip-height-decr-incr': [0.8, 0.8],
    'mouth-upperlip-middle-down-up': [0.65, 0.65]
  },
  // the asian macro (vs the Malay / East-Asian means [M]): a heavy lower red
  // lip under a thin upper one (sto–li +1.5 SD, ls–sto −1.3), a short eye
  // fissure (biocular −2 SD) and, on the woman, a lower lid that rides high
  // (MRD2 −1.3 SD) — the "heavy lips, small eyes" read
  asian: {
    'mouth-lowerlip-volume-decr-incr': [-0.35, -0.2],
    'mouth-upperlip-height-decr-incr': [0.3, 0.25],
    'eye-push1-in-out': [0.25, 0.4],
    'eye-height2-decr-incr': [0.2, 0],
    // … and a chin that projects less than the European one (Korean vs
    // European-American profiles), so the shared chin pass is eased back
    'chin-prominent-decr-incr': [-0.1, -0.2]
  }
}

/**
 * Body-proportion STYLES (state.body.style) — how game and 3D-animation
 * characters depart from measured people. The anatomy pass above calibrates
 * an ordinary adult (ANSUR II: ≈ 7.5 heads, crotch at 0.48 H, an everyday
 * build); character artists draw the canon instead (Loomis / Fairbanks /
 * Bammes; AAA heroes, Korean–Chinese MMO and idol creators, Sims, Arcane):
 *   · a smaller head on a longer body: 8 heads idealized, 8.5 heroic, the
 *     midpoint of the figure at the crotch (legs ≥ half the height, the
 *     extra length in the shins on women);
 *   · the man's shoulders ≈ 2 head-heights broad over narrow hips (an
 *     inverted triangle, shoulder ≈ 1.3 × hip breadth); the woman's shoulders
 *     ≈ her hips with a narrower waist (waist ≈ 0.7 × hip girth);
 *   · smaller hands and feet, slimmer wrists, ankles and knees, a flatter
 *     belly and a longer, slimmer neck on women.
 * Each style is three sex-blended slider passes plus MakeHuman's own "ideal
 * proportions" macro target, summed under the user's sliders:
 *   head  — the three head-scale targets ([female, male]; −0.1 ≈ −2.5 %);
 *   ideal — weight of the idealproportions macro target on top of the
 *           Proportions slider (the man's broad shoulders and long shins, the
 *           woman's narrow hips and small hands come from it);
 *   frame — lengths and breadths: the same on every build;
 *   soft  — waist, girths and muscle definition: fades out on heavy, very
 *           slender or very muscular builds (they bring their own shape).
 * The whole style fades in with adulthood and halves by old age, so children
 * and elders keep their own proportions (bodyStyleAmounts). 'realistic' is
 * the calibrated look with no pass at all. Pinned by faceProportions.test.js.
 */
export interface BodyStyle {
  id: string
  label: string
  icon: string
  head: [number, number]
  ideal: [number, number]
  /** Offset on the Muscle macro (toned / athletic), scaled like `soft`. */
  muscle: [number, number]
  frame: Record<string, [number, number]>
  soft: Record<string, [number, number]>
  /**
   * The style's FACE — how game / 3D-animation characters draw a face (a
   * woman's softer, narrower jaw, fuller cheeks, larger eyes, a smaller nose,
   * fuller lips; a man's cleaner jaw and brighter eyes). Scaled like `frame`
   * (a child keeps a child's face); 'realistic' has none.
   */
  face?: Record<string, [number, number]>
}

/**
 * The game styles' face (natural, heroic, idol, stylized): the AAA / life-sim
 * heroine and hero, judged in
 * renders beside beauty-filtered K-drama / C-drama stills and game creators
 * (BDO, Lost Ark, inZOI). Her: a softer, narrower jaw that tapers to a small
 * rounded chin, a shorter lower face, full cheek apples (no hollows), larger
 * open eyes lifted a touch at the outer corner over a hint of aegyo-sal, a
 * smaller refined nose, fuller lips with a defined bow. Him: a cleaner,
 * defined jaw, a straighter refined nose, brighter eyes, no jowls.
 * [female, male]; scaled like the frame pass.
 */
const NATURAL_FACE: Record<string, [number, number]> = {
  // eyes: a longer fissure (not a taller one — more sclera reads as a stare),
  // lifted a touch at the outer corner, a hint of aegyo-sal
  'eye-scale-decr-incr': [0.4, 0.1],
  // (a rounder opening: the lids meet the iris top and nearly its bottom)
  'eye-height2-decr-incr': [0.12, 0],
  'eye-push2-in-out': [0.15, 0.05],
  'eye-corner1-down-up': [0.06, 0.04],
  'eye-bag-decr-incr': [-0.2, -0.15],
  'x-aegyosal-decr-incr': [0.4, 0.1],
  // a soft, rounded forehead and full temples
  'forehead-temple-decr-incr': [0.2, 0.05],
  'forehead-trans-backward-forward': [0.15, 0],
  // a smaller, refined nose
  'nose-scale-horiz-decr-incr': [-0.25, -0.05],
  'nose-scale-vert-decr-incr': [-0.15, 0],
  'nose-point-width-decr-incr': [-0.3, -0.1],
  'nose-volume-decr-incr': [-0.15, -0.05],
  'nose-nostrils-width-decr-incr': [-0.1, -0.05],
  'nose-point-down-up': [0.1, 0],
  'nose-greek-decr-incr': [0.1, 0.15],
  // a defined bow over a fuller upper red lip, a little flatter in front.
  // Never a narrower mouth or more lip VOLUME (both push the lips forward
  // into MakeHuman's pout), no extra corner lift or pull (a smirk with deep
  // smile folds) and no pushing the mouth back into the face (the cheeks
  // stay where they were and fold round the corners)
  'mouth-upperlip-height-decr-incr': [0.15, 0],
  'mouth-upperlip-volume-decr-incr': [0.08, 0],
  'mouth-lowerlip-volume-decr-incr': [-0.15, 0],
  'mouth-scale-horiz-decr-incr': [0.05, 0],
  'mouth-scale-depth-decr-incr': [-0.1, -0.05],
  'mouth-cupidsbow-decr-incr': [0.2, 0.05],
  'mouth-angles-down-up': [0, 0.02],
  // full cheek apples under the eyes, no hollows (him: a little structure);
  // (cheek "volume" swells the LOWER cheek: only a touch, for the rounder
  // cheek-to-jaw curve below — more reads as a wide, puffy face)
  'cheek-inner-decr-incr': [0.15, 0.05],
  'cheek-bones-decr-incr': [-0.3, 0.15],
  'x-cheekhollow-decr-incr': [-0.25, 0.05],
  // her jaw: narrower at the angles, tapering to a small rounded chin
  'x-jaw-angle-in-out': [-0.08, 0],
  'x-vline-decr-incr': [0.2, 0.05],
  'chin-width-decr-incr': [-0.15, 0],
  // (an egg, not a long oval: a short lower third, a SMALL ROUND chin and a
  // rounder cheek-to-jaw curve)
  'x-chinpoint-decr-incr': [-0.2, 0],
  'x-chinfront': [-0.2, 0],
  'cheek-volume-decr-incr': [0.1, 0],
  'x-facesize-decr-incr': [-0.4, -0.05],
  'x-lowerface-decr-incr': [-0.5, -0.05],
  'chin-height-decr-incr': [-0.25, 0],
  'chin-bones-decr-incr': [-0.1, 0],
  'x-jawline-decr-incr': [0.1, 0.25],
  'x-jowl-decr-incr': [-0.2, -0.15],
  // (the shorter lower face raises the chin landmark the neck is measured
  // under, and the neck reads thinner: give it back)
  'measure-neck-circ-decr-incr': [0.2, 0]
}

// (Frame lengths are relative to the anatomy pass: when the ANSUR II fit
// gave the realistic woman her measured neck and shin, the styles' thigh /
// shin / neck entries were offset by the same amount so each style keeps the
// silhouette it was tuned to — hence the negative neck values; her hand
// size likewise.)
export const BODY_STYLES: BodyStyle[] = [
  {
    id: 'realistic',
    label: 'Realistic',
    icon: 'ruler',
    head: [0, 0],
    ideal: [0, 0],
    muscle: [0, 0],
    frame: {},
    soft: {}
  },
  {
    // the default: an AAA / life-sim game character — ≈ 8 heads, legs half
    // the height, a cleaner waist, smaller hands; still reads as a person
    id: 'natural',
    label: 'Natural',
    icon: 'gamepad-2',
    head: [-0.07, -0.25],
    ideal: [0.6, 0.6],
    muscle: [0.05, 0.1],
    frame: {
      'upperlegs-height-decr-incr': [0.22, 0.03],
      'lowerlegs-height-decr-incr': [-0.03, 0.29],
      'neck-scale-vert-decr-incr': [-0.43, -0.07],
      // (his neck carries the broader frame: a thin stalk under a small head
      // read as a boy in a man's shoulders)
      'measure-neck-circ-decr-incr': [0.1, 0.4],
      'hand-scale-decr-incr': [-0.19, -0.25],
      // a woman's shoulders ≈ her hips (not the square, boxy corner), knees
      // that meet instead of a bow-legged gap
      'measure-shoulder-dist-decr-incr': [-0.3, 0.1],
      'hip-scale-horiz-decr-incr': [-0.1, -0.05],
      'leg-valgus-decr-incr': [0.25, 0]
    },
    soft: {
      'measure-waist-circ-decr-incr': [-0.4, -0.3],
      'measure-thigh-circ-decr-incr': [-0.2, 0],
      'measure-knee-circ-decr-incr': [-0.2, -0.1],
      'stomach-pregnant-decr-incr': [-0.15, -0.2],
      'torso-muscle-pectoral-decr-incr': [0, 0.2],
      'upperarm-shoulder-muscle-decr-incr': [-0.25, 0.2]
    },
    face: NATURAL_FACE
  },
  {
    // action hero / heroine: 8.5 heads, a broad V over a narrow waist,
    // athletic definition
    id: 'heroic',
    label: 'Heroic',
    icon: 'shield',
    head: [-0.15, -0.28],
    ideal: [0.8, 1],
    muscle: [0.2, 0.25],
    frame: {
      'neck-scale-vert-decr-incr': [-0.55, -0.12],
      'upperlegs-height-decr-incr': [0.32, 0.06],
      'lowerlegs-height-decr-incr': [0.02, 0.34],
      'measure-shoulder-dist-decr-incr': [0.1, 0.25],
      'torso-vshape-decr-incr': [0.1, 0.35],
      'measure-neck-circ-decr-incr': [0, 0.3],
      'hand-scale-decr-incr': [-0.19, -0.15],
      'hip-scale-horiz-decr-incr': [-0.1, -0.1]
    },
    soft: {
      'measure-waist-circ-decr-incr': [-0.45, -0.4],
      'stomach-pregnant-decr-incr': [-0.25, -0.3],
      'stomach-tone-decr-incr': [0.3, 0.5],
      'torso-muscle-pectoral-decr-incr': [0.1, 0.5],
      'torso-muscle-dorsi-decr-incr': [0.1, 0.4],
      'upperarm-shoulder-muscle-decr-incr': [0.3, 0.5],
      'upperarm-muscle-decr-incr': [0.1, 0.3],
      'buttocks-volume-decr-incr': [0.2, 0.2],
      'upperleg-muscle-decr-incr': [0.2, 0.3],
      'lowerleg-muscle-decr-incr': [0.1, 0.2]
    },
    face: NATURAL_FACE
  },
  {
    // K-pop idol / East-Asian MMO: a small head, very long legs and neck, a
    // slim frame with fine wrists, ankles, hands and feet
    id: 'idol',
    label: 'Idol',
    icon: 'star',
    head: [-0.17, -0.25],
    ideal: [0.8, 0.7],
    muscle: [-0.05, 0],
    frame: {
      'upperlegs-height-decr-incr': [0.37, 0.11],
      'lowerlegs-height-decr-incr': [0.17, 0.49],
      'torso-scale-vert-decr-incr': [-0.1, -0.05],
      // (long and slender, never a stalk: −2 SD of neck girth read as a giraffe)
      'neck-scale-vert-decr-incr': [-0.35, -0.02],
      'measure-neck-circ-decr-incr': [-0.1, -0.05],
      'measure-shoulder-dist-decr-incr': [-0.15, 0.15],
      'hip-scale-horiz-decr-incr': [-0.15, -0.1],
      'hand-scale-decr-incr': [-0.29, -0.3],
      'foot-scale-decr-incr': [-0.2, -0.15],
      'measure-wrist-circ-decr-incr': [-0.2, -0.15],
      'measure-ankle-circ-decr-incr': [-0.25, -0.15],
      'leg-valgus-decr-incr': [0.25, 0]
    },
    soft: {
      'measure-waist-circ-decr-incr': [-0.6, -0.4],
      'measure-thigh-circ-decr-incr': [-0.35, -0.25],
      'measure-calf-circ-decr-incr': [-0.3, -0.2],
      'measure-upperarm-circ-decr-incr': [-0.3, -0.2],
      'measure-knee-circ-decr-incr': [-0.3, -0.2],
      'stomach-pregnant-decr-incr': [-0.2, -0.2],
      'torso-scale-depth-decr-incr': [-0.1, -0.1],
      'upperarm-shoulder-muscle-decr-incr': [-0.2, 0]
    },
    face: NATURAL_FACE
  },
  {
    // feature animation (Arcane-like stylized realism): pushed silhouettes —
    // an hourglass, an inverted triangle — on slender limbs
    id: 'stylized',
    label: 'Stylized',
    icon: 'clapperboard',
    head: [-0.05, -0.15],
    ideal: [0.7, 0.9],
    muscle: [0, 0.1],
    frame: {
      'upperlegs-height-decr-incr': [0.32, 0.06],
      'lowerlegs-height-decr-incr': [0.07, 0.39],
      'neck-scale-vert-decr-incr': [-0.35, -0.07],
      'measure-shoulder-dist-decr-incr': [-0.1, 0.3],
      'torso-vshape-decr-incr': [0, 0.4],
      'hip-scale-horiz-decr-incr': [0.05, -0.2],
      'measure-wrist-circ-decr-incr': [-0.25, -0.1],
      'measure-ankle-circ-decr-incr': [-0.3, -0.15],
      'leg-valgus-decr-incr': [0.2, 0]
    },
    soft: {
      'measure-waist-circ-decr-incr': [-1, -0.5],
      'measure-hips-circ-decr-incr': [0.35, -0.1],
      'measure-thigh-circ-decr-incr': [-0.2, -0.2],
      'measure-calf-circ-decr-incr': [-0.25, -0.2],
      'measure-upperarm-circ-decr-incr': [-0.25, 0],
      'stomach-pregnant-decr-incr': [-0.3, -0.3],
      'torso-muscle-pectoral-decr-incr': [0, 0.35],
      'upperarm-shoulder-muscle-decr-incr': [-0.2, 0.15]
    },
    face: NATURAL_FACE
  }
]

export const BODY_STYLE_BY_ID = new Map(BODY_STYLES.map((s) => [s.id, s]))
export const DEFAULT_BODY_STYLE = 'natural'

const smooth = (e0: number, e1: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)))
  return t * t * (3 - 2 * t)
}

/**
 * How much of the body style applies: `frame` (lengths, head) and `soft`
 * (girths, muscle). Strength = state.body.stylize (0.5 → 1×, 1 → 1.5×); fades
 * in over adolescence (a child keeps a child's head and legs), halves by 90 y,
 * and the soft part steps aside for heavy, very slender or very muscular builds.
 */
export function bodyStyleAmounts(body: Human3DState['body']): { frame: number; soft: number } {
  const st = Math.max(0, Math.min(1, body.stylize ?? 0.5))
  const k = st <= 0.5 ? st * 2 : 1 + (st - 0.5)
  const a = ageToMH(maturityAge(body.age, body.gender))
  const child = a < 0.5 ? Math.max(0, 1 - (a - 0.1875) * 3.2) : 0
  const old = Math.max(0, a * 2 - 1)
  const frame = k * (1 - child) * (1 - 0.5 * old)
  const wt = body.weight ?? 0.5
  const build =
    (1 - 0.75 * smooth(0.6, 1, wt)) *
    (1 - 0.5 * smooth(0.35, 0, wt)) *
    (1 - 0.5 * smooth(0.65, 1, body.muscle ?? 0.5))
  return { frame, soft: frame * build }
}

function bodyStyleOf(body: Human3DState['body']): BodyStyle | null {
  const style = BODY_STYLE_BY_ID.get(body.style) || BODY_STYLE_BY_ID.get(DEFAULT_BODY_STYLE)
  return style && style.id !== 'realistic' ? style : null
}

/**
 * The iris size the style draws (× a real 11.8 mm iris): the game styles give
 * the "circle lens" iris of beauty-filtered photos and game heroines — more
 * iris, less white in the same opening; 'realistic' keeps the real one.
 */
export function irisScale(body: Human3DState['body']): number {
  return bodyStyleOf(body) ? 1 + 0.1 * Math.min(1, bodyStyleAmounts(body).frame) : 1
}

/** The Muscle macro the body is built with: the slider plus the style's tone. */
function styledMuscle(body: Human3DState['body']): number {
  const style = bodyStyleOf(body)
  const m = body.muscle ?? 0.5
  if (!style) return m
  const g = Math.max(0, Math.min(1, body.gender))
  const off = style.muscle[0] + (style.muscle[1] - style.muscle[0]) * g
  return Math.max(0, Math.min(1, m + off * bodyStyleAmounts(body).soft))
}

/** The body-style passes for `body` (`age` = the maturity-mapped years). */
function addBodyStyle(w: Map<string, number>, body: Human3DState['body'], age: number) {
  const style = bodyStyleOf(body)
  if (!style) return
  const { frame, soft } = bodyStyleAmounts(body)
  if (!(frame > 0)) return
  const g = body.gender
  addPass(w, style.frame, frame, g)
  addPass(w, style.soft, soft, g)
  if (style.face) addPass(w, style.face, frame, g)
  const [hf, hm] = style.head
  for (const id of HEAD_SCALE) addPass(w, { [id]: [hf, hm] }, frame, g)
  // MakeHuman's idealproportions target on top of the Proportions slider
  // (capped so a slider already at Ideal isn't pushed into caricature)
  const gg = Math.max(0, Math.min(1, g))
  const want = (style.ideal[0] + (style.ideal[1] - style.ideal[0]) * gg) * frame
  const add = Math.min(want, Math.max(0, 1.4 - Math.max(0, 2 * body.proportions - 1)))
  if (!(add > 1e-4)) return
  for (const [t, v] of macroTargetWeights({ ...body, age, proportions: 1 }))
    if (t.endsWith('-idealproportions')) w.set(t, (w.get(t) || 0) + v * add)
}

/**
 * MakeHuman's children stare: the child blend leaves the upper lid high on
 * the eye (MRD1 ≈ 5.3 mm at 11 y vs ≈ 4 measured — the iris top bare), so it
 * settles by the child share of the age blend.
 */
const CHILD_LIDS: Record<string, number[]> = {
  'expr/eye-left-slit': [0.25, 0.25],
  'expr/eye-right-slit': [0.25, 0.25]
}

/** The child share of MakeHuman's age blend (1 at 11 y … 0 once adult). */
function childShare(mhYears: number) {
  return Math.max(0, Math.min(1, (0.5 - ageToMH(mhYears)) / (0.5 - 0.1875)))
}

/** MakeHuman's 'old' age weight (0 up to 25 y … 1 at 90 y). */
function oldWeight(age: number) {
  return Math.max(0, ageToMH(age) * 2 - 1)
}

/** Sum a sex-blended slider table (× amount) into the target weights. */
function addPass(
  w: Map<string, number>,
  table: Record<string, number[]>,
  amount: number,
  gender: number,
  old = 0
) {
  if (!(amount > 0)) return
  const g = Math.max(0, Math.min(1, gender))
  for (const [id, [f, m, fo = 0, mo = 0]] of Object.entries(table)) {
    const v = (f + (m - f) * g + (fo + (mo - fo) * g) * old) * amount
    if (Math.abs(v) < 1e-4) continue
    const slider = SLIDER_BY_ID.get(id)
    if (!slider) {
      if (id.includes('/') && v > 0) w.set(id, (w.get(id) || 0) + v) // raw target
      continue
    }
    if (slider.unipolar && v < 0) continue
    for (const t of v < 0 ? slider.min : slider.max) w.set(t, (w.get(t) || 0) + Math.abs(v))
  }
}

/**
 * The Height slider on a plausible adult scale. MakeHuman's own min/max
 * height targets span 1.24 → 2.33 m for a woman (1.36 → 2.45 m for a man) —
 * dwarfism to gigantism, with the head scaled along (a 2.3 m adult with a
 * 28 cm head) — and its upper half is twice as steep as the lower. Squeezed
 * here so the slider runs evenly over ≈ ±3 SD of real adult stature
 * (women ≈ 1.43–1.83 m, men ≈ 1.55–1.97 m; ANSUR II mean ± SD
 * 1626 ± 64 / 1755 ± 69 mm) with 0.5 untouched.
 */
export function plausibleHeight(h: number): number {
  const x = Math.max(0, Math.min(1, h))
  return x < 0.5 ? 0.5 - (0.5 - x) * HEIGHT_SPAN[0] : 0.5 + (x - 0.5) * HEIGHT_SPAN[1]
}
/** MakeHuman height-weight span used below / above the middle (measured). */
const HEIGHT_SPAN = [0.47, 0.325]
const HEAD_SCALE = [
  'head-scale-horiz-decr-incr',
  'head-scale-vert-decr-incr',
  'head-scale-depth-decr-incr'
]

/**
 * MakeHuman's children are small for their age (an 11-year-old girl 1.27 m,
 * a 15-year-old 1.49 m vs CDC medians 1.44 / 1.62 m): lift the height macro
 * by the child share of the age blend.
 */
function childHeightBoost(mhYears: number, gender: number) {
  const a = ageToMH(mhYears)
  const child = a < 0.5 ? Math.max(0, 1 - (a - 0.1875) * 3.2) : 0
  const g = Math.max(0, Math.min(1, gender))
  return child * (0.3 - 0.13 * g)
}

/**
 * Years → the age MakeHuman's macros should see. Its child → adult blend runs
 * linearly from 11 to 25, so an 18-year-old renders HALF a child (1.44 m, a
 * child's skull and face) — a big part of the "something is wrong" look of
 * young adults. Real faces and bodies are essentially adult by ≈ 17 (women)
 * to ≈ 19 (men), so the blend is finished there instead; from then on the
 * years pass through unchanged.
 */
export function maturityAge(years: number, gender: number): number {
  if (!(years < 25)) return years
  const done = 17 + 2 * Math.max(0, Math.min(1, gender))
  if (years >= done) return 25
  return 11 + 14 * Math.max(0, (years - 11) / (done - 11))
}

/** Every target weight for a state: macros + anatomy + idealize + shape sliders + expression. */
export function shapeTargetWeights(
  state: Human3DState,
  expression?: Map<string, number>
): Map<string, number> {
  const age = maturityAge(state.body.age, state.body.gender)
  const w = macroTargetWeights({
    ...state.body,
    age,
    height: plausibleHeight(state.body.height) + childHeightBoost(age, state.body.gender),
    muscle: styledMuscle(state.body)
  })
  addPass(w, ANATOMY_SHAPE, 1, state.body.gender, oldWeight(state.body.age))
  addPass(w, ANATOMY_ADULT_LENGTHS, 1 - childShare(age), state.body.gender)
  addPass(w, CHILD_LIDS, childShare(age), state.body.gender)
  const b = state.body
  // MakeHuman scales the head 1:1 with stature; real head size follows
  // stature only weakly (r ≈ 0.3) — so give back about two thirds of it
  const dh = plausibleHeight(b.height) - 0.5
  const hs = dh > 0 ? (-dh / (0.5 * HEIGHT_SPAN[1])) * 0.3 : (-dh / (0.5 * HEIGHT_SPAN[0])) * 0.22
  for (const id of HEAD_SCALE) addPass(w, { [id]: [hs, hs] }, 1, b.gender)
  const anc = Math.max(1e-4, b.african + b.asian + b.caucasian)
  for (const k of ANCESTRY_KEYS) addPass(w, ANCESTRY_SHAPE[k], Math.max(0, b[k]) / anc, b.gender)
  addBodyStyle(w, b, age)
  addPass(w, IDEAL_SHAPE, state.body.ideal ?? 0, state.body.gender)
  for (const [key, value] of Object.entries(state.shape)) {
    const at = key.indexOf('@')
    if (at > 0) {
      const slider = SLIDER_BY_ID.get(key.slice(0, at))
      const side = key.slice(at + 1) as 'l' | 'r'
      if (slider?.sides) addModifier(w, slider.sides[side], value)
      continue
    }
    const slider = SLIDER_BY_ID.get(key)
    if (!slider) continue
    if (slider.unipolar) {
      if (value > 0) for (const t of slider.max) w.set(t, (w.get(t) || 0) + value)
      continue
    }
    const v = Math.max(-1, Math.min(1, value))
    const list = v < 0 ? slider.min : slider.max
    for (const t of list) w.set(t, (w.get(t) || 0) + Math.abs(v))
  }
  if (expression) for (const [t, v] of expression) w.set(t, (w.get(t) || 0) + v)
  return w
}
