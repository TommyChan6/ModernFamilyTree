<template>
  <!-- The profile's Lore section body (PersonModal owns the heading): every
       lore page the person has, read with editorial type; an invitation to
       write one; and "Mentioned in…" — the pages and chronicle entries that
       link here, each with the sentence that mentions them. -->
  <div class="plo">
    <article
      v-for="pg in lore.pages"
      :key="pg.def.id"
      class="plo-page ink-mount"
      :class="{ 'plo-long': isLong(pg), 'plo-open': openIds.has(pg.def.id) }"
    >
      <div v-if="lore.pages.length > 1 || !store.readOnly" class="plo-page-head">
        <span v-if="lore.pages.length > 1" class="plo-page-label">
          <UiIcon :name="pg.def.icon || 'book-open'" :size="13" />
          {{ fieldLabel(pg.def) }}
        </span>
        <span class="plo-spacer"></span>
        <button
          v-if="!store.readOnly"
          type="button"
          class="plo-edit"
          :title="t('lore.editHint', { label: fieldLabel(pg.def) })"
          @click="openEditor(pg.def, pg.value)"
        >
          <UiIcon name="pen-line" :size="13" />
          {{ t('lore.edit') }}
        </button>
      </div>
      <div class="plo-leaf">
        <div class="plo-body">
          <LoreRender :source="pg.value" drop-cap @navigate="onNavigate" />
        </div>
        <LoreRail class="plo-rail" :source="pg.value" :self-id="personId" @navigate="onNavigate" />
      </div>
      <button
        v-if="isLong(pg)"
        type="button"
        class="plo-more"
        :aria-expanded="openIds.has(pg.def.id)"
        @click="toggleOpen(pg.def.id)"
      >
        <UiIcon :name="openIds.has(pg.def.id) ? 'chevron-up' : 'chevron-down'" :size="14" />
        {{ openIds.has(pg.def.id) ? t('lore.less') : t('lore.more') }}
      </button>
    </article>

    <button
      v-if="!lore.pages.length && !store.readOnly"
      type="button"
      class="plo-invite"
      @click="openEditor(loreDefs[0] || null, '')"
    >
      <span class="plo-invite-ic" aria-hidden="true"><UiIcon name="feather" :size="16" /></span>
      <span class="plo-invite-text">
        <b>{{ t('lore.write') }}</b>
        <span>{{ t('lore.invite', { name: firstName }) }}</span>
      </span>
    </button>

    <div v-if="mentionRows.length" class="plo-mentions">
      <div class="plo-mentions-h">
        <UiIcon name="link-2" :size="13" />
        {{ t('lore.mentionedIn') }}
      </div>
      <ul class="plo-mlist">
        <li v-for="(m, i) in shownMentions" :key="m.key" :style="{ '--i': i }">
          <button type="button" class="plo-m" @click="openMention(m, $event)">
            <span
              class="plo-m-av"
              :class="'plo-m-' + m.from"
              :style="m.color ? { '--lc': m.color } : null"
              aria-hidden="true"
            >
              <img v-if="m.img" :src="m.img" alt="" draggable="false" />
              <UiIcon v-else-if="m.icon" :name="m.icon" :size="14" />
              <template v-else>{{ initialsOf(m.name) }}</template>
            </span>
            <span class="plo-m-text">
              <span class="plo-m-src">{{ m.title }}</span>
              <span v-if="m.ctx" class="plo-m-ctx"
                >{{ m.ctx.before }}<mark>{{ m.ctx.hit }}</mark
                >{{ m.ctx.after }}</span
              >
            </span>
          </button>
        </li>
      </ul>
      <button
        v-if="mentionRows.length > MENTION_CAP"
        type="button"
        class="plo-more plo-more-m"
        @click="allMentions = !allMentions"
      >
        {{
          allMentions
            ? t('lore.less')
            : t('lore.moreMentions', { n: mentionRows.length - MENTION_CAP })
        }}
      </button>
    </div>

    <LoreEditor
      v-if="editing"
      :value="editing.value"
      :title="editing.title"
      :subtitle="person?.name || ''"
      :self-id="personId"
      :saving="saving"
      @save="save"
      @close="editing = null"
    />
  </div>
