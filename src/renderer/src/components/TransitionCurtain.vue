<template>
  <div
    class="curtain"
    :class="['kind-' + kind, { 'ink-curtain': store.isInk }]"
    role="status"
    aria-live="polite"
  >
    <!-- 水墨 ink theme: ink washes over rice paper, mountains rise out of the
         mist, and a single character is brushed inside a turning ensō. -->
    <template v-if="store.isInk">
      <span
        v-for="w in WASHES"
        :key="w.k"
        class="ic-wash"
        :class="'ic-wash-' + w.k"
        :style="{ '--blot': blotUrl(w.seed) }"
        aria-hidden="true"
      ></span>
      <span class="ic-hills" aria-hidden="true"></span>
      <span class="ic-mist ic-mist-a" aria-hidden="true"></span>
      <span class="ic-mist ic-mist-b" aria-hidden="true"></span>
      <div class="ic-stage">
        <div class="ic-emblem" aria-hidden="true">
          <span class="ic-enso"></span>
          <span class="ic-char">{{ inkChar }}</span>
        </div>
        <div class="ic-caption">
          <div class="ic-label">{{ label }}<span class="ic-seal" aria-hidden="true"></span></div>
          <div v-if="sub" class="ic-sub">{{ sub }}</div>
          <span class="ic-stroke" aria-hidden="true"></span>
        </div>
        <p v-if="tip" :key="tipIndex" class="tip ic-tip" aria-live="off">
          <span class="tip-label">{{ t('loadingTips.label') }}</span
          >{{ tip }}
        </p>
      </div>
    </template>
    <template v-else>
      <!-- Drifting aurora backdrop (same visual family as AuthGate / UserPage) -->
      <div class="aurora">
        <span class="blob blob-a"></span>
        <span class="blob blob-b"></span>
        <span class="blob blob-c"></span>
      </div>

      <div class="stage">
        <!-- The loading animation (Style Studio → Loading): the weave by
             default, another motion, or one after another per loading screen. -->
        <div class="emblem">
          <LoaderMotion :motion="motion" :size="250" />
        </div>

        <div class="caption">
          <div class="label">{{ label }}</div>
          <div v-if="sub" class="sub">{{ sub }}</div>
        </div>

        <!-- a tip while you wait; aria-live off so readers aren't re-read
             every rotation -->
        <p v-if="tip" :key="tipIndex" class="tip" aria-live="off">
          <span class="tip-label">{{ t('loadingTips.label') }}</span
          >{{ tip }}
        </p>
      </div>
    </template>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useMainStore } from '../store/index.js'
import { useI18n } from '../i18n'
import { inkBlotMaskUrl } from '../lib/inkArt'
import LoaderMotion from './loader/LoaderMotion.vue'
import { nextTipIndex, pickLoaderMotion } from './loader/loaderMotions'

const store = useMainStore()
const { t } = useI18n()

const props = defineProps({
  kind: { type: String, default: 'login' }, // login | logout | profile | switch
  label: { type: String, default: '' },
  sub: { type: String, default: '' }
})

// Per-device memory (never critical — private windows just start over).
const TURN_KEY = 'familytree.loader.turn'
const TIP_KEY = 'familytree.loader.tip'
function readNum(key, fallback) {
  try {
    const v = parseInt(localStorage.getItem(key) ?? '', 10)
    return Number.isFinite(v) ? v : fallback
  } catch {
    return fallback
  }
}
function writeNum(key, v) {
  try {
    localStorage.setItem(key, String(v))
  } catch {
    /* storage blocked */
  }
}

// 'rotate' plays the next motion each time a loading screen appears.
const turn = readNum(TURN_KEY, 0)
const motion = pickLoaderMotion(store.loaderMotion, turn)
if (store.loaderMotion === 'rotate') writeNum(TURN_KEY, turn + 1)

