<template>
  <div class="cp-backdrop ink-veil" @click.self="emit('close')">
    <aside
      ref="drawerEl"
      class="cp-drawer"
      role="dialog"
      aria-modal="true"
      :aria-label="profile.displayName"
      :style="{ '--h': profile.hue }"
    >
      <header class="cp-banner">
        <div class="cp-banner-sky"></div>
        <button
          type="button"
          class="cp-close"
          :title="t('browse.detail.close')"
          :aria-label="t('browse.detail.close')"
          @click="emit('close')"
        >
          <UiIcon name="x" :size="18" />
        </button>
        <div class="cp-avatar"><UiIcon :name="profile.avatar" :size="38" :stroke="1.75" /></div>
      </header>
      <div class="cp-body">
        <div class="cp-id">
          <div>
            <h2 class="cp-name">{{ profile.displayName }}</h2>
            <p class="cp-handle">@{{ profile.username }}</p>
          </div>
          <button
            type="button"
            class="cp-follow"
            :class="{ on: following }"
            :aria-pressed="following"
            @click="signals.toggleFollow(profile.id)"
          >
            <UiIcon v-if="following" name="check" :size="14" />
            {{ following ? t('browse.profile.following') : t('browse.profile.follow') }}
          </button>
        </div>
        <div v-if="profile.badges.length" class="cp-badges">
          <span v-for="b in profile.badges" :key="b" class="cp-badge" :class="b">
            <UiIcon :name="BADGE_ICON[b]" :size="13" />
            {{ t('browse.profile.badges.' + b) }}
          </span>
        </div>
        <p class="cp-bio">{{ profile.bio }}</p>
        <p class="cp-meta">
          <UiIcon name="map-pin" :size="14" />
          <span>{{ profile.location }} · {{ t('browse.profile.joined', { date: joined }) }}</span>
        </p>
        <div class="cp-stats">
          <div>
            <b>{{ compactNum(profile.followers + (following ? 1 : 0)) }}</b>
            <span>{{ t('browse.profile.followers') }}</span>
          </div>
          <div>
            <b>{{ compactNum(profile.following) }}</b>
            <span>{{ t('browse.profile.followingN') }}</span>
          </div>
          <div>
            <b>{{ trees.length }}</b>
            <span>{{ t('browse.profile.trees') }}</span>
          </div>
          <div>
            <b>{{ compactNum(totalLikes) }}</b>
            <span>{{ t('browse.profile.likes') }}</span>
          </div>
        </div>
        <h3 class="cp-sub">{{ t('browse.profile.theirTrees') }}</h3>
        <div class="cp-trees">
          <BrowseCard
            v-for="p in trees"
            :key="p.id"
            :project="p"
            :author="profile"
            :liked="signals.isLiked(p.id)"
            :saved="signals.isSaved(p.id)"
            compact
            @open="emit('open', $event)"
            @like="signals.toggleLike($event)"
            @save="signals.toggleSave($event)"
          />
        </div>
      </div>
    </aside>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue'
import { useModalA11y } from '../../lib/a11y'
import { useI18n } from '../../i18n'
import BrowseCard from './BrowseCard.vue'
import UiIcon from '../ui/UiIcon.js'
import { PROJECTS } from './browseData'

const props = defineProps({
  profile: { type: Object, required: true },
  signals: { type: Object, required: true }
})
const emit = defineEmits(['close', 'open'])
const { t, locale } = useI18n()

// Dialog behaviour (focus in, Tab trap, focus back). Escape is handled by BrowsePage.
const drawerEl = ref(null)
useModalA11y(drawerEl)

const BADGE_ICON = {
  staff: 'badge-check',
  historian: 'landmark',
  otaku: 'tv',
  critic: 'glasses',
  pioneer: 'rocket'
}

const trees = computed(() => PROJECTS.filter((p) => p.authorId === props.profile.id))
const totalLikes = computed(() => trees.value.reduce((s, p) => s + p.likes, 0))
const following = computed(() => props.signals.isFollowing(props.profile.id))
const joined = computed(() => {
  const [y, m] = props.profile.joined.split('-').map(Number)
  return new Intl.DateTimeFormat(locale.value, { year: 'numeric', month: 'long' }).format(
    new Date(y, m - 1, 1)
  )
})
function compactNum(n) {
  return new Intl.NumberFormat(locale.value, {
    notation: 'compact',
    maximumFractionDigits: 1
  }).format(n)
}
</script>

