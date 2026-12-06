<template>
  <article
    class="bc"
    :class="['mode-' + project.access, { compact }]"
    :style="{ '--h': project.hue }"
  >
    <!-- The card's one real control: a button stretched over the whole card, so
         the like / save / author buttons are not nested inside another button. -->
    <button
      type="button"
      class="bc-open"
      :aria-label="project.title"
      @click="emit('open', project.id)"
    ></button>
    <div class="bc-cover">
      <div class="bc-tree">
        <MiniTree :layout="tree" :highlight="hits" />
      </div>
      <span class="bc-no" aria-hidden="true">{{ t('browse.card.no', { n: catalogNo }) }}</span>
      <span v-if="project.badge" class="bc-badge" :class="project.badge">
        {{ t('browse.badges.' + project.badge) }}
      </span>
      <span class="bc-mode" :title="t('browse.modes.' + project.access + '.desc')">
        <UiIcon :name="ACCESS_ICONS[project.access]" :size="12" />
        {{ t('browse.modes.' + project.access + '.name') }}
      </span>
      <UiIcon class="bc-crest" :name="project.crest" :size="16" />
    </div>

    <div class="bc-body">
      <h3 class="bc-title">{{ project.title }}</h3>
      <button v-if="author" type="button" class="bc-author" @click.stop="emit('author', author.id)">
        <span class="bc-avatar" :style="{ '--ah': author.hue }">
          <UiIcon :name="author.avatar" :size="11" />
        </span>
        <span class="bc-author-name">{{ author.displayName }}</span>
        <UiIcon
          v-if="author.badges.includes('staff')"
          class="bc-verified"
          name="badge-check"
          :size="13"
          :label="t('browse.profile.badges.staff')"
        />
      </button>
      <p v-if="!compact" class="bc-blurb">{{ project.blurb }}</p>
      <p v-if="hits.length" class="bc-hits">
        <span class="bc-hits-label">{{ t('browse.card.found') }}</span>
        {{ hits.join(' · ') }}
      </p>
      <p v-if="reason" class="bc-reason">{{ reason }}</p>
      <footer class="bc-stats">
        <span :title="t('browse.stats.people')">
          <b>{{ project.people.length }}</b>
          <UiIcon name="users" :size="12" />
        </span>
        <span :title="t('browse.stats.gens')">
          <b>{{ tree.generations }}</b>
          <UiIcon name="git-branch" :size="12" />
        </span>
        <span v-if="project.forks" class="bc-fork" :title="t('browse.stats.forks')">
          <b>{{ compactNum(project.forks) }}</b>
          <UiIcon name="git-fork" :size="12" />
        </span>
        <span class="bc-lang">{{ LANG_SHORT[project.lang] }}</span>
        <span class="bc-actions">
          <button
            type="button"
            class="bc-act like"
            :class="{ on: liked }"
            :title="liked ? t('browse.card.unlike') : t('browse.card.like')"
            :aria-label="liked ? t('browse.card.unlike') : t('browse.card.like')"
            :aria-pressed="liked"
            @click.stop="emit('like', project.id)"
          >
            <UiIcon name="heart" :size="13" />
            {{ compactNum(likes) }}
          </button>
          <button
            type="button"
            class="bc-act save"
            :class="{ on: saved }"
            :title="saved ? t('browse.card.unsave') : t('browse.card.save')"
            :aria-label="saved ? t('browse.card.unsave') : t('browse.card.save')"
            :aria-pressed="saved"
            @click.stop="emit('save', project.id)"
          >
            <UiIcon name="bookmark" :size="13" />
          </button>
        </span>
      </footer>
    </div>
  </article>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from '../../i18n'
import MiniTree from './MiniTree.vue'
import UiIcon from '../ui/UiIcon.js'
import { ACCESS_ICONS, treeOf } from './browseModel'

const props = defineProps({
  project: { type: Object, required: true },
  author: { type: Object, default: null },
  liked: { type: Boolean, default: false },
  saved: { type: Boolean, default: false },
  /** Names of people that matched the search. */
  hits: { type: Array, default: () => [] },
  /** Why it was recommended (already translated). */
  reason: { type: String, default: '' },
  compact: { type: Boolean, default: false }
})
const emit = defineEmits(['open', 'like', 'save', 'author'])
const { t, locale } = useI18n()

