<template>
  <div class="visit-bar" role="status" :aria-label="t('visit.ariaLabel', { title })">
    <span class="visit-lock">
      <UiIcon name="eye" :size="14" />
      <span class="visit-lock-label">{{ t('visit.readOnly') }}</span>
    </span>
    <span class="visit-text">
      <span class="visit-eyebrow">{{ t('visit.visiting') }}</span>
      <span class="visit-title">{{ title }}</span>
      <span v-if="author" class="visit-author">{{ t('visit.by', { author }) }}</span>
    </span>
    <button
      type="button"
      class="visit-btn"
      :title="t('visit.backToBrowseHint')"
      @click="store.exitVisit({ toBrowse: true })"
    >
      <UiIcon name="arrow-left" :size="14" />
      <span class="visit-btn-label">{{ t('visit.backToBrowse') }}</span>
    </button>
    <button
      type="button"
      class="visit-btn primary"
      :title="t('visit.leaveHint')"
      @click="store.exitVisit({ toBrowse: false })"
    >
      <UiIcon name="log-out" :size="14" />
      <span class="visit-btn-label">{{ t('visit.leave') }}</span>
    </button>
  </div>
</template>

<script setup>
// The topbar strip shown while visiting someone else's shared tree (a
// read-only tour opened from Browse — see store.visitTree / api/visit.ts).
// It replaces the project menu and undo/redo, which belong to your own trees.
import { computed } from 'vue'
import { useMainStore } from '../../store/index.js'
import { useI18n } from '../../i18n'
import UiIcon from '../ui/UiIcon.js'

const store = useMainStore()
const { t } = useI18n()
const title = computed(() => store.visiting?.title || '')
const author = computed(() => (store.visiting?.author ? '@' + store.visiting.author : ''))
</script>

<style scoped>
.visit-bar {
  display: flex;
  flex: 0 1 auto;
  align-items: center;
  gap: 8px;
  min-width: 0;
  margin-left: 8px;
  height: var(--ctl-md);
  padding: 0 4px 0 4px;
  border: 1px solid rgba(var(--accent-rgb), 0.35);
  border-radius: var(--r-sm);
  background: rgba(var(--accent-rgb), 0.08);
}
.visit-lock {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  flex-shrink: 0;
  height: var(--ctl-xs);
  padding: 0 8px;
  border-radius: 3px;
  background: var(--accent-strong);
  color: var(--on-accent);
  font-size: var(--fs-xs, 12px);
  font-weight: 700;
  letter-spacing: 0.02em;
}
.visit-text {
  display: inline-flex;
  align-items: baseline;
  gap: 6px;
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
  font-size: 13px;
}
.visit-eyebrow {
  color: var(--t3);
  font-size: 12px;
}
.visit-title {
  color: var(--t1);
  font-weight: 700;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 260px;
}
.visit-author {
  color: var(--t2);
  overflow: hidden;
  text-overflow: ellipsis;
}
.visit-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  flex-shrink: 0;
  height: var(--ctl-sm);
  padding: 0 10px;
  border: 1px solid var(--border-strong);
  border-radius: var(--r-sm);
  background: var(--elevated);
  color: var(--t1);
  font-family: var(--font);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  transition: background 0.15s ease;
}
.visit-btn:hover {
  background: var(--hover);
}
.visit-btn.primary {
  border-color: transparent;
  background: var(--accent-strong);
  color: var(--on-accent);
}
.visit-btn.primary:hover {
  filter: brightness(1.08);
}

@media (max-width: 1600px) {
  .visit-eyebrow {
    display: none;
  }
}
@media (max-width: 1350px) {
  .visit-author {
    display: none;
  }
}
@media (max-width: 900px) {
  /* visually hidden, not display:none, so the buttons keep their text names */
  .visit-btn-label,
  .visit-lock-label {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
}
</style>
