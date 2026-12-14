<template>
  <!-- Fan layout header: who holds the fan, the switch to hand it on, and the
       plate's shape (span 180 / 270 / 360°, descendants, compact wedges). -->
  <div class="fan-hud" role="toolbar" :aria-label="t('graph.fan.toolbar')">
    <UiIcon class="fan-ic" name="rainbow" :size="15" />
    <span class="fan-k">{{ t('graph.fan.of') }}</span>
    <button
      class="fan-name"
      :style="{ '--pc': color }"
      :title="t('graph.fan.choose')"
      aria-haspopup="true"
      :aria-expanded="pickerOpen"
      @click="emit('toggle-picker')"
    >
      <span class="fan-dot"></span>{{ name }}
      <UiIcon class="fan-caret" name="chevron-down" :size="14" />
    </button>
    <button
      v-if="selectedId && selectedId !== mainId"
      class="fan-btn"
      :title="t('graph.fan.put', { name: selectedName })"
      @click="emit('pick', selectedId)"
    >
      <UiIcon name="arrow-right-left" :size="14" />{{ selectedName.split(' ')[0] }}
    </button>
    <span class="fan-sep" aria-hidden="true"></span>
    <div class="fan-seg" role="group" :aria-label="t('graph.fan.span')">
      <button
        v-for="s in SPANS"
        :key="s"
        class="fan-seg-btn"
        :class="{ on: cfg.span === s }"
        :aria-pressed="cfg.span === s"
        :title="t('graph.fan.spanTitle', { n: s })"
        @click="emit('config', { span: s })"
      >
        {{ s }}°
      </button>
    </div>
    <button
      class="fan-btn fan-btn-icon"
      :class="{ on: showsDescendants }"
      :disabled="cfg.span >= 360"
      :aria-pressed="showsDescendants"
      :aria-label="t('graph.fan.descendants')"
      :title="cfg.span >= 360 ? t('graph.fan.descendantsFull') : t('graph.fan.descendantsTitle')"
      @click="emit('config', { descendants: !showsDescendants })"
    >
      <UiIcon name="git-fork" :size="14" />
    </button>
    <button
      class="fan-btn fan-btn-icon"
      :class="{ on: cfg.compact }"
      :aria-pressed="cfg.compact"
      :aria-label="t('graph.fan.compact')"
      :title="cfg.compact ? t('graph.fan.compactOnTitle') : t('graph.fan.compactOffTitle')"
      @click="emit('config', { compact: !cfg.compact })"
    >
      <UiIcon name="fold-horizontal" :size="14" />
    </button>
    <div v-if="pickerOpen" class="fan-picker" @pointerdown.stop>
      <PersonPicker
        :exclude="[mainId]"
        :allow-create="false"
        :placeholder="t('graph.fan.pickerPh')"
        @pick="onPick"
        @cancel="emit('toggle-picker')"
      />
    </div>
  </div>
</template>

<script setup>
import UiIcon from '../ui/UiIcon.js'
import PersonPicker from '../personForm/PersonPicker.vue'
import { useI18n } from '../../i18n'
import { FAN_SPANS } from './fanLayout'

const props = defineProps({
  mainId: { type: String, required: true },
  name: { type: String, default: '' },
  color: { type: String, default: 'var(--accent)' },
  cfg: { type: Object, required: true },
  showsDescendants: { type: Boolean, default: false },
  pickerOpen: { type: Boolean, default: false },
  selectedId: { type: String, default: null },
  selectedName: { type: String, default: '' }
})
const emit = defineEmits(['toggle-picker', 'pick', 'config'])
const { t } = useI18n()
const SPANS = FAN_SPANS

function onPick(p) {
  if (p?.id && p.id !== props.mainId) emit('pick', p.id)
}
</script>

