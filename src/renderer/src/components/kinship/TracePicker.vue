<template>
  <!-- An armed connection trace: "Trace from <name> to…" with a person
       picker (search, arrows, Enter; Esc cancels). Ctrl-click on the canvas
       still finishes the trace — the hint says so. Shared by the graph and
       the Timeline (TraceCard). -->
  <div class="tp" role="group" :aria-label="t('kinship.trace.pickTitle', { name: anchorName })">
    <div class="tp-head">
      <span class="tp-beacon" :style="{ '--pc': anchorColor }" aria-hidden="true"></span>
      <div class="tp-titles">
        <span class="tp-eyebrow">
          <UiIcon name="route" :size="12" />{{ t('kinship.trace.pickEyebrow') }}
        </span>
        <span class="tp-title">{{ t('kinship.trace.pickTitle', { name: anchorName }) }}</span>
      </div>
      <button
        type="button"
        class="tp-close"
        :title="t('kinship.trace.cancelEsc')"
        :aria-label="t('dialog.cancel')"
        @click="emit('close')"
      >
        <UiIcon name="x" :size="14" />
      </button>
    </div>
    <PersonPicker
      :exclude="[anchorId]"
      :allow-create="false"
      :placeholder="t('kinship.trace.pickerPh')"
      @pick="onPick"
      @cancel="emit('close')"
    />
    <div class="tp-hint">
      <UiIcon name="mouse-pointer-click" :size="12" />{{ hint || t('kinship.trace.pickHint') }}
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { useMainStore } from '../../store/index.js'
import { nodeColor } from '../graph/linkHelpers.js'
import UiIcon from '../ui/UiIcon.js'
import PersonPicker from '../personForm/PersonPicker.vue'
import { useI18n } from '../../i18n'

const props = defineProps({
  anchorId: { type: String, required: true },
  /** the shortcut hint under the picker (default: Ctrl-click) */
  hint: { type: String, default: '' }
})
const emit = defineEmits(['pick', 'close'])
const store = useMainStore()
const { t } = useI18n()

const anchor = computed(() => store.persons.find((p) => p.id === props.anchorId) || null)
const anchorName = computed(() => anchor.value?.name || t('kinship.unnamed'))
const anchorColor = computed(() => {
  const p = anchor.value
  return p ? nodeColor(p.gender, store.graphSettings, p.gender_t) : 'var(--accent)'
})

function onPick(p) {
  if (p?.id && p.id !== props.anchorId) emit('pick', p.id)
}
</script>

<style scoped>
.tp {
  position: absolute;
  left: 50%;
  bottom: 84px;
  transform: translateX(-50%);
  z-index: 8;
  display: flex;
  flex-direction: column;
  gap: 9px;
  width: min(360px, calc(100% - 32px));
  padding: 12px 12px 10px;
  border-radius: 16px;
  background: var(--glass-strong);
  backdrop-filter: blur(16px) saturate(1.25);
  -webkit-backdrop-filter: blur(16px) saturate(1.25);
  border: 1px solid color-mix(in srgb, var(--accent) 32%, var(--border));
  box-shadow:
    var(--shadow),
    0 0 34px color-mix(in srgb, var(--accent) 14%, transparent);
}
.tp-head {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 0 2px;
}
.tp-beacon {
  --pc: var(--accent);
  position: relative;
  flex: none;
  width: 12px;
  height: 12px;
  border-radius: 50%;
  background: var(--pc);
  box-shadow: 0 0 0 2px var(--surface);
}
.tp-beacon::after {
  content: '';
  position: absolute;
  inset: -2px;
  border-radius: 50%;
  border: 2px solid var(--pc);
  animation: tp-ping 1.6s var(--ease-out) infinite;
}
@keyframes tp-ping {
  from {
    transform: scale(1);
    opacity: 0.8;
  }
  to {
    transform: scale(2.4);
    opacity: 0;
  }
}
.tp-titles {
  display: flex;
  flex-direction: column;
  min-width: 0;
  flex: 1;
}
.tp-eyebrow {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--accent-text);
}
.tp-title {
  font-size: 14px;
  font-weight: 700;
  color: var(--t1);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.tp-close {
  flex: none;
  display: grid;
  place-items: center;
  width: var(--ctl-sm);
  height: var(--ctl-sm);
  border: none;
  border-radius: 50%;
  background: transparent;
  color: var(--t2);
  cursor: pointer;
  transition:
    background var(--dur) ease,
    color var(--dur) ease;
}
.tp-close:hover {
  background: var(--hover);
  color: var(--t1);
}
.tp-hint {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 0 4px;
  font-size: 11px;
  color: var(--t3);
}
@media (prefers-reduced-motion: reduce) {
  .tp-beacon::after {
    animation: none;
  }
}
</style>