const LANG_SHORT = { en: 'EN', 'zh-Hans': '简', 'zh-Hant': '繁', ja: '日' }

const tree = computed(() => treeOf(props.project))
const likes = computed(() => props.project.likes + (props.liked ? 1 : 0))
// A stable catalogue number, so a tree keeps its number whatever the sort.
const catalogNo = computed(() => String(CATALOG.get(props.project.id) || 0).padStart(2, '0'))

function compactNum(n) {
  return compactFmt(locale.value).format(n)
}
</script>

<script>
import { PROJECTS as ALL } from './browseData'
// Shared by every card: one catalogue index and one number formatter per locale.
const CATALOG = new Map(ALL.map((p, i) => [p.id, i + 1]))
const FMT = new Map()
function compactFmt(loc) {
  let f = FMT.get(loc)
  if (!f) {
    f = new Intl.NumberFormat(loc, { notation: 'compact', maximumFractionDigits: 1 })
    FMT.set(loc, f)
  }
  return f
}
</script>

<style scoped>
/* A specimen card. Hover lifts it with transform only; the bigger shadow is a
   pre-painted pseudo-element that just fades in, so nothing re-rasterises. */
.bc {
  position: relative;
  display: flex;
  flex-direction: column;
  border-radius: var(--r-md);
  background: var(--surface);
  border: 1px solid var(--border);
  box-shadow: var(--shadow-sm);
  cursor: pointer;
  isolation: isolate;
  transition: transform var(--dur-slow) var(--ease-out);
}
.bc::after {
  content: '';
  position: absolute;
  inset: 0;
  z-index: -1;
  border-radius: inherit;
  box-shadow: var(--shadow-lg);
  opacity: 0;
  transition: opacity var(--dur-slow) var(--ease-out);
  pointer-events: none;
}
.bc:hover,
.bc:has(.bc-open:focus-visible) {
  transform: translateY(-3px);
}
.bc:hover::after,
.bc:has(.bc-open:focus-visible)::after {
  opacity: 1;
}
.bc:has(.bc-open:focus-visible) {
  box-shadow: var(--focus-ring);
}
.bc-open {
  position: absolute;
  inset: 0;
  z-index: 1;
  padding: 0;
  border: none;
  border-radius: inherit;
  background: transparent;
  cursor: pointer;
}
.bc-open:focus-visible {
  outline: 2px solid var(--focus-color);
  outline-offset: -3px;
}

/* ── Cover: the tree plotted on a tinted plate ───────────────────────────── */
.bc-cover {
  --plate-hi: hsl(var(--h) 34% 21%);
  --plate-lo: hsl(var(--h) 30% 11%);
  --grid: rgba(255, 255, 255, 0.06);
  --mt-plate: hsl(var(--h) 30% 13%);
  --mt-line: hsl(var(--h) 55% 86% / 0.38);
  --mt-strong: hsl(var(--h) 70% 88% / 0.72);
  position: relative;
  height: 148px;
  overflow: hidden;
  border-radius: calc(var(--r-md) - 1px) calc(var(--r-md) - 1px) 0 0;
  background:
    radial-gradient(circle, var(--grid) 1px, transparent 1.4px) 0 0 / 14px 14px,
    radial-gradient(130% 100% at 25% 0%, var(--plate-hi), var(--plate-lo) 75%);
}
.bc.compact .bc-cover {
  height: 116px;
}
.bc-tree {
  position: absolute;
  inset: 30px 16px 26px;
  transition: transform 0.5s var(--ease-out);
}
.bc:hover .bc-tree {
  transform: scale(1.05);
}
.bc-no {
  position: absolute;
  top: 9px;
  left: 11px;
  font-family: var(--font-ink-serif);
  font-style: italic;
  font-size: 13px;
  letter-spacing: 0.02em;
  color: hsl(var(--h) 40% 85% / 0.75);
}
.bc-badge {
  position: absolute;
  top: 9px;
  right: 9px;
  padding: 2px 7px;
  border-radius: 3px;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.02em;
  color: #241c08;
  background: #f0cf6a;
}
.bc-badge.trending {
  background: #f3a46e;
}
.bc-badge.new {
  background: #93dcb4;
}
.bc-mode {
  position: absolute;
  left: 9px;
  bottom: 8px;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 7px 2px 5px;
  border-radius: 3px;
  font-size: 11px;
  font-weight: 600;
  color: #fff;
  background: rgba(0, 0, 0, 0.38);
}
.bc-crest {
  position: absolute;
  right: 10px;
  bottom: 9px;
  color: hsl(var(--h) 40% 85% / 0.7);
}