<style scoped>
.cp-backdrop {
  position: fixed;
  inset: 0;
  z-index: 270;
  display: flex;
  justify-content: flex-end;
  background: rgba(6, 8, 16, 0.5);
}
.cp-drawer {
  width: min(460px, 100%);
  height: 100%;
  overflow-y: auto;
  background: var(--bg);
  border-left: 1px solid var(--border-strong);
  box-shadow: var(--shadow-lg);
}
.cp-banner {
  position: relative;
  height: 96px;
}
.cp-banner-sky {
  position: absolute;
  inset: 0;
  background: hsl(var(--h) 28% 24%);
}
.cp-close {
  position: absolute;
  top: 12px;
  right: 12px;
  width: var(--ctl-md);
  height: var(--ctl-md);
  padding: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 4px;
  border: 1px solid rgba(255, 255, 255, 0.3);
  background: rgba(0, 0, 0, 0.3);
  color: #fff;
  cursor: pointer;
}
.cp-avatar {
  position: absolute;
  left: 22px;
  bottom: -32px;
  width: 68px;
  height: 68px;
  border-radius: 50%;
  display: grid;
  place-items: center;
  color: hsl(var(--h) 45% 45%);
  background: var(--surface);
  border: 3px solid var(--bg);
}
.cp-body {
  padding: 42px 22px 28px;
}
.cp-id {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}
.cp-name {
  margin: 0;
  font-size: 19px;
  font-weight: 700;
  color: var(--t1);
}
.cp-handle {
  margin: 2px 0 0;
  font-size: 13px;
  color: var(--t2);
}
.cp-follow {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: var(--ctl-md);
  padding: 0 14px;
  border-radius: 4px;
  border: 1px solid transparent;
  font-weight: 600;
  font-size: 13px;
  cursor: pointer;
  color: var(--on-accent);
  background: var(--accent-strong);
  flex-shrink: 0;
}
.cp-follow:hover {
  filter: brightness(1.08);
}
.cp-follow.on {
  color: var(--t1);
  background: var(--elevated);
  border-color: var(--control-border);
}
.cp-badges {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 12px;
}
.cp-badge {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 12px;
  font-weight: 600;
  padding: 2px 8px;
  border-radius: 4px;
  background: var(--elevated);
  color: var(--t1);
}
.cp-badge.staff {
  background: var(--adim);
  color: var(--accent-text);
}
.cp-bio {
  margin: 12px 0 0;
  font-size: 13.5px;
  line-height: 1.6;
  color: var(--t1);
}
.cp-meta {
  display: flex;
  align-items: center;
  gap: 5px;
  margin: 6px 0 0;
  font-size: 12.5px;
  color: var(--t2);
}
.cp-stats {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 6px;
  margin-top: 16px;
}
.cp-stats div {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 8px 4px;
  border-radius: var(--r-xs);
  background: var(--surface);
  border: 1px solid var(--border);
}
.cp-stats b {
  font-size: 16px;
  color: var(--t1);
}
.cp-stats span {
  font-size: 11.5px;
  color: var(--t2);
  text-align: center;
}
.cp-sub {
  margin: 22px 0 10px;
  font-size: 14px;
  font-weight: 700;
  color: var(--t1);
}
.cp-trees {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
  gap: 12px;
}

/* ── 水墨 ink theme: a paper drawer with a painted banner ───────────────── */
:root[data-theme='ink'] .cp-drawer {
  background: var(--ink-sheet), var(--surface);
  background-size: 512px 512px;
  border-left-color: var(--ink-mount-line);
  box-shadow:
    -4px 0 0 var(--ink-silk),
    -5px 0 0 rgba(58, 42, 22, 0.25),
    var(--shadow-lg);
}
:root[data-theme='ink'] .cp-banner-sky {
  background:
    radial-gradient(70% 140% at 12% 0%, hsl(var(--h) 35% 50% / 0.24), transparent 62%),
    radial-gradient(
      60% 120% at 100% 100%,
      hsl(calc(var(--h) - 40) 25% 40% / 0.16),
      transparent 60%
    ),
    var(--ink-landscape, none) right bottom / auto 90% repeat-x,
    linear-gradient(180deg, #f3ecdc, #e9dfc8);
}
:root[data-theme='ink'] .cp-close {
  border-radius: 3px;
  border-color: var(--ink-mount-line);
  background: rgba(245, 239, 224, 0.85);
  color: var(--t1);
}
:root[data-theme='ink'] .cp-avatar {
  color: var(--t1);
  border-radius: 6px 9px 5px 10px / 9px 5px 10px 6px;
  border-color: var(--surface);
  box-shadow:
    0 0 0 2px var(--ink-mount-line),
    var(--shadow);
}
:root[data-theme='ink'] .cp-name {
  font-family: var(--font-brush);
  font-size: 28px;
  font-weight: 400;
}
:root[data-theme='ink'] .cp-follow,
:root[data-theme='ink'] .cp-badge {
  border-radius: 3px 5px 4px 6px / 5px 3px 6px 4px;
  font-family: var(--font-ink-label);
}
:root[data-theme='ink'] .cp-stats b {
  font-family: var(--font-brush);
  font-weight: 400;
}
</style>
