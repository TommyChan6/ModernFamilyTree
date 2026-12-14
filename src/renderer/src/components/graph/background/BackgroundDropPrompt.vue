<template>
  <!-- A picture file dragged over the graph: a quiet frame says what a drop
       does; once dropped, a small card at the drop point asks before the
       scene's background changes. -->
  <div v-if="S.dragHint" class="bgd-hint" aria-hidden="true">
    <div class="bgd-hint-card">
      <UiIcon name="image-plus" :size="18" />
      <span>{{ t('graphLooks.bg.dropHint') }}</span>
    </div>
  </div>
  <div
    v-if="S.drop"
    ref="cardEl"
    class="bgd-card"
    role="dialog"
    aria-modal="false"
    :aria-label="t('graphLooks.bg.dropTitle')"
    :style="cardStyle"
    @pointerdown.stop
  >
    <div class="bgd-title">
      <UiIcon name="image" :size="15" />
      <span>{{ t('graphLooks.bg.dropTitle') }}</span>
    </div>
    <div v-if="S.drop.name" class="bgd-name" :title="S.drop.name">{{ S.drop.name }}</div>
    <p class="bgd-note">
      {{ S.bg ? t('graphLooks.bg.dropReplaceNote') : t('graphLooks.bg.dropNote') }}
    </p>
    <div class="bgd-actions">
      <button class="btn btn-ghost btn-sm" type="button" @click="cancel">
        {{ t('graphLooks.bg.cancel') }}
      </button>
      <button ref="okEl" class="btn btn-primary btn-sm" type="button" @click="accept">
        {{ t('graphLooks.bg.useAsBackground') }}
      </button>
    </div>
  </div>
</template>

<script setup>
import { computed, nextTick, onUnmounted, ref, watch } from 'vue'
import UiIcon from '../../ui/UiIcon.js'
import { useI18n } from '../../../i18n'
import { graphBackground as S } from './useGraphBackground.js'

const { t } = useI18n()
const cardEl = ref(null)
const okEl = ref(null)

const CARD_W = 268
const cardStyle = computed(() => {
  const d = S.drop
  if (!d) return {}
  const W = d.w || 9999
  const H = d.h || 9999
  const x = Math.max(12, Math.min(W - CARD_W - 12, d.x + 14))
  const y = Math.max(12, Math.min(H - 170, d.y + 14))
  return { left: x + 'px', top: y + 'px', width: CARD_W + 'px' }
})

function accept() {
  S.actions?.acceptDrop()
}
function cancel() {
  S.actions?.cancelDrop()
}
function onKey(e) {
  if (e.key === 'Escape' && S.drop) {
    e.preventDefault()
    cancel()
  }
}
watch(
  () => !!S.drop,
  async (on) => {
    if (on) {
      window.addEventListener('keydown', onKey)
      await nextTick()
      okEl.value?.focus()
    } else window.removeEventListener('keydown', onKey)
  }
)
onUnmounted(() => window.removeEventListener('keydown', onKey))
</script>

<style scoped>
.bgd-hint {
  position: absolute;
  inset: 10px;
  z-index: 8;
  pointer-events: none;
  border: 2px dashed rgba(var(--accent-rgb), 0.55);
  border-radius: var(--r-lg, 14px);
  background: rgba(var(--accent-rgb), 0.05);
  display: flex;
  align-items: center;
  justify-content: center;
  animation: bgd-fade 0.2s ease both;
}
.bgd-hint-card {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 8px 14px;
  border-radius: var(--r-pill);
  background: var(--glass-strong);
  border: 1px solid var(--border);
  box-shadow: var(--shadow-sm);
  color: var(--t1);
  font-size: var(--fs-sm, 13px);
  font-weight: 650;
}
.bgd-hint-card :deep(svg) {
  color: var(--accent-text);
}
.bgd-card {
  position: absolute;
  z-index: 9;
  padding: 12px 12px 10px;
  border-radius: var(--r-md, 10px);
  background: var(--glass-strong);
  backdrop-filter: blur(14px) saturate(1.2);
  -webkit-backdrop-filter: blur(14px) saturate(1.2);
  border: 1px solid var(--border);
  box-shadow: var(--shadow-lg);
  color: var(--t1);
  animation: bgd-pop 0.22s var(--ease-std, ease) both;
}
.bgd-title {
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 13px;
  font-weight: 750;
}
.bgd-title :deep(svg) {
  color: var(--accent-text);
}
.bgd-name {
  margin-top: 4px;
  font-size: 12px;
  color: var(--t2);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.bgd-note {
  margin: 6px 0 10px;
  font-size: 12px;
  line-height: 1.45;
  color: var(--t3);
}
.bgd-actions {
  display: flex;
  justify-content: flex-end;
  gap: 6px;
}
@keyframes bgd-fade {
  from {
    opacity: 0;
  }
}
@keyframes bgd-pop {
  from {
    opacity: 0;
    transform: translateY(4px) scale(0.98);
  }
}
@media (prefers-reduced-motion: reduce) {
  .bgd-hint,
  .bgd-card {
    animation: none;
  }
}
</style>
