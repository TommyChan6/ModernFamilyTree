<template>
  <div class="ma">
    <div class="ma-label">{{ t('media.attachments') }}</div>
    <ul v-if="items.length" class="ma-list">
      <li v-for="m in items" :key="m.id" class="ma-row">
        <button
          type="button"
          class="ma-open"
          :aria-label="t('media.openNamed', { title: m.title || m.name })"
          @click="open(m.id)"
        >
          <span class="ma-ico" :class="`ma-${m.kind}`"
            ><UiIcon :name="KIND_ICONS[m.kind]" :size="14"
          /></span>
          <span class="ma-title">{{ m.title || m.name || t('media.untitled') }}</span>
          <span class="ma-sub">{{ sub(m) }}</span>
        </button>
        <button
          type="button"
          class="ma-x"
          :title="t('media.delete')"
          :aria-label="t('media.delete')"
          @click="remove(m)"
        >
          <UiIcon name="trash-2" :size="13" />
        </button>
      </li>
    </ul>
    <button type="button" class="ma-add" @click="pick">
      <UiIcon name="paperclip" :size="15" />
      <span>{{ t('media.addLong') }}</span>
    </button>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import './media.css'
import { useMainStore } from '../../store/index.js'
import { useI18n } from '../../i18n'
import { undoToast } from '../../lib/undoToast.js'
import UiIcon from '../ui/UiIcon.js'
import { formatBytes, formatDuration } from '../../../../shared/media'
import { KIND_ICONS, pagesLabel } from './mediaUi'
import { reportAddResults } from './mediaActions'

const props = defineProps({ personId: { type: String, required: true } })
const store = useMainStore()
const { t } = useI18n()

const items = computed(() => store.mediaOf.get(props.personId) || [])

function sub(m) {
  if (m.kind === 'pdf') return m.pages ? pagesLabel(t, m.pages) : formatBytes(m.size)
  return m.duration ? formatDuration(m.duration) : formatBytes(m.size)
}
function open(id) {
  store.openMediaViewer(
    id,
    items.value.map((m) => m.id)
  )
}
async function pick() {
  reportAddResults(await store.pickAndAddMedia(props.personId))
}
async function remove(m) {
  const title = m.title || m.name || t('media.untitled')
  const res = await store.deleteMedia(m.id)
  if (res.success) undoToast(t('media.deleted', { title }), 'media:delete')
}
</script>

<style scoped>
.ma {
  margin-top: 14px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.ma-label {
  font-size: var(--fs-xs);
  font-weight: 700;
  color: var(--t2);
  letter-spacing: 0.4px;
}
.ma-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.ma-row {
  display: flex;
  align-items: center;
  gap: 4px;
}
.ma-open {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 10px;
  height: var(--ctl-md);
  padding: 0 10px 0 6px;
  border: 1px solid var(--border);
  border-radius: var(--r-md);
  background: var(--elevated);
  color: var(--t1);
  text-align: left;
  cursor: pointer;
  transition: border-color var(--dur) var(--ease-out);
}
.ma-open:hover {
  border-color: rgba(var(--accent-rgb), 0.5);
}
.ma-ico {
  flex: 0 0 auto;
  width: 22px;
  height: 22px;
  display: grid;
  place-items: center;
  border-radius: var(--r-sm);
  background: rgba(var(--accent-rgb), 0.12);
  color: var(--accent-text);
}
.ma-title {
  flex: 1;
  min-width: 0;
  font-size: var(--fs-sm);
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.ma-sub {
  flex: 0 0 auto;
  font-size: var(--fs-xs);
  color: var(--t2);
  font-variant-numeric: tabular-nums;
}
.ma-x {
  flex: 0 0 auto;
  width: var(--ctl-md);
  height: var(--ctl-md);
  display: grid;
  place-items: center;
  border: none;
  border-radius: var(--r-md);
  background: transparent;
  color: var(--t3);
  cursor: pointer;
}
.ma-x:hover {
  color: var(--danger-text);
  background: rgba(var(--danger-rgb), 0.1);
}
.ma-add {
  align-self: flex-start;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: var(--ctl-md);
  padding: 0 12px;
  border: 1px dashed var(--border-strong);
  border-radius: var(--r-md);
  background: transparent;
  color: var(--t2);
  font-size: var(--fs-sm);
  font-weight: 600;
  cursor: pointer;
}
.ma-add:hover {
  color: var(--accent-text);
  border-color: rgba(var(--accent-rgb), 0.6);
}
</style>