/* Light themes: dark ink on a pale tinted plate. */
:root[data-theme='light'] .bc-cover,
:root[data-theme='medieval'] .bc-cover {
  --plate-hi: hsl(var(--h) 50% 97%);
  --plate-lo: hsl(var(--h) 36% 89%);
  --grid: hsl(var(--h) 30% 30% / 0.1);
  --mt-plate: hsl(var(--h) 45% 96%);
  --mt-line: hsl(var(--h) 30% 28% / 0.42);
  --mt-strong: hsl(var(--h) 40% 26% / 0.78);
  --mt-node: hsl(var(--h) 20% 28%);
  --mt-m: #3d68b8;
  --mt-f: #b8456f;
  --mt-hit: #c98200;
  --mt-rule: hsl(var(--h) 30% 30% / 0.16);
  border-bottom: 1px solid var(--border);
}
:root[data-theme='light'] .bc-no,
:root[data-theme='light'] .bc-crest,
:root[data-theme='medieval'] .bc-no,
:root[data-theme='medieval'] .bc-crest {
  color: hsl(var(--h) 30% 30% / 0.75);
}
:root[data-theme='light'] .bc-mode,
:root[data-theme='medieval'] .bc-mode {
  color: hsl(var(--h) 30% 22%);
  background: rgba(255, 255, 255, 0.72);
  box-shadow: inset 0 0 0 1px hsl(var(--h) 30% 30% / 0.18);
}

