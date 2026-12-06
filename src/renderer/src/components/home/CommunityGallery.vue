<template>
  <div class="gallery">
    <!-- Filter chips -->
    <div class="chips" role="group" :aria-label="t('a11y.home.galleryFilter')">
      <button
        v-for="f in FILTERS"
        :key="f.id"
        class="chip"
        :class="{ active: filter === f.id }"
        :aria-pressed="filter === f.id"
        type="button"
        @click="filter = f.id"
      >
        <UiIcon :name="f.icon" :size="14" />
        {{ t('home.gallery.filters.' + f.id) }}
      </button>
    </div>

    <!-- Cards -->
    <TransitionGroup name="cards" tag="div" class="grid">
      <article
        v-for="p in filtered"
        :key="p.id"
        class="card"
        @mousemove="tilt"
        @mouseleave="untilt"
        @focusout="untilt"
      >
        <div class="card-inner">
          <!-- The card's one real control, stretched over it (like sits above). -->
          <button
            type="button"
            class="card-open"
            :aria-label="projectText(p, 'title')"
            @click="open(p)"
          ></button>
          <div class="cover">
            <canvas :ref="(el) => setCover(el, p)" class="cover-canvas" aria-hidden="true"></canvas>
            <span v-if="p.badge" class="badge-pill" :class="'badge-' + p.badge.replace(' ', '')">
              <UiIcon :name="badgeIcon(p.badge)" :size="12" />
              {{ badgeLabel(p.badge) }}
            </span>
            <span class="cover-meta">{{
              t('home.gallery.coverMeta', { people: p.people, generations: p.generations })
            }}</span>
            <div class="cover-glare"></div>
            <div class="cover-holo"></div>
          </div>
          <div class="body">
            <h3 class="title">{{ projectText(p, 'title') }}</h3>
            <p class="blurb">{{ projectText(p, 'blurb') }}</p>
            <div class="meta">
              <span class="avatar" :style="avatarStyle(p)">{{ p.author[0].toUpperCase() }}</span>
              <span class="author">@{{ p.author }}</span>
              <span class="updated">· {{ agoLabel(p.updated) }}</span>
            </div>
            <div class="stats">
              <button
                class="stat like"
                :class="{ liked: liked.has(p.id) }"
                type="button"
                :title="liked.has(p.id) ? t('home.gallery.liked') : t('home.gallery.like')"
                :aria-label="liked.has(p.id) ? t('home.gallery.liked') : t('home.gallery.like')"
                :aria-pressed="liked.has(p.id)"
                @click.stop="toggleLike(p)"
              >
                <UiIcon :key="likeBurst[p.id] || 0" class="heart" name="heart" :size="14" />
                {{ fmt(p.likes + (liked.has(p.id) ? 1 : 0)) }}
              </button>
              <span class="stat" :title="t('home.gallery.comments')">
                <UiIcon name="message-circle" :size="14" />
                {{ fmt(p.comments) }}
              </span>
              <span class="stat" :title="t('home.gallery.favorites')">
                <UiIcon name="star" :size="14" />
                {{ fmt(p.stars) }}
              </span>
              <span class="stat followers" :title="t('home.gallery.followers')">
                <UiIcon name="users" :size="14" />
                {{ fmt(p.followers) }}
              </span>
            </div>
          </div>
        </div>
      </article>
    </TransitionGroup>

    <!-- Coming-soon modal -->
    <Transition name="peek">
      <div v-if="peek" class="peek-backdrop" @click.self="peek = null">
        <div
          ref="peekEl"
          class="peek-card"
          role="dialog"
          aria-modal="true"
          :aria-label="projectText(peek, 'title')"
        >
          <button
            class="peek-close"
            type="button"
            :title="t('home.gallery.close')"
            :aria-label="t('home.gallery.close')"
            @click="peek = null"
          >
            <UiIcon name="x" :size="16" />
          </button>
          <div class="peek-cover">
            <canvas :ref="(el) => paintPeek(el)" class="cover-canvas" aria-hidden="true"></canvas>
            <div class="peek-cover-shade"></div>
            <div class="peek-headline">
              <h3>{{ projectText(peek, 'title') }}</h3>
              <span
                >@{{ peek.author }} ·
                {{ t('home.gallery.peoplePill', { people: peek.people }) }}</span
              >
            </div>
          </div>
          <div class="peek-body">
            <UiIcon class="peek-lock" name="telescope" :size="30" :stroke="1.75" />
            <h4>{{ t('home.gallery.peekTitle') }}</h4>
            <p>{{ t('home.gallery.peekBody') }}</p>
            <div class="peek-soon">
              <span><UiIcon name="user-plus" :size="14" />{{ t('home.gallery.follow') }}</span>
              <span
                ><UiIcon name="message-circle" :size="14" />{{ t('home.gallery.comment') }}</span
              >
              <span><UiIcon name="heart" :size="14" />{{ t('home.gallery.like') }}</span>
              <span><UiIcon name="star" :size="14" />{{ t('home.gallery.favorite') }}</span>
            </div>
            <button class="peek-cta" type="button" @click="startFromPeek">
              {{ t('home.gallery.cta') }}
              <UiIcon name="arrow-right" :size="16" />
            </button>
          </div>
        </div>
      </div>
    </Transition>
  </div>
