<template>
  <div class="ms">
    <div v-if="items.length" class="ms-strip">
      <MediaTile v-for="(m, i) in items" :key="m.id" :item="m" :index="i" @open="open" />
      <button
        v-if="!store.readOnly"
        type="button"
        class="ms-add"
        :title="t('media.addHint')"
        :aria-label="t('media.add')"
        @click="pick"
      >
        <UiIcon name="paperclip" :size="18" />
        <span>{{ t('media.add') }}</span>
      </button>
    </div>
    <button v-else-if="!store.readOnly" type="button" class="ms-empty" @click="pick">
      <span class="ms-empty-ico"><UiIcon name="paperclip" :size="16" /></span>
      <span class="ms-empty-text">
        <b>{{ t('media.emptyCta') }}</b>
        <span>{{ t('media.emptyHint') }}</span>
      </span>
    </button>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import './media.css'
import { useMainStore } from '../../store/index.js'
import { useI18n } from '../../i18n'
import UiIcon from '../ui/UiIcon.js'
import MediaTile from './MediaTile.vue'
import { reportAddResults } from './mediaActions'

const props = defineProps({ personId: { type: String, required: true } })
const store = useMainStore()
const { t } = useI18n()

const items = computed(() => store.mediaOf.get(props.personId) || [])

function open(id) {
  store.openMediaViewer(
    id,
    items.value.map((m) => m.id)
  )
}

async function pick() {
  reportAddResults(await store.pickAndAddMedia(props.personId))
}
</script>

<style scoped>
.ms-strip {
  display: flex;
  gap: 12px;
  overflow-x: auto;
  padding: 4px 2px 12px;
  scroll-snap-type: x proximity;
}
.ms-add {
  flex: 0 0 auto;
  width: 120px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  border: 1px dashed var(--border-strong);
  border-radius: var(--r-lg);
  background: transparent;
  color: var(--t2);
  font-size: var(--fs-sm);
  font-weight: 600;
  cursor: pointer;
  transition:
    color var(--dur) var(--ease-out),
    border-color var(--dur) var(--ease-out),
    transform var(--dur) var(--ease-out);
}
.ms-add:hover {
  color: var(--accent-text);
  border-color: rgba(var(--accent-rgb), 0.6);
  transform: translateY(-3px);
}
.ms-empty {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  padding: 12px 14px;
  border: 1px dashed var(--border-strong);
  border-radius: var(--r-lg);
  background: transparent;
  color: var(--t2);
  text-align: left;
  cursor: pointer;
  transition:
    border-color var(--dur) var(--ease-out),
    background var(--dur) var(--ease-out);
}
.ms-empty:hover {
  border-color: rgba(var(--accent-rgb), 0.55);
  background: rgba(var(--accent-rgb), 0.05);
}
.ms-empty-ico {
  flex: 0 0 auto;
  width: 32px;
  height: 32px;
  display: grid;
  place-items: center;
  border-radius: 50%;
  background: rgba(var(--accent-rgb), 0.12);
  color: var(--accent-text);
}
.ms-empty-text {
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: var(--fs-sm);
}
.ms-empty-text b {
  color: var(--t1);
  font-weight: 700;
}
</style>
