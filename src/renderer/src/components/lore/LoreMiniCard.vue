<template>
  <!-- The card a lore chip blooms into: who / what the link points at, at a
       glance. Pointer-transparent and positioned beside its chip (flipping
       above near the bottom edge); the bloom grows out of the chip. -->
  <Teleport to="body">
    <div
      :id="id || undefined"
      class="lore-card"
      :class="['lore-card-' + target.kind, { 'lore-card-up': up }]"
      role="tooltip"
      :style="pos"
    >
      <template v-if="target.kind === 'person' && person">
        <div class="lore-card-head">
          <span class="lore-card-av" aria-hidden="true">
            <img v-if="avatarUrl" :src="avatarUrl" alt="" draggable="false" />
            <template v-else>{{ initialsOf(person.name) }}</template>
          </span>
          <span class="lore-card-id">
            <span class="lore-card-name">{{ person.name || t('personForm.unnamed') }}</span>
            <span v-if="lifespan" class="lore-card-sub">{{ lifespan }}</span>
          </span>
        </div>
        <div v-if="facts.length" class="lore-card-facts">
          <span v-for="f in facts" :key="f.icon" class="lore-card-fact">
            <UiIcon :name="f.icon" :size="12" />{{ f.text }}
          </span>
        </div>
        <div v-if="tags.length" class="lore-card-tags">
          <span
            v-for="tag in tags"
            :key="tag.id"
            class="lore-card-tag"
            :style="{ '--tc': tag.color || null }"
            >{{ defaultNameLabel(tag.label) }}</span
          >
        </div>
        <p v-if="blurb" class="lore-card-blurb">{{ blurb }}</p>
      </template>

      <template v-else-if="target.kind === 'event' && event">
        <div class="lore-card-head">
          <span class="lore-card-glyph" :style="{ '--lc': event.color || kind.color }">
            <UiIcon :name="event.icon || kind.icon" :size="16" />
          </span>
          <span class="lore-card-id">
            <span class="lore-card-name">{{ defaultNameLabel(event.title) }}</span>
            <span class="lore-card-sub">{{ eventWhen }}</span>
          </span>
        </div>
        <div v-if="event.place || event.person_ids?.length" class="lore-card-facts">
          <span v-if="event.place" class="lore-card-fact">
            <UiIcon name="map-pin" :size="12" />{{ event.place }}
          </span>
          <span v-if="event.person_ids?.length" class="lore-card-fact">
            <UiIcon name="users" :size="12" />{{
              t('lore.card.cast', { n: event.person_ids.length })
            }}
          </span>
        </div>
        <p v-if="blurb" class="lore-card-blurb">{{ blurb }}</p>
      </template>

      <template v-else-if="target.kind === 'era' && era">
        <div class="lore-card-head">
          <span class="lore-card-glyph" :style="{ '--lc': era.color || null }">
            <UiIcon :name="era.icon || 'diamond'" :size="16" />
          </span>
          <span class="lore-card-id">
            <span class="lore-card-name">{{ defaultNameLabel(era.name) }}</span>
            <span class="lore-card-sub">{{ eraSpan }}</span>
          </span>
        </div>
        <p v-if="blurb" class="lore-card-blurb">{{ blurb }}</p>
      </template>
    </div>
  </Teleport>
</template>

<script setup>
import { computed } from 'vue'
import { useMainStore } from '../../store/index.js'
import { useI18n } from '../../i18n'
import { api } from '../../api'
import { eventKind } from '../../../../shared/chronicle'
import { loreExcerpt } from '../../../../shared/lore'
import { defaultNameLabel } from '../../lib/dataLabels'
import { fmtDate, initialsOf } from '../profile/profileFormat'
import { useLoreDefs } from './useLore.js'
import UiIcon from '../ui/UiIcon.js'

const props = defineProps({
  target: { type: Object, required: true },
  /** The chip's DOMRect at open time. */
  anchor: { type: Object, default: null },
  id: { type: String, default: '' }
})
const store = useMainStore()
const { t } = useI18n()
const loreDefs = useLoreDefs()

const W = 268
const up = computed(() => {
  const a = props.anchor
  return !!a && a.bottom + 210 > window.innerHeight && a.top > 220
})
const pos = computed(() => {
  const a = props.anchor
  if (!a) return { display: 'none' }
  const left = Math.max(8, Math.min(window.innerWidth - W - 8, a.left + a.width / 2 - 36))
  // the bloom grows out of the chip: its origin sits on the chip's centre
  const ox = a.left + a.width / 2 - left
  return up.value
    ? { left: left + 'px', bottom: window.innerHeight - a.top + 8 + 'px', '--ox': ox + 'px' }
    : { left: left + 'px', top: a.bottom + 8 + 'px', '--ox': ox + 'px' }
})

const person = computed(() =>
  props.target.kind === 'person' ? store.persons.find((p) => p.id === props.target.id) : null
)
const event = computed(() =>
  props.target.kind === 'event' ? store.events.find((e) => e.id === props.target.id) : null
)
const era = computed(() =>
  props.target.kind === 'era' ? store.eras.find((e) => e.id === props.target.id) : null
)
const kind = computed(() => eventKind(event.value?.kind))

const avatarUrl = computed(() =>
  person.value?.primary_image ? api.getImageUrl(person.value.primary_image) || '' : ''
)
const span = (a, b, open) => {
  const from = fmtDate(a)
  const to = fmtDate(b)
  if (!from && !to) return ''
  if (from && !to) return open ? `${from} –` : from
  return `${from || '?'} – ${to}`
}
const lifespan = computed(() => {
  const p = person.value
  if (!p?.birth?.year && !p?.death?.year) return ''
  return `${fmtDate(p.birth) || '?'} – ${p.death?.year ? fmtDate(p.death) : t('personModal.present')}`
})
const eventWhen = computed(() => span(event.value?.date, event.value?.end, false))
const eraSpan = computed(() => span(era.value?.start, era.value?.end, true))

const facts = computed(() => {
  const p = person.value
  if (!p) return []
  return [
    p.occupation ? { icon: 'briefcase', text: p.occupation } : null,
    p.location ? { icon: 'map-pin', text: p.location } : null
  ].filter(Boolean)
})
const tags = computed(() =>
  person.value ? (store.tagsOf.get(person.value.id) || []).slice(0, 3) : []
)

// A taste of their own story: their first lore page, else the bio / description.
const blurb = computed(() => {
  if (props.target.kind === 'person') {
    const vals = store.fieldValuesOf.get(props.target.id)
    for (const d of loreDefs.value) {
      const v = vals?.get(d.id)?.value
      if (typeof v === 'string' && v) return loreExcerpt(v, 150)
    }
    return person.value?.bio ? loreExcerpt(person.value.bio, 150) : ''
  }
  const desc = (event.value || era.value)?.description
  return desc ? loreExcerpt(desc, 150) : ''
})
</script>