</template>

<script setup>
import { ref, computed, reactive, onMounted, onUnmounted, nextTick } from 'vue'
import { MOCK_PROJECTS, drawProjectCover } from './mockProjects'
import UiIcon from '../ui/UiIcon.js'
import { useI18n } from '../../i18n'
import { useModalA11y } from '../../lib/a11y'

const emit = defineEmits(['start'])
const { t } = useI18n()

const FILTERS = [
  { id: 'all', icon: 'sparkles' },
  { id: 'trending', icon: 'flame' },
  { id: 'fictional', icon: 'wand-sparkles' },
  { id: 'historical', icon: 'landmark' },
  { id: 'personal', icon: 'house' }
]

const filter = ref('all')
const liked = reactive(new Set())
const likeBurst = reactive({})
const peek = ref(null)
const peekEl = ref(null)
useModalA11y(peekEl, { onClose: () => (peek.value = null) })

const filtered = computed(() => {
  if (filter.value === 'all') return MOCK_PROJECTS
  if (filter.value === 'trending') return MOCK_PROJECTS.filter((p) => p.badge === 'Trending')
  return MOCK_PROJECTS.filter((p) => p.category === filter.value)
})

// ── Generated covers ─────────────────────────────────────────────────────────
// Each card's canvas gets painted once it lands in the DOM; repaint on resize
// so the buffer matches the card's real size (they're cheap one-shot draws).
const covers = new Map()

function setCover(el, project) {
  if (!el) {
    covers.delete(project.id)
    return
  }
  if (covers.get(project.id) !== el) {
    covers.set(project.id, el)
    nextTick(() => drawProjectCover(el, project))
  }
}

function paintPeek(el) {
  if (el && peek.value) nextTick(() => drawProjectCover(el, peek.value))
}

let resizeRaf = 0
function onResize() {
  cancelAnimationFrame(resizeRaf)
  resizeRaf = requestAnimationFrame(() => {
    for (const [id, el] of covers) {
      const project = MOCK_PROJECTS.find((p) => p.id === id)
      if (project) drawProjectCover(el, project)
    }
  })
}

onMounted(() => window.addEventListener('resize', onResize))
onUnmounted(() => window.removeEventListener('resize', onResize))

// ── 3D tilt (pointer-tracked, GPU-only transforms) ───────────────────────────
const allowTilt = !window.matchMedia('(prefers-reduced-motion: reduce)').matches

function tilt(e) {
  if (!allowTilt) return
  const card = e.currentTarget
  const rect = card.getBoundingClientRect()
  const nx = (e.clientX - rect.left) / rect.width - 0.5
  const ny = (e.clientY - rect.top) / rect.height - 0.5
  card.style.setProperty('--rx', (-ny * 7).toFixed(2) + 'deg')
  card.style.setProperty('--ry', (nx * 9).toFixed(2) + 'deg')
  card.style.setProperty('--gx', ((nx + 0.5) * 100).toFixed(1) + '%')
  card.style.setProperty('--gy', ((ny + 0.5) * 100).toFixed(1) + '%')
}

