<template>
  <!-- The page's margin: who and what it links to, in order of first mention.
       Shown beside the text on wide pages only (ProfileLore's container query). -->
  <aside v-if="items.length" class="lrail" :aria-label="t('lore.inPage')">
    <div class="lrail-h">{{ t('lore.inPage') }}</div>
    <ul class="lrail-list">
      <li v-for="it in shown" :key="it.key">
        <button
          type="button"
          class="lrail-row"
          :class="'lrail-' + it.kind"
          :style="it.tint ? { '--lc': it.tint } : null"
          @click="go(it, $event)"
        >
          <span class="lrail-av" aria-hidden="true">
            <img v-if="it.img" :src="it.img" alt="" draggable="false" />
            <UiIcon v-else-if="it.kind !== 'person'" :name="it.glyph" :size="13" :stroke="2.2" />
            <template v-else>{{ initialsOf(it.name) }}</template>
          </span>
          <span class="lrail-tx">
            <span class="lrail-name">{{ it.name }}</span>
            <span v-if="it.sub" class="lrail-sub">{{ it.sub }}</span>
          </span>
        </button>
      </li>
    </ul>
    <div v-if="items.length > CAP" class="lrail-more">
      {{ t('lore.railMore', { n: items.length - CAP }) }}
    </div>
  </aside>
</template>

<script setup>
import { computed } from 'vue'
import { useI18n } from '../../i18n'
import { api } from '../../api'
import { resolveRef, scanLoreLinks } from '../../../../shared/lore'
import { eventKind } from '../../../../shared/chronicle'
import { defaultNameLabel } from '../../lib/dataLabels'
import { fmtDate, initialsOf } from '../profile/profileFormat'
import { useLoreLookup } from './useLore.js'
import UiIcon from '../ui/UiIcon.js'

const props = defineProps({
  source: { type: String, default: '' },
  /** The page's own subject (not listed). */
  selfId: { type: String, default: '' }
})
const emit = defineEmits(['navigate'])
const { t } = useI18n()
const lookup = useLoreLookup()
const CAP = 10

const span = (a, b) => {
  const from = a ? fmtDate(a) : ''
  const to = b ? fmtDate(b) : ''
  return from || to ? `${from || '?'} – ${to || '…'}` : ''
}

const items = computed(() => {
  const lk = lookup.value
  const seen = new Set()
  const out = []
  for (const ref of scanLoreLinks(props.source)) {
    const hit = resolveRef(ref, lk)
    if (!hit) continue
    const key = hit.kind + ':' + hit.id
    if (seen.has(key) || (hit.kind === 'person' && hit.id === props.selfId)) continue
    seen.add(key)
    const r = lk[hit.kind].get(hit.id)
    if (hit.kind === 'person') {
      out.push({
        key,
        ...hit,
        name: r.name || t('personForm.unnamed'),
        img: r.primary_image ? api.getImageUrl(r.primary_image) || '' : '',
        sub: r.birth?.year || r.death?.year ? span(r.birth, r.death?.year ? r.death : null) : ''
      })
    } else if (hit.kind === 'event') {
      const k = eventKind(r.kind)
      out.push({
        key,
        ...hit,
        name: defaultNameLabel(r.title),
        glyph: r.icon || k.icon,
        tint: r.color || k.color,
        sub: r.date ? fmtDate(r.date) : ''
      })
    } else {
      out.push({
        key,
        ...hit,
        name: defaultNameLabel(r.name),
        glyph: r.icon || 'diamond',
        tint: r.color || '',
        sub: span(r.start, r.end)
      })
    }
  }
  return out
})
const shown = computed(() => items.value.slice(0, CAP))

function go(it, e) {
  emit('navigate', { kind: it.kind, id: it.id }, e.currentTarget.querySelector('.lrail-av'))
}
</script>

<style scoped>
.lrail {
  position: sticky;
  top: 12px;
  align-self: start;
  padding-left: 22px;
  border-left: 1px solid var(--border);
}
.lrail-h {
  margin: 2px 0 10px;
  color: var(--t2);
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.1em;
  text-transform: uppercase;
}
.lrail-list {
  display: flex;
  flex-direction: column;
  gap: 2px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.lrail-row {
  --lc: var(--pa, var(--accent));
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  padding: 6px 8px;
  margin-left: -8px;
  border: 0;
  border-radius: 10px;
  background: transparent;
  color: var(--t1);
  font-family: var(--font);
  text-align: left;
  cursor: pointer;
  transition: background-color var(--dur) ease;
}
.lrail-row:hover {
  background: color-mix(in srgb, var(--lc) 10%, transparent);
}
.lrail-av {
  display: grid;
  place-items: center;
  flex-shrink: 0;
  width: 28px;
  height: 28px;
  border-radius: 50%;
  overflow: hidden;
  color: var(--t1);
  background: color-mix(in srgb, var(--lc) 28%, var(--elevated));
  font-size: 11px;
  font-weight: 750;
}
.lrail-av img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.lrail-event .lrail-av,
.lrail-era .lrail-av {
  border-radius: 8px;
  color: color-mix(in srgb, var(--lc) 80%, var(--t1));
  background: color-mix(in srgb, var(--lc) 16%, var(--elevated));
}
.lrail-tx {
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.lrail-name {
  overflow: hidden;
  font-size: 13px;
  font-weight: 600;
  white-space: nowrap;
  text-overflow: ellipsis;
}
.lrail-sub {
  color: var(--t3);
  font-size: 11.5px;
  font-variant-numeric: tabular-nums;
}
.lrail-more {
  margin-top: 6px;
  color: var(--t3);
  font-size: 12px;
}
@media (prefers-reduced-motion: reduce) {
  .lrail-row {
    transition: none;
  }
}

:root[data-theme='ink'] .lrail {
  border-left-style: dashed;
}
:root[data-theme='ink'] .lrail-h {
  font-family: var(--font-ink-label);
  letter-spacing: 0.14em;
}
:root[data-theme='ink'] .lrail-row,
:root[data-theme='ink'] .lrail-event .lrail-av,
:root[data-theme='ink'] .lrail-era .lrail-av {
  border-radius: 3px 6px 4px 7px / 6px 3px 7px 4px;
}
:root[data-theme='medieval'] .lrail {
  border-left: 1px solid color-mix(in srgb, var(--med-gold, var(--accent)) 55%, transparent);
}
:root[data-theme='medieval'] .lrail-h {
  font-family: var(--font-caps);
  color: var(--med-vermilion);
}
:root[data-theme='medieval'] .lrail-row {
  border-radius: var(--r-sm);
}
</style>