// Tips: one per loading screen (never the same twice running), and a fresh
// one every few seconds if the wait is long. Not on the brief sign-out.
const tips = computed(() => {
  const list = t('loadingTips.list')
  return Array.isArray(list) ? list : []
})
const tipIndex = ref(nextTipIndex(tips.value.length, readNum(TIP_KEY, -1)))
writeNum(TIP_KEY, tipIndex.value)
const tip = computed(() =>
  store.loadingTips && props.kind !== 'logout' ? tips.value[tipIndex.value] || '' : ''
)
let tipTimer = 0
onMounted(() => {
  tipTimer = window.setInterval(() => {
    tipIndex.value = nextTipIndex(tips.value.length, tipIndex.value)
    writeNum(TIP_KEY, tipIndex.value)
  }, 6000)
})
onBeforeUnmount(() => clearInterval(tipTimer))

// Ink theme: the brushed character per kind — 家 home (signing in), 别
// farewell, 吾 oneself (profile), 迁 moving house (switching project).
const INK_CHARS = { login: '家', logout: '别', profile: '吾', switch: '迁' }
const inkChar = computed(() => INK_CHARS[props.kind] || '家')
// Three overlapping blots, each its own ragged shape (cached by inkArt).
const WASHES = [
  { k: 'a', seed: 17 },
  { k: 'b', seed: 29 },
  { k: 'c', seed: 41 }
]
function blotUrl(seed) {
  return `url("${inkBlotMaskUrl(seed)}")`
}
</script>

<style scoped>
.curtain {
  position: fixed;
  inset: 0;
  z-index: 3000;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  /* deep, slightly tinted backdrop that reads on both themes */
  background: radial-gradient(120% 120% at 50% 40%, var(--surface) 0%, var(--bg) 70%);
  /* per-kind accent drives every glow below */
  --cx: var(--accent);
}
.kind-switch,
.kind-logout {
  --cx: var(--brand-2);
}

/* ── Aurora backdrop ─────────────────────────────────────────────────────── */
/* No `filter: blur()` here: a 60px blur over the whole screen, re-run every
   frame as the blobs drift, cost the GPU most of the curtain's frame budget
   exactly while the app loads behind it. The blobs are soft radial gradients
   (with a longer falloff to match the old look), so the drift stays a pure
   compositor transform. */
.aurora {
  position: absolute;
  inset: 0;
  opacity: 0.55;
  pointer-events: none;
}
.blob {
  position: absolute;
  width: 46vmax;
  height: 46vmax;
  border-radius: 50%;
  mix-blend-mode: screen;
}
.blob-a {
  top: -14%;
  left: -10%;
  background: radial-gradient(
    circle,
    var(--cx),
    color-mix(in srgb, var(--cx) 35%, transparent) 34%,
    transparent 70%
  );
  animation: drift-a 24s ease-in-out infinite;
}
.blob-b {
  bottom: -18%;
  right: -12%;
  background: radial-gradient(
    circle,
    var(--accent),
    color-mix(in srgb, var(--accent) 35%, transparent) 34%,
    transparent 70%
  );
  animation: drift-b 30s ease-in-out infinite;
}
.blob-c {
  top: 30%;
  right: 20%;
  width: 32vmax;
  height: 32vmax;
  background: radial-gradient(
    circle,
    var(--brand-2),
    color-mix(in srgb, var(--brand-2) 35%, transparent) 33%,
    transparent 68%
  );
  opacity: 0.6;
  animation: drift-c 36s ease-in-out infinite;
}
@keyframes drift-a {
  0%,
  100% {
    transform: translate(0, 0) scale(1);
  }
  50% {
    transform: translate(8vw, 6vh) scale(1.15);
  }
}
@keyframes drift-b {
  0%,
  100% {
    transform: translate(0, 0) scale(1.1);
  }
  50% {
    transform: translate(-7vw, -5vh) scale(0.95);
  }
}
@keyframes drift-c {
  0%,
  100% {
    transform: translate(0, 0) scale(0.9);
  }
  50% {
    transform: translate(-5vw, 7vh) scale(1.2);
  }
}

