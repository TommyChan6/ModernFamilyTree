<template>
  <!-- The profile's "Sources" footer: what this person's facts and bonds cite,
       numbered like footnotes (the [n] chips beside each value point here). -->
  <section class="ps" :aria-labelledby="headless ? undefined : uid">
    <h2 v-if="!headless" :id="uid" class="ps-h">
      {{ t('sources.profile.title') }}
      <span class="ps-sub">{{ list.length }}</span>
      <button type="button" class="ps-lib" @click="store.openSources({})">
        <UiIcon name="library" :size="13" />{{ t('sources.library.open') }}
      </button>
    </h2>
    <ol class="ps-list">
      <li v-for="(row, i) in list" :key="row.id" class="ps-item" :style="{ '--i': i }">
        <button
          type="button"
          class="ps-btn"
          :aria-label="t('sources.citeAria', { n: row.n, title: row.source.title })"
          @click="store.openSources({ focusId: row.id })"
        >
          <span class="ps-n">{{ row.n }}</span>
          <UiIcon class="ps-ic" :name="kindIcon(row.source.kind)" :size="14" />
          <span class="ps-line">{{ citationLine(row.source) }}</span>
          <span v-if="row.source.reliability" class="ps-rel">
            {{ t('sources.rel.' + row.source.reliability) }}
          </span>
        </button>
      </li>
    </ol>
    <button v-if="headless" type="button" class="ps-lib ps-lib-foot" @click="store.openSources({})">
      <UiIcon name="library" :size="13" />{{ t('sources.library.open') }}
    </button>
  </section>
</template>

<script setup>
import { computed } from 'vue'
import { useMainStore } from '../../store/index.js'
import { citationLine } from '../../../../shared/sources'
import UiIcon from '../ui/UiIcon.js'
import { useI18n } from '../../i18n'
import { kindIcon } from './sourceUi.js'

const props = defineProps({
  /** source id → footnote number (usePersonCitations). */
  footnotes: { type: Object, required: true },
  /** The host draws the heading (the profile's own section style). */
  headless: { type: Boolean, default: false }
})
const store = useMainStore()
const { t } = useI18n()
const uid = 'ps' + Math.random().toString(36).slice(2, 8)

const list = computed(() => {
  const out = []
  for (const [id, n] of props.footnotes) {
    const source = store.sourceById.get(id)
    if (source) out.push({ id, n, source })
  }
  return out.sort((a, b) => a.n - b.n)
})
</script>

<style scoped>
.ps-h {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0 0 10px;
  font-size: var(--fs-md);
  font-weight: 700;
  color: var(--t1);
}
.ps-sub {
  font-size: var(--fs-xs);
  font-weight: 600;
  color: var(--t3);
}
.ps-lib {
  margin-left: auto;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: var(--ctl-xs);
  padding: 0 9px;
  border-radius: var(--r-pill);
  border: 1px solid var(--border);
  background: transparent;
  color: var(--t2);
  font-family: var(--font);
  font-size: var(--fs-xs);
  cursor: pointer;
}
.ps-lib-foot {
  margin-top: 8px;
}
.ps-h + .ps-list {
  border-top: 1px solid var(--border);
  padding-top: 8px;
}
.ps-lib:hover {
  color: var(--t1);
  border-color: var(--border-strong);
}
.ps-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.ps-btn {
  width: 100%;
  display: flex;
  align-items: baseline;
  gap: 8px;
  padding: 5px 6px;
  border: none;
  border-radius: var(--r-sm);
  background: transparent;
  color: var(--t2);
  font-family: var(--font);
  font-size: var(--fs-sm);
  text-align: left;
  cursor: pointer;
}
.ps-btn:hover {
  background: var(--hover);
  color: var(--t1);
}
.ps-n {
  flex: 0 0 auto;
  min-width: 18px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  color: var(--t1);
  text-align: right;
}
.ps-n::after {
  content: '.';
}
.ps-ic {
  flex: 0 0 auto;
  align-self: center;
  color: var(--t3);
}
.ps-line {
  flex: 1;
  min-width: 0;
  line-height: 1.45;
  overflow-wrap: anywhere;
}
.ps-rel {
  flex: 0 0 auto;
  font-size: var(--fs-xs);
  color: var(--t3);
}
</style>