<style scoped>
/* Clean view: slides up out of sight with the other headers. */
.fan-hud.clean-hide-up {
  transform: translateX(-50%) translateY(calc(-100% - 80px));
  opacity: 0;
  pointer-events: none;
}
.fan-hud {
  position: absolute;
  top: 62px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 7;
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 5px 6px 5px 12px;
  border-radius: var(--r-pill);
  background: var(--glass-strong);
  backdrop-filter: blur(14px) saturate(1.2);
  -webkit-backdrop-filter: blur(14px) saturate(1.2);
  border: 1px solid rgba(var(--accent-rgb), 0.38);
  box-shadow:
    var(--shadow-sm),
    0 0 24px rgba(var(--accent-rgb), 0.12);
  white-space: nowrap;
  transition:
    transform 0.4s var(--ease-std),
    opacity 0.3s ease;
}
.fan-ic {
  flex: none;
  color: var(--accent-text);
}
.fan-k {
  font-size: 11px;
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: var(--t3);
}
.fan-name {
  --pc: var(--accent);
  display: inline-flex;
  align-items: center;
  gap: 6px;
  border: none;
  background: rgba(var(--accent-rgb), 0.12);
  color: var(--t1);
  border-radius: var(--r-pill);
  height: var(--ctl-sm);
  padding: 0 8px;
  font-family: var(--font);
  font-size: 13px;
  font-weight: 750;
  cursor: pointer;
  transition: background var(--dur) ease;
}
.fan-name:hover {
  background: rgba(var(--accent-rgb), 0.22);
}
.fan-dot {
  width: 12px;
  height: 12px;
  border-radius: 50%;
  background: var(--pc);
  box-shadow:
    0 0 0 2px var(--surface),
    0 0 0 3.5px rgba(var(--accent-rgb), 0.7);
}
.fan-caret {
  color: var(--t3);
}
.fan-sep {
  width: 1px;
  height: 18px;
  background: var(--border);
  margin: 0 2px;
}
.fan-seg {
  display: inline-flex;
  height: var(--ctl-sm);
  padding: 2px;
  gap: 2px;
  border-radius: var(--r-pill);
  border: 1px solid var(--border);
}
.fan-seg-btn {
  border: none;
  background: transparent;
  color: var(--t2);
  border-radius: var(--r-pill);
  padding: 0 9px;
  font-family: var(--font);
  font-size: 12px;
  font-weight: 650;
  font-variant-numeric: tabular-nums;
  cursor: pointer;
  transition:
    background var(--dur) ease,
    color var(--dur) ease;
}
.fan-seg-btn:hover {
  color: var(--t1);
}
.fan-seg-btn.on {
  background: var(--accent-strong);
  color: var(--on-accent);
}
.fan-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  height: var(--ctl-sm);
  border: 1px solid var(--border);
  background: transparent;
  color: var(--t2);
  border-radius: var(--r-pill);
  padding: 0 10px;
  font-family: var(--font);
  font-size: 12px;
  font-weight: 650;
  cursor: pointer;
  transition:
    background var(--dur) ease,
    color var(--dur) ease;
}
.fan-btn:hover:not(:disabled) {
  color: var(--t1);
  background: var(--hover);
}
.fan-btn:disabled {
  opacity: 1;
  color: var(--t3);
  cursor: not-allowed;
  border-style: dashed;
}
.fan-btn-icon {
  width: var(--ctl-sm);
  padding: 0;
}
.fan-btn.on {
  background: rgba(var(--accent-rgb), 0.16);
  border-color: rgba(var(--accent-rgb), 0.5);
  color: var(--accent-text);
}
.fan-picker {
  position: absolute;
  top: calc(100% + 8px);
  left: 50%;
  transform: translateX(-50%);
  width: 280px;
  padding: 8px;
  border-radius: var(--r-lg);
  background: var(--surface);
  border: 1px solid var(--border);
  box-shadow: var(--shadow-lg);
  animation: fan-picker-in 0.3s var(--ease-out);
}
@keyframes fan-picker-in {
  from {
    opacity: 0;
    transform: translateX(-50%) translateY(-6px);
  }
}
@media (prefers-reduced-motion: reduce) {
  .fan-picker {
    animation: none;
  }
}
</style>