/* ── Stage ───────────────────────────────────────────────────────────────── */
.stage {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 22px;
  animation: stage-in 0.5s cubic-bezier(0.22, 1, 0.36, 1) both;
}
@keyframes stage-in {
  from {
    opacity: 0;
    transform: translateY(14px) scale(0.96);
  }
}
.emblem {
  display: grid;
  place-items: center;
  filter: drop-shadow(0 10px 30px rgba(var(--accent-rgb), 0.18));
}

/* ── Caption ─────────────────────────────────────────────────────────────── */
.caption {
  text-align: center;
  max-width: 340px;
}
.label {
  font-size: 19px;
  font-weight: 700;
  letter-spacing: 0.2px;
  color: var(--t1);
  animation: rise 0.5s 0.1s cubic-bezier(0.22, 1, 0.36, 1) both;
}
.sub {
  margin-top: 6px;
  font-size: 13px;
  color: var(--t2);
  animation: rise 0.5s 0.2s cubic-bezier(0.22, 1, 0.36, 1) both;
}
@keyframes rise {
  from {
    opacity: 0;
    transform: translateY(8px);
  }
}

/* ── Tip ─────────────────────────────────────────────────────────────────── */
.tip {
  max-width: 380px;
  margin-top: 6px;
  padding: 10px 14px;
  border-radius: var(--r-md);
  background: var(--glass-soft);
  border: 1px solid var(--border);
  box-shadow: var(--shadow-sm);
  color: var(--t2);
  font-size: var(--fs-md);
  line-height: 1.5;
  text-align: center;
  animation: rise 0.5s 0.35s var(--ease-out) both;
}
.tip-label {
  display: block;
  margin-bottom: 2px;
  font-size: var(--fs-xs);
  font-weight: 800;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--accent-text);
}

/* Respect reduced-motion: the loader holds still on its own (LoaderMotion). */
@media (prefers-reduced-motion: reduce) {
  .aurora,
  .stage,
  .label,
  .sub,
  .tip {
    animation: none !important;
  }
}

/* ── 水墨 ink theme ───────────────────────────────────────────────────────
   Paper; three blots of ink bloom and settle (晕染), a far range of hills
   rises through drifting mist, and the kind's character is brushed in the
   middle of an ensō that keeps turning while work continues. */
.ink-curtain {
  background-color: var(--bg);
  background-image:
    radial-gradient(ellipse 80% 70% at 50% 45%, rgba(255, 252, 244, 0.65), transparent 70%),
    var(--ink-paper, none);
  background-size:
    100% 100%,
    512px 512px;
}
.ic-wash {
  position: absolute;
  left: 50%;
  top: 46%;
  width: 120vmax;
  height: 120vmax;
  margin: -60vmax 0 0 -60vmax;
  pointer-events: none;
  background: radial-gradient(
    closest-side,
    rgba(28, 26, 23, 0.15),
    rgba(28, 26, 23, 0.07) 45%,
    rgba(28, 26, 23, 0.03) 75%,
    transparent
  );
  -webkit-mask: var(--blot) center / contain no-repeat;
  mask: var(--blot) center / contain no-repeat;
  filter: blur(2px);
  animation: ic-bloom 2.6s cubic-bezier(0.16, 0.8, 0.3, 1) both;
}
.ic-wash-b {
  top: 30%;
  left: 30%;
  width: 70vmax;
  height: 70vmax;
  margin: -35vmax 0 0 -35vmax;
  transform: rotate(40deg);
  opacity: 0.8;
  animation-delay: 0.12s;
}
.ic-wash-c {
  top: 70%;
  left: 74%;
  width: 60vmax;
  height: 60vmax;
  margin: -30vmax 0 0 -30vmax;
  background: radial-gradient(
    closest-side,
    rgba(61, 90, 115, 0.18),
    rgba(61, 90, 115, 0.06) 55%,
    transparent
  );
  animation-delay: 0.24s;
}
@keyframes ic-bloom {
  from {
    transform: scale(0.08) rotate(-20deg);
    opacity: 0;
    filter: blur(14px);
  }
  35% {
    opacity: 1;
  }
}
.ic-hills {
  position: absolute;
  inset: auto 0 0 0;
  height: 34vh;
  background: var(--ink-landscape, none) center bottom / auto 100% repeat-x;
  opacity: 0.32;
  pointer-events: none;
  animation: ic-hills-rise 1.6s 0.1s var(--ease-out) both;
}
@keyframes ic-hills-rise {
  from {
    opacity: 0;
    transform: translateY(40px);
    filter: blur(8px);
  }
}
.ic-mist {
  position: absolute;
  left: -20%;
  right: -20%;
  height: 16vh;
  pointer-events: none;
  background: radial-gradient(ellipse 50% 50% at 50% 50%, rgba(245, 239, 224, 0.85), transparent);
  animation: ic-mist-drift 9s ease-in-out infinite alternate;
}
.ic-mist-a {
  bottom: 14vh;
}
.ic-mist-b {
  bottom: 4vh;
  animation-duration: 12s;
  animation-direction: alternate-reverse;
}
@keyframes ic-mist-drift {
  from {
    transform: translateX(-8%);
  }
  to {
    transform: translateX(8%);
  }
}