</template>

<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { useMainStore } from '../../store/index.js'
import { useI18n } from '../../i18n'
import { api } from '../../api'
import { toast } from '../../lib/dialogs.js'
import { defaultNameLabel, fieldLabel } from '../../lib/dataLabels'
import { eventKind } from '../../../../shared/chronicle'
import { mentionContext, resolveRef } from '../../../../shared/lore'
import { initialsOf } from '../profile/profileFormat'
import { useLoreDefs, useLoreLookup, useProfileLore } from './useLore.js'
import { flipAvatarTo } from './loreFlip.js'
import UiIcon from '../ui/UiIcon.js'
import LoreRender from './LoreRender.vue'
import LoreEditor from './LoreEditor.vue'
import LoreRail from './LoreRail.vue'

const props = defineProps({
  personId: { type: String, required: true }
})
const emit = defineEmits(['navigate'])
const store = useMainStore()
const { t } = useI18n()

const lore = reactive(useProfileLore(() => props.personId))
const loreDefs = useLoreDefs()
const lookup = useLoreLookup()

const person = computed(() => lookup.value.person.get(props.personId) || null)
const firstName = computed(
  () => (person.value?.name || '').trim().split(/\s+/)[0] || t('personModal.them')
)

// ── Long pages fold, with "Continue reading" ────────────────────────────────
const openIds = ref(new Set())
const isLong = (pg) => pg.value.length > 2400
function toggleOpen(id) {
  const next = new Set(openIds.value)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  openIds.value = next
}
watch(
  () => props.personId,
  () => {
    openIds.value = new Set()
    allMentions.value = false
  }
)

// ── Mentioned in… ───────────────────────────────────────────────────────────
const MENTION_CAP = 6
const allMentions = ref(false)
const resolveName = (kind, id) => {
  const r = lookup.value[kind]?.get(id)
  return r ? (kind === 'event' ? r.title : r.name) : ''
}
const mentionRows = computed(() => {
  const me = props.personId
  const isHit = (ref) => {
    const hit = resolveRef(ref, lookup.value)
    return !!hit && hit.kind === 'person' && hit.id === me
  }
  const out = []
  for (const src of lore.mentions) {
    if (src.from === 'person') {
      const p = lookup.value.person.get(src.id)
      const def = store.fieldDefs.find((d) => d.id === src.fieldId)
      const value = store.fieldValuesOf.get(src.id)?.get(src.fieldId)?.value
      if (!p) continue
      out.push({
        key: 'p' + src.id + src.fieldId,
        from: 'person',
        id: src.id,
        name: p.name,
        img: p.primary_image ? api.getImageUrl(p.primary_image) || '' : '',
        title: t('lore.backlink.person', {
          name: p.name || t('personForm.unnamed'),
          page: def ? fieldLabel(def) : t('lore.defaultLabel')
        }),
        ctx: mentionContext(value, isHit, resolveName)
      })
    } else {
      const rec = (src.from === 'event' ? store.events : store.eras).find((e) => e.id === src.id)
      if (!rec) continue
      const k = src.from === 'event' ? eventKind(rec.kind) : null
      out.push({
        key: src.from + src.id,
        from: src.from,
        id: src.id,
        icon: rec.icon || k?.icon || 'diamond',
        color: rec.color || k?.color || '',
        title: t('lore.backlink.' + src.from, {
          name: defaultNameLabel(src.from === 'event' ? rec.title : rec.name)
        }),
        ctx: mentionContext(rec.description, isHit, resolveName)
      })
    }
  }
  return out
})
const shownMentions = computed(() =>
  allMentions.value ? mentionRows.value : mentionRows.value.slice(0, MENTION_CAP)
)

