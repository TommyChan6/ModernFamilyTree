<template>
  <!-- A source at a glance: the hover card of a citation chip and the head of
       the library's detail pane. Presentational only. -->
  <div class="sc" :class="{ 'sc-compact': compact }">
    <div class="sc-head">
      <span class="sc-kind" aria-hidden="true"
        ><UiIcon :name="kindIcon(source.kind)" :size="16"
      /></span>
      <div class="sc-titles">
        <div class="sc-title">{{ source.title }}</div>
        <div class="sc-meta">
          <span>{{ t(kindKey(source.kind)) }}</span>
          <span v-if="source.author">· {{ source.author }}</span>
          <span v-if="source.date">· {{ source.date }}</span>
        </div>
      </div>
      <span v-if="n != null" class="sc-n" :aria-label="t('sources.footnoteN', { n })">{{ n }}</span>
    </div>
    <div v-if="source.reliability || source.repository" class="sc-row">
      <span v-if="source.reliability" class="sc-rel" :class="'sc-rel-' + source.reliability">
        {{ t('sources.rel.' + source.reliability) }}
      </span>
      <span v-if="source.repository" class="sc-repo">
        <UiIcon name="library" :size="12" />{{ source.repository }}
      </span>
    </div>
    <p v-if="source.note" class="sc-note">{{ source.note }}</p>
    <div class="sc-foot">
      <span v-if="host" class="sc-host"><UiIcon name="link" :size="12" />{{ host }}</span>
      <span class="sc-uses">{{ t('sources.usedTimes', { n: uses }) }}</span>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import UiIcon from '../ui/UiIcon.js'
import { useI18n } from '../../i18n'
import { kindIcon, kindKey, urlHost } from './sourceUi.js'

const props = defineProps({
  source: { type: Object, required: true },
  uses: { type: Number, default: 0 },
  /** Footnote number on this person's profile (null = none). */
  n: { type: Number, default: null },
  compact: { type: Boolean, default: false }
})
const { t } = useI18n()
const host = computed(() => (props.source.url ? urlHost(props.source.url) : ''))
</script>

<style scoped>
.sc {
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
}
.sc-head {
  display: flex;
  align-items: flex-start;
  gap: 10px;
}
.sc-kind {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: 30px;
  height: 30px;
  border-radius: var(--r-sm);
  background: rgba(var(--accent-rgb), 0.12);
  color: var(--accent-text);
}
.sc-titles {
  min-width: 0;
  flex: 1;
}
.sc-title {
  font-weight: 700;
  font-size: var(--fs-md);
  color: var(--t1);
  line-height: 1.3;
  overflow-wrap: anywhere;
}
.sc-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-top: 2px;
  font-size: var(--fs-xs);
  color: var(--t2);
}
.sc-n {
  flex: 0 0 auto;
  min-width: 22px;
  height: 22px;
  padding: 0 6px;
  border-radius: var(--r-pill);
  background: var(--hover);
  color: var(--t1);
  font-size: var(--fs-xs);
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
.sc-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  font-size: var(--fs-xs);
  color: var(--t2);
}
.sc-rel {
  padding: 1px 8px;
  border-radius: var(--r-pill);
  border: 1px solid var(--border-strong);
  color: var(--t1);
  font-weight: 600;
}
.sc-rel-primary {
  border-color: color-mix(in srgb, var(--success) 60%, transparent);
  background: color-mix(in srgb, var(--success) 12%, transparent);
}
.sc-rel-secondary {
  border-color: color-mix(in srgb, var(--warning) 60%, transparent);
  background: color-mix(in srgb, var(--warning) 10%, transparent);
}
.sc-repo,
.sc-host {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-width: 0;
}
.sc-note {
  margin: 0;
  font-size: var(--fs-sm);
  color: var(--t2);
  line-height: 1.45;
  white-space: pre-line;
  display: -webkit-box;
  -webkit-line-clamp: 4;
  line-clamp: 4;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.sc-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: var(--fs-xs);
  color: var(--t3);
}
.sc-compact .sc-note {
  -webkit-line-clamp: 3;
  line-clamp: 3;
}
</style>