function untilt(e) {
  const card = e.currentTarget
  card.style.setProperty('--rx', '0deg')
  card.style.setProperty('--ry', '0deg')
}

// ── Interactions ─────────────────────────────────────────────────────────────
function toggleLike(p) {
  if (liked.has(p.id)) liked.delete(p.id)
  else {
    liked.add(p.id)
    likeBurst[p.id] = (likeBurst[p.id] || 0) + 1 // re-key to replay the pop
  }
}

function open(p) {
  peek.value = p
}

function startFromPeek() {
  peek.value = null
  emit('start')
}

function fmt(n) {
  return n >= 1000 ? (n / 1000).toFixed(1).replace(/\.0$/, '') + 'k' : String(n)
}

function badgeIcon(badge) {
  return badge === 'Trending' ? 'flame' : badge === 'Staff pick' ? 'award' : 'sprout'
}

// The mock data keeps its English source strings (they key the filters and
// badge classes); what's shown is looked up per locale, falling back to them.
const BADGE_KEYS = { Trending: 'trending', 'Staff pick': 'staffPick', New: 'new' }

function badgeLabel(badge) {
  const key = BADGE_KEYS[badge]
  return key ? t('home.gallery.badges.' + key) : badge
}

function projectText(p, field) {
  const key = `home.projects.${p.id}.${field}`
  const text = t(key)
  return text === key ? p[field] : text
}

// '2h ago' / '38m ago' / '1d ago' → the locale's relative-time phrasing.
function agoLabel(updated) {
  const m = /^(\d+)([mhd]) ago$/.exec(updated)
  return m ? t('home.gallery.ago.' + m[2], { n: m[1] }) : updated
}

function avatarStyle(p) {
  return { background: `hsl(${p.hue} 55% 42%)` }
}
</script>

<style scoped>
.gallery {
  display: flex;
  flex-direction: column;
  gap: 22px;
}

/* ── Chips ────────────────────────────────────────────────────────────────── */
.chips {
  display: flex;
  justify-content: center;
  gap: 8px;
  flex-wrap: wrap;
}

.chip {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: var(--ctl-md);
  padding: 0 15px;
  border: 1px solid var(--border);
  border-radius: 999px;
  background: var(--elevated);
  color: var(--t2);
  font-family: var(--font);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  transition:
    color 0.2s ease,
    border-color 0.2s ease,
    background 0.2s ease,
    transform 0.15s ease;
}

.chip:hover {
  color: var(--t1);
  transform: translateY(-1px);
}

.chip.active {
  color: var(--accent-text);
  border-color: color-mix(in srgb, var(--accent) 50%, transparent);
  background: var(--adim);
}

/* ── Grid + FLIP shuffle ──────────────────────────────────────────────────── */
.grid {
  position: relative;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(272px, 1fr));
  gap: 20px;
}

.cards-move {
  transition: transform 0.55s cubic-bezier(0.22, 1, 0.36, 1);
}

.cards-enter-active {
  transition:
    opacity 0.4s ease,
    transform 0.45s cubic-bezier(0.22, 1, 0.36, 1);
}

.cards-leave-active {
  position: absolute;
  transition:
    opacity 0.25s ease,
    transform 0.25s ease;
}

.cards-enter-from,
.cards-leave-to {
  opacity: 0;
  transform: scale(0.92);
}

/* ── Card ─────────────────────────────────────────────────────────────────── */
.card {
  --rx: 0deg;
  --ry: 0deg;
  --gx: 50%;
  --gy: 50%;
  perspective: 800px;
  cursor: pointer;
}

.card-open {
  position: absolute;
  inset: 0;
  z-index: 3;
  padding: 0;
  border: none;
  border-radius: inherit;
  background: transparent;
  cursor: pointer;
}
.card-open:focus-visible {
  outline: 2px solid var(--focus-color);
  outline-offset: -3px;
}
.card-inner {
  position: relative;
  height: 100%;
  display: flex;
  flex-direction: column;
  border: 1px solid var(--border);
  border-radius: 18px;
  background: var(--surface);
  overflow: hidden;
  transform: rotateX(var(--rx)) rotateY(var(--ry));
  transition:
    transform 0.18s ease-out,
    border-color 0.25s ease,
    box-shadow 0.3s ease;
  will-change: transform;
}