.ic-stage {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 26px;
}
.ic-emblem {
  position: relative;
  width: 168px;
  height: 168px;
  display: grid;
  place-items: center;
}
.ic-enso {
  position: absolute;
  inset: 0;
  background-color: var(--ink-black);
  opacity: 0.85;
  -webkit-mask: var(--ink-enso) center / contain no-repeat;
  mask: var(--ink-enso) center / contain no-repeat;
  animation:
    ink-enso-draw 1.2s var(--ease-out) both,
    ic-turn 9s 1.2s linear infinite;
}
@keyframes ic-turn {
  to {
    transform: rotate(360deg);
  }
}
.ic-char {
  font-family: var(--font-brush);
  font-size: 72px;
  line-height: 1;
  color: var(--ink-black);
  animation: ic-write 0.9s 0.45s var(--ease-out) both;
}
.kind-logout .ic-char {
  color: var(--ink-indigo);
}
@keyframes ic-write {
  from {
    clip-path: inset(0 0 100% 0);
    opacity: 0.3;
    transform: translateY(-3px);
  }
}
.ic-caption {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  animation: ic-caption-in 0.7s 0.5s var(--ease-out) both;
}
@keyframes ic-caption-in {
  from {
    opacity: 0;
    transform: translateY(8px);
    filter: blur(4px);
  }
}
.ic-label {
  position: relative;
  font-family: var(--font-brush);
  font-size: 32px;
  color: var(--t1);
  letter-spacing: 0.02em;
  display: flex;
  align-items: center;
  gap: 12px;
}
.ic-seal {
  width: 30px;
  height: 30px;
  background: var(--ink-seal, var(--accent)) center / contain no-repeat;
  mix-blend-mode: multiply;
  animation: ink-stamp 0.45s 1s var(--ease-spring) both;
}
.ic-sub {
  font-size: 15px;
  font-style: italic;
  color: var(--t2);
}
.ic-stroke {
  width: 220px;
  height: 9px;
  margin-top: 6px;
  background-color: var(--accent);
  opacity: 0.7;
  -webkit-mask: var(--ink-underline) center / 100% 100% no-repeat;
  mask: var(--ink-underline) center / 100% 100% no-repeat;
  animation: ic-stroke 1.8s 0.6s var(--ease-out) infinite;
}
@keyframes ic-stroke {
  0% {
    clip-path: inset(0 100% 0 0);
  }
  60% {
    clip-path: inset(0 0 0 0);
    opacity: 0.7;
  }
  100% {
    clip-path: inset(0 0 0 0);
    opacity: 0;
  }
}
.ic-tip {
  background: transparent;
  border: none;
  box-shadow: none;
  font-style: italic;
}
@media (prefers-reduced-motion: reduce) {
  .ic-wash,
  .ic-hills,
  .ic-mist,
  .ic-enso,
  .ic-char,
  .ic-caption,
  .ic-seal,
  .ic-stroke {
    animation: none;
  }
}
</style>
