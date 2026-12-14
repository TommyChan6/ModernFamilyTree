<template>
  <Transition name="mdv">
    <div v-if="active" class="mdv" aria-hidden="true">
      <div class="mdv-card">
        <span class="mdv-ico"><UiIcon name="paperclip" :size="26" /></span>
        <b>{{ t('media.dropHere', { name: name || t('personModal.them') }) }}</b>
        <span>{{ t('media.dropKinds') }}</span>
      </div>
    </div>
  </Transition>
</template>

<script setup>
import { useI18n } from '../../i18n'
import UiIcon from '../ui/UiIcon.js'

defineProps({
  active: { type: Boolean, default: false },
  name: { type: String, default: '' }
})
const { t } = useI18n()
</script>

<style scoped>
.mdv {
  position: absolute;
  inset: 14px;
  z-index: 50;
  display: grid;
  place-items: center;
  border: 2px dashed rgba(var(--accent-rgb), 0.7);
  border-radius: var(--r-xl);
  background: color-mix(in srgb, var(--bg) 70%, transparent);
  pointer-events: none;
}
.mdv-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding: 26px 34px;
  border-radius: var(--r-xl);
  background: var(--surface);
  box-shadow: var(--shadow-lg);
  color: var(--t2);
  font-size: var(--fs-sm);
  text-align: center;
}
.mdv-card b {
  color: var(--t1);
  font-size: var(--fs-lg);
}
.mdv-ico {
  width: 56px;
  height: 56px;
  display: grid;
  place-items: center;
  border-radius: 50%;
  background: rgba(var(--accent-rgb), 0.14);
  color: var(--accent-text);
  animation: mdv-bob 1.6s var(--ease-std) infinite;
}
@keyframes mdv-bob {
  50% {
    transform: translateY(-5px);
  }
}
.mdv-enter-active,
.mdv-leave-active {
  transition: opacity var(--dur) var(--ease-out);
}
.mdv-enter-active .mdv-card {
  transition: transform var(--dur) var(--ease-spring);
}
.mdv-enter-from,
.mdv-leave-to {
  opacity: 0;
}
.mdv-enter-from .mdv-card {
  transform: scale(0.94);
}
@media (prefers-reduced-motion: reduce) {
  .mdv-ico {
    animation: none;
  }
}
</style>