.card:hover .card-inner {
  border-color: color-mix(in srgb, var(--accent) 40%, transparent);
  box-shadow:
    0 18px 44px rgba(0, 0, 0, 0.35),
    0 0 24px color-mix(in srgb, var(--accent) 14%, transparent);
}

/* ── Cover art ────────────────────────────────────────────────────────────── */
.cover {
  position: relative;
  aspect-ratio: 16 / 8.4;
  overflow: hidden;
}

.cover-canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  transform: scale(1.02);
  transition: transform 0.6s cubic-bezier(0.22, 1, 0.36, 1);
}

.card:hover .cover-canvas {
  transform: scale(1.09);
}

/* cursor-tracked glare sweep */
.cover-glare {
  position: absolute;
  inset: 0;
  background: radial-gradient(
    340px circle at var(--gx) var(--gy),
    rgba(255, 255, 255, 0.14),
    transparent 55%
  );
  opacity: 0;
  transition: opacity 0.3s ease;
  pointer-events: none;
}

.card:hover .cover-glare {
  opacity: 1;
}

/* holographic foil: a rainbow conic sheen anchored to the cursor, blended
   like light bouncing off a trading card */
.cover-holo {
  position: absolute;
  inset: 0;
  pointer-events: none;
  background: conic-gradient(
    from 0deg at var(--gx) var(--gy),
    rgba(255, 60, 140, 0.3),
    rgba(255, 210, 60, 0.24),
    rgba(60, 255, 180, 0.26),
    rgba(60, 170, 255, 0.3),
    rgba(180, 60, 255, 0.26),
    rgba(255, 60, 140, 0.3)
  );
  mix-blend-mode: color-dodge;
  filter: blur(16px) saturate(1.5);
  opacity: 0;
  transition: opacity 0.35s ease;
}

.card:hover .cover-holo {
  opacity: 0.45;
}

.badge-pill {
  position: absolute;
  top: 10px;
  left: 10px;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 11px;
  border-radius: 999px;
  font-size: 11.5px;
  font-weight: 800;
  letter-spacing: 0.3px;
  color: #fff;
  background: rgba(10, 12, 20, 0.55);
  border: 1px solid rgba(255, 255, 255, 0.18);
  backdrop-filter: blur(8px);
}

.badge-Trending {
  background: linear-gradient(120deg, rgba(245, 100, 60, 0.75), rgba(240, 60, 110, 0.75));
}

.badge-Staffpick {
  background: linear-gradient(
    120deg,
    rgba(var(--accent-rgb), 0.75),
    color-mix(in srgb, var(--accent-2) 75%, transparent)
  );
}

.badge-New {
  background: linear-gradient(120deg, rgba(60, 170, 110, 0.78), rgba(60, 190, 170, 0.78));
}

.cover-meta {
  position: absolute;
  bottom: 9px;
  right: 11px;
  font-size: 11.5px;
  font-weight: 600;
  color: rgba(255, 255, 255, 0.85);
  text-shadow: 0 1px 6px rgba(0, 0, 0, 0.6);
}

/* ── Body ─────────────────────────────────────────────────────────────────── */
.body {
  display: flex;
  flex-direction: column;
  gap: 7px;
  padding: 14px 16px 13px;
  flex: 1;
}

.title {
  margin: 0;
  font-size: 15.5px;
  font-weight: 700;
  color: var(--t1);
  letter-spacing: 0.1px;
}

.blurb {
  margin: 0;
  font-size: 12.5px;
  line-height: 1.5;
  color: var(--t2);
  flex: 1;
}

.meta {
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 12.5px;
  color: var(--t2);
}

.avatar {
  width: 20px;
  height: 20px;
  border-radius: 50%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 11px;
  font-weight: 800;
  color: #fff;
  flex-shrink: 0;
}