// ── Following links ─────────────────────────────────────────────────────────
function goToPerson(id, fromEl) {
  if (!id || id === props.personId) return
  flipAvatarTo(fromEl, () =>
    document.querySelector(`[data-lore-avatar="${CSS.escape(id)}"] .pv-card-inner`)
  )
  emit('navigate', id)
}
function onNavigate(target, el) {
  if (target.kind === 'person') goToPerson(target.id, el)
  else if (target.kind === 'event') store.openEventEditor({ id: target.id })
  else store.openEraEditor({ id: target.id })
}
function openMention(m, e) {
  if (m.from === 'person') goToPerson(m.id, e.currentTarget.querySelector('.plo-m-av'))
  else if (m.from === 'event') store.openEventEditor({ id: m.id })
  else store.openEraEditor({ id: m.id })
}

// ── Writing ─────────────────────────────────────────────────────────────────
const editing = ref(null) // { defId | null, value, title }
const saving = ref(false)
function openEditor(def, value) {
  if (store.readOnly) return
  editing.value = {
    defId: def?.id || null,
    value: value || '',
    title: def ? fieldLabel(def) : t('lore.defaultLabel')
  }
}
async function save(text) {
  const ed = editing.value
  if (!ed || saving.value) return
  const value = text.trim() ? text : null
  saving.value = true
  let res = { success: true }
  try {
    if (ed.defId) {
      res = value
        ? await store.setFieldValues(props.personId, [{ field_id: ed.defId, value }])
        : await store.setFieldValues(props.personId, [], [ed.defId])
    } else if (value) {
      // The project's first lore page: the trait and this value in one undo step.
      res = await store.createFieldDef({
        type: 'markdown',
        label: t('lore.defaultLabel'),
        icon: 'book-open',
        personId: props.personId,
        value
      })
    }
  } finally {
    saving.value = false
  }
  if (res && res.success === false) {
    toast(res.error || t('lore.saveFailed'), { tone: 'danger' })
    return
  }
  editing.value = null
}
</script>

<style scoped>
.plo {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.plo-page {
  position: relative;
  padding: 20px 26px 22px;
  border-radius: 18px;
  border: 1px solid var(--border);
  background: var(--glass-strong);
  container-type: inline-size;
}
/* Narrow: the text alone (the chips carry the links). Wide: the 65ch measure
   on the left and a quiet margin rail of what the page links to. */
.plo-rail {
  display: none;
}
@container (min-width: 780px) {
  .plo-leaf {
    display: grid;
    /* the text keeps its own 65ch measure (lore.css, in the page's serif) */
    grid-template-columns: minmax(0, 1fr) minmax(180px, 230px);
    column-gap: 36px;
  }
  .plo-rail {
    display: block;
  }
}
.plo-page-head {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: -6px -10px 8px 0;
}
.plo-page-label {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--t2);
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}
.plo-spacer {
  flex: 1;
}
.plo-edit {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: var(--ctl-sm, 28px);
  padding: 0 10px;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: transparent;
  color: var(--t2);
  font-family: var(--font);
  font-size: 12px;
  cursor: pointer;
  transition:
    color var(--dur) ease,
    border-color var(--dur) ease,
    background-color var(--dur) ease;
}
.plo-edit:hover {
  color: var(--t1);
  border-color: color-mix(in srgb, var(--pa, var(--accent)) 55%, transparent);
  background: color-mix(in srgb, var(--pa, var(--accent)) 10%, transparent);
}