/* ── Body ─────────────────────────────────────────────────────────────────── */
.bc-body {
  display: flex;
  flex-direction: column;
  gap: 5px;
  padding: 11px 13px 10px;
  flex: 1;
}
.bc-title {
  margin: 0;
  font-family: var(--font-ink-serif);
  font-size: 18px;
  font-weight: 600;
  letter-spacing: -0.005em;
  color: var(--t1);
  line-height: 1.2;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.bc.compact .bc-title {
  font-size: 16px;
}
.bc-author {
  position: relative;
  z-index: 2;
  align-self: flex-start;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  max-width: 100%;
  padding: 0;
  border: none;
  background: transparent;
  color: var(--t2);
  font-size: 12px;
  cursor: pointer;
}
.bc-author:hover .bc-author-name {
  color: var(--t1);
  text-decoration: underline;
  text-underline-offset: 2px;
}
.bc-avatar {
  width: 18px;
  height: 18px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  color: var(--t1);
  background: hsl(var(--ah) 45% 50% / 0.2);
  flex-shrink: 0;
}
.bc-author-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.bc-verified {
  flex-shrink: 0;
  color: var(--accent-text);
}
.bc-blurb {
  margin: 0;
  font-size: 12.5px;
  color: var(--t2);
  line-height: 1.5;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.bc-hits {
  margin: 0;
  padding: 3px 7px;
  border-left: 2px solid var(--accent);
  background: rgba(var(--accent-rgb), 0.08);
  font-size: 12px;
  color: var(--t1);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.bc-hits-label {
  color: var(--t3);
  margin-right: 2px;
}
.bc-reason {
  margin: 0;
  font-family: var(--font-ink-serif);
  font-size: 13.5px;
  color: var(--t3);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.bc-stats {
  margin-top: auto;
  display: flex;
  align-items: center;
  gap: 11px;
  padding-top: 8px;
  border-top: 1px dashed var(--border);
  font-size: 12px;
  color: var(--t3);
  font-variant-numeric: tabular-nums;
}
.bc-stats > span {
  display: inline-flex;
  align-items: center;
  gap: 3px;
}
.bc-stats b {
  color: var(--t1);
  font-weight: 600;
}
.bc-lang {
  font-size: 11px;
  font-weight: 700;
}
/* narrow shelf cards: keep the footer to what fits */
.bc.compact .bc-stats {
  gap: 8px;
}
.bc.compact .bc-lang,
.bc.compact .bc-fork {
  display: none;
}
.bc-actions {
  position: relative;
  z-index: 2;
  margin-left: auto;
  gap: 2px !important;
}
.bc-act {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: var(--ctl-xs);
  padding: 0 6px;
  border: 1px solid transparent;
  border-radius: var(--r-xs);
  background: transparent;
  color: var(--t2);
  font-size: 12px;
  cursor: pointer;
  transition:
    background var(--dur) ease,
    color var(--dur) ease;
}
.bc-act:hover {
  background: var(--elevated);
  color: var(--t1);
}
.bc-act .ui-icon {
  transition: transform var(--dur-slow) var(--ease-spring);
}
.bc-act:active .ui-icon {
  transform: scale(0.8);
}
.bc-act.on .ui-icon {
  fill: currentColor;
}
.bc-act.like.on {
  color: var(--danger-text);
}
.bc-act.save.on {
  color: var(--accent-text);
}

@media (prefers-reduced-motion: reduce) {
  .bc,
  .bc-tree {
    transition: none;
  }
  .bc:hover,
  .bc:hover .bc-tree {
    transform: none;
  }
}

/* ── 水墨 ink theme: each card's cover is a small ink painting — a pale wash
   of the project's hue on paper, distant hills, and the tree in ink ────── */
:root[data-theme='ink'] .bc {
  border-radius: 2px;
  border-color: var(--ink-mount-line);
  background: var(--ink-sheet), var(--surface);
  background-size: 512px 512px;
  box-shadow:
    0 0 0 3px var(--ink-silk),
    0 0 0 4px rgba(58, 42, 22, 0.2);
}
:root[data-theme='ink'] .bc::after {
  border-radius: 2px;
}
:root[data-theme='ink'] .bc-cover {
  border-radius: 0;
  background:
    radial-gradient(90% 80% at 22% 18%, hsl(var(--h) 35% 55% / 0.2), transparent 62%),
    var(--ink-landscape, none) center bottom / auto 70% repeat-x,
    #efe7d4;
  border-bottom: 1px solid var(--ink-mount-line);
}
:root[data-theme='ink'] .bc-no,
:root[data-theme='ink'] .bc-crest {
  color: var(--t2);
}
:root[data-theme='ink'] .bc-mode {
  border-radius: 1px;
  color: var(--t1);
  background: rgba(245, 239, 224, 0.88);
  box-shadow: inset 0 0 0 1px var(--ink-mount-line);
  font-family: var(--font-ink-label);
}
:root[data-theme='ink'] .bc-badge,
:root[data-theme='ink'] .bc-badge.trending,
:root[data-theme='ink'] .bc-badge.new {
  border-radius: 2px 3px 2px 4px;
  color: #fbf4e6;
  background: var(--accent);
  font-family: var(--font-ink-label);
  font-weight: 600;
}
:root[data-theme='ink'] .bc-title {
  font-family: var(--font-brush);
  font-size: 19px;
  font-weight: 400;
  letter-spacing: 0.01em;
}
:root[data-theme='ink'] .bc-avatar,
:root[data-theme='ink'] .bc-act {
  border-radius: 3px 4px 2px 5px / 4px 2px 5px 3px;
}
:root[data-theme='ink'] .bc-act.on {
  color: var(--accent-text);
}

/* ── Medieval: a leaf from a codex, rubricated title ───────────────────── */
:root[data-theme='medieval'] .bc-title {
  font-family: var(--font-caps);
  font-size: 15px;
  font-weight: 700;
  letter-spacing: 0.03em;
}
</style>