.author {
  font-weight: 600;
  color: var(--t1);
}

.updated {
  color: var(--t3);
}

/* ── Stats row ────────────────────────────────────────────────────────────── */
.stats {
  display: flex;
  align-items: center;
  gap: 13px;
  padding-top: 9px;
  border-top: 1px solid var(--border);
  font-size: 12.5px;
  font-weight: 600;
  color: var(--t2);
}

.stat {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.stat.like {
  position: relative;
  z-index: 4;
  border: none;
  background: none;
  padding: 2px 4px;
  margin: -2px -4px;
  border-radius: 7px;
  font: inherit;
  color: inherit;
  cursor: pointer;
  transition: color 0.2s ease;
}

.stat.like:hover {
  color: var(--pink);
}

.stat.like.liked {
  color: var(--pink);
}

.stat.like.liked .heart {
  fill: currentColor;
}

.heart {
  display: inline-block;
  animation: heart-pop 0.45s cubic-bezier(0.34, 1.8, 0.64, 1);
}

@keyframes heart-pop {
  0% {
    transform: scale(0.4);
  }
  60% {
    transform: scale(1.45);
  }
  100% {
    transform: scale(1);
  }
}

.followers {
  margin-left: auto;
}

/* ── Peek (coming soon) modal ─────────────────────────────────────────────── */
.peek-backdrop {
  position: fixed;
  inset: 0;
  z-index: 60;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  background: rgba(8, 10, 18, 0.6);
  backdrop-filter: blur(10px);
}

.peek-card {
  position: relative;
  width: min(460px, 100%);
  border-radius: 22px;
  border: 1px solid var(--border);
  background: var(--surface);
  overflow: hidden;
  box-shadow: var(--shadow);
}

.peek-close {
  position: absolute;
  top: 10px;
  right: 10px;
  z-index: 2;
  width: var(--ctl-md);
  height: var(--ctl-md);
  padding: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: none;
  border-radius: 50%;
  background: rgba(10, 12, 20, 0.55);
  color: #fff;
  cursor: pointer;
  transition: background 0.15s ease;
}

.peek-close:hover {
  background: rgba(10, 12, 20, 0.8);
}

.peek-cover {
  position: relative;
  height: 170px;
}

.peek-cover-shade {
  position: absolute;
  inset: 0;
  background: linear-gradient(180deg, transparent 30%, rgba(6, 8, 14, 0.72));
}

.peek-headline {
  position: absolute;
  left: 18px;
  bottom: 12px;
  color: #fff;
}

.peek-headline h3 {
  margin: 0;
  font-size: 19px;
  font-weight: 800;
}

.peek-headline span {
  font-size: 12.5px;
  color: rgba(255, 255, 255, 0.85);
}

.peek-body {
  padding: 22px 24px 24px;
  text-align: center;
}

.peek-lock {
  display: block;
  margin: 0 auto;
  color: var(--accent-text);
  animation: peek-bob 2.8s ease-in-out infinite;
}

@keyframes peek-bob {
  50% {
    transform: translateY(-6px) rotate(6deg);
  }
}

.peek-body h4 {
  margin: 8px 0 6px;
  font-size: 16px;
  color: var(--t1);
}

.peek-body p {
  margin: 0 auto;
  max-width: 340px;
  font-size: 13px;
  line-height: 1.6;
  color: var(--t2);
}

.peek-soon {
  display: flex;
  justify-content: center;
  gap: 8px;
  flex-wrap: wrap;
  margin: 16px 0 18px;
}

.peek-soon span {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: var(--ctl-sm);
  padding: 0 12px;
  border-radius: 999px;
  border: 1px dashed color-mix(in srgb, var(--accent) 45%, transparent);
  background: var(--adim);
  color: var(--t1);
  font-size: 12.5px;
  font-weight: 600;
}

.peek-cta {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  height: var(--ctl-lg);
  border: none;
  border-radius: 11px;
  padding: 0 22px;
  background: linear-gradient(135deg, var(--accent-strong), var(--accent-strong-2));
  color: var(--on-accent);
  font-family: var(--font);
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
  transition:
    transform 0.18s ease,
    box-shadow 0.25s ease;
}

.peek-cta:hover {
  transform: translateY(-1px);
  box-shadow: 0 8px 24px color-mix(in srgb, var(--accent) 40%, transparent);
}

.peek-enter-active,
.peek-leave-active {
  transition: opacity 0.25s ease;
}

.peek-enter-active .peek-card {
  transition: transform 0.35s cubic-bezier(0.34, 1.3, 0.64, 1);
}

.peek-leave-active .peek-card {
  transition: transform 0.2s ease;
}

.peek-enter-from,
.peek-leave-to {
  opacity: 0;
}

.peek-enter-from .peek-card,
.peek-leave-to .peek-card {
  transform: translateY(22px) scale(0.95);
}

/* ── 水墨 ink theme: the generated night-sky covers are printed in negative —
   the dark sky turns to paper and every star to a dot of ink ──────────── */
:root[data-theme='ink'] .chip {
  border-radius: 3px 5px 4px 6px / 5px 3px 6px 4px;
  font-family: var(--font-ink-label);
}
:root[data-theme='ink'] .card-inner {
  border-radius: 2px;
  border-color: var(--ink-mount-line);
  background: var(--ink-sheet), var(--surface);
  background-size: 512px 512px;
  box-shadow:
    0 0 0 3px var(--ink-silk),
    0 0 0 4px rgba(58, 42, 22, 0.2),
    0 10px 22px rgba(60, 40, 15, 0.12);
}
:root[data-theme='ink'] .cover {
  border-radius: 1px;
  background: #efe7d4;
}
:root[data-theme='ink'] .cover-canvas {
  filter: invert(1) grayscale(1) sepia(0.45) contrast(0.92) brightness(1.04);
  mix-blend-mode: multiply;
}
:root[data-theme='ink'] .cover-glare,
:root[data-theme='ink'] .cover-holo {
  display: none;
}
:root[data-theme='ink'] .cover-meta {
  color: var(--t1);
  text-shadow: none;
  font-family: var(--font-ink-label);
}
:root[data-theme='ink'] .badge-pill {
  border-radius: 2px 3px 2px 4px;
  color: #fbf4e6;
  background:
    var(--ink-paper-light, none) center / 200px 200px,
    var(--accent);
  background-blend-mode: multiply, normal;
  font-family: var(--font-ink-label);
}
:root[data-theme='ink'] .title {
  font-family: var(--font-brush);
  font-size: 19px;
  font-weight: 400;
}
:root[data-theme='ink'] .avatar {
  border-radius: 3px 4px 2px 5px / 4px 2px 5px 3px;
}
:root[data-theme='ink'] .peek-card {
  border-radius: 2px;
  background: var(--ink-sheet), var(--surface);
  background-size: 512px 512px;
  box-shadow:
    var(--ink-mount-rings),
    0 30px 70px rgba(45, 28, 10, 0.32);
}
:root[data-theme='ink'] .peek-cover {
  filter: invert(1) grayscale(1) sepia(0.45) contrast(0.92);
}

:root[data-theme='ink'] .peek-backdrop {
  background: radial-gradient(ellipse at 50% 40%, rgba(40, 30, 18, 0.22), rgba(28, 20, 10, 0.42));
  backdrop-filter: blur(3px) sepia(0.25);
}
:root[data-theme='ink'] .peek-close {
  border-radius: 3px;
  background: rgba(245, 239, 224, 0.88);
  color: var(--t1);
  box-shadow: inset 0 0 0 1px var(--ink-mount-line);
}
:root[data-theme='ink'] .peek-close:hover {
  background: rgba(245, 239, 224, 1);
}
:root[data-theme='ink'] .peek-cover-shade {
  background: linear-gradient(180deg, transparent 35%, rgba(245, 239, 224, 0.85));
}
:root[data-theme='ink'] .peek-headline {
  color: var(--t1);
}
:root[data-theme='ink'] .peek-headline span {
  color: var(--t2);
}
:root[data-theme='ink'] .peek-headline h3 {
  font-family: var(--font-brush);
  font-weight: 400;
  font-size: 24px;
}
</style>