/* long pages fold under a fade until "Continue reading" */
.plo-long:not(.plo-open) .plo-body {
  max-height: 560px;
  overflow: hidden;
  -webkit-mask: linear-gradient(180deg, #000 70%, transparent);
  mask: linear-gradient(180deg, #000 70%, transparent);
}
.plo-more {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  margin-top: 10px;
  padding: 4px 2px;
  border: 0;
  background: none;
  color: var(--accent-text);
  font-family: var(--font);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}

.plo-invite {
  display: flex;
  align-items: center;
  gap: 14px;
  width: 100%;
  max-width: 65ch;
  padding: 14px 16px;
  border-radius: 16px;
  border: 1px dashed color-mix(in srgb, var(--pa, var(--accent)) 45%, var(--border));
  background: transparent;
  color: var(--t1);
  font-family: var(--font);
  text-align: left;
  cursor: pointer;
  transition:
    background-color var(--dur) ease,
    border-color var(--dur) ease;
}
.plo-invite:hover {
  border-style: solid;
  background: color-mix(in srgb, var(--pa, var(--accent)) 8%, transparent);
}
.plo-invite-ic {
  display: grid;
  place-items: center;
  flex-shrink: 0;
  width: 36px;
  height: 36px;
  border-radius: 50%;
  color: color-mix(in srgb, var(--pa, var(--accent)) 75%, var(--t1));
  background: color-mix(in srgb, var(--pa, var(--accent)) 16%, transparent);
}
.plo-invite-text {
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: 13px;
}
.plo-invite-text span {
  color: var(--t2);
}

/* Mentioned in… */
.plo-mentions-h {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-bottom: 8px;
  color: var(--t2);
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}
.plo-mlist {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
  gap: 8px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.plo-mlist li {
  animation: plo-in 0.45s var(--ease-out) calc(var(--i, 0) * 0.05s) backwards;
}
@keyframes plo-in {
  from {
    opacity: 0;
    transform: translateY(8px);
  }
}
.plo-m {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  width: 100%;
  height: 100%;
  padding: 10px 12px;
  border-radius: 14px;
  border: 1px solid var(--border);
  background: var(--glass-strong);
  color: var(--t1);
  font-family: var(--font);
  text-align: left;
  cursor: pointer;
  transition:
    transform var(--dur) var(--ease-spring),
    border-color var(--dur) ease;
}
.plo-m:hover {
  transform: translateY(-2px);
  border-color: color-mix(in srgb, var(--pa, var(--accent)) 50%, var(--border));
}
.plo-m-av {
  --lc: var(--pa, var(--accent));
  display: grid;
  place-items: center;
  flex-shrink: 0;
  width: 32px;
  height: 32px;
  border-radius: 50%;
  overflow: hidden;
  color: var(--t1);
  background: color-mix(in srgb, var(--lc) 30%, var(--elevated));
  font-size: 11.5px;
  font-weight: 750;
}
.plo-m-event,
.plo-m-era {
  border-radius: 9px;
  color: var(--lc);
  background: color-mix(in srgb, var(--lc) 16%, var(--elevated));
}
.plo-m-av img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.plo-m-text {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
}
.plo-m-src {
  font-size: 13px;
  font-weight: 650;
}
.plo-m-ctx {
  color: var(--t2);
  font-family: var(--font-ink-serif);
  font-size: 13.5px;
  line-height: 1.45;
}
.plo-m-ctx mark {
  padding: 0 2px;
  border-radius: 3px;
  background: color-mix(in srgb, var(--pa, var(--accent)) 22%, transparent);
  color: var(--t1);
  font-weight: 600;
}

@media (prefers-reduced-motion: reduce) {
  .plo-mlist li {
    animation: none;
  }
  .plo-m {
    transition: none;
  }
}

/* 水墨 ink: the page is a mounted sheet of paper (ink.css .ink-mount) */
:root[data-theme='ink'] .plo-page {
  border-radius: 3px;
  background: var(--surface);
}
:root[data-theme='ink'] .plo-m,
:root[data-theme='ink'] .plo-invite {
  border-radius: 3px 6px 4px 7px / 6px 3px 7px 4px;
}
:root[data-theme='ink'] .plo-page-label,
:root[data-theme='ink'] .plo-mentions-h {
  font-family: var(--font-ink-label);
  letter-spacing: 0.14em;
}
/* Medieval: a vellum leaf in a gilt frame (medieval.css .ink-mount) */
:root[data-theme='medieval'] .plo-page {
  border-radius: var(--r-md);
  background: var(--surface);
}
:root[data-theme='medieval'] .plo-mentions-h,
:root[data-theme='medieval'] .plo-page-label {
  font-family: var(--font-caps);
  color: var(--med-vermilion);
}
:root[data-theme='medieval'] .plo-m {
  border-radius: var(--r-sm);
}
</style>
