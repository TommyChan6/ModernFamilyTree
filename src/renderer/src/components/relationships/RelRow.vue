<template>
  <div
    class="rv-rowwrap"
    role="listitem"
    :data-rel-id="rel.id"
    :aria-setsize="setsize"
    :aria-posinset="pos"
    :class="{ issue: issues.length, expanded, 'rv-animate': animate }"
    :style="rowStyle"
  >
    <!-- Mouse shortcut: the Edit button in the actions cell is the keyboard path. -->
    <div class="rv-row" @click="emit('toggle', rel)" @keydown.enter.self="emit('toggle', rel)">
      <!-- From person -->
      <button
        type="button"
        class="rv-person"
        :disabled="!a"
        :data-person-id="a?.id"
        :title="a ? t('relsView.viewPerson', { name: a.name }) : ''"
        @click.stop="a && store.selectPerson(a.id)"
      >
        <!-- photo avatars go through the thumbnail cache; the rest stay plain DOM -->
        <RelAvatar v-if="a?.primary_image" :person="a" />
        <div v-else class="rv-avatar" :style="{ background: avatarGradient(a?.gender, a?.id) }">
          <svg class="rv-avatar-icon" viewBox="0 0 24 24" aria-hidden="true">
            <path :d="PERSON_ICON_PATH" transform="translate(-5.28 -2.16) scale(1.44)" />
          </svg>
        </div>
        <div class="rv-pinfo">
          <div class="rv-pname" :class="{ unknown: !a }">
            {{ a?.name || t('relsView.unknown') }}
          </div>
          <div class="rv-psub">
            {{ roleLabel(rel.type, 'a')
            }}<template v-if="a?.birth?.year">
              · {{ t('personForm.bornAbbr', { year: a.birth.year }) }}</template
            >
          </div>
        </div>
      </button>

      <!-- Connector -->
      <div class="rv-connector">
        <div class="rv-conn-head">
          <button
            type="button"
            class="rv-conn-pill"
            :class="{ toggleable: rel.type === 'spouse' }"
            :title="rel.type === 'spouse' ? t('relsView.toggleMarried') : ''"
            @click.stop="emit('pill', row())"
          >
            <span v-if="glyph" class="rv-glyph" aria-hidden="true">{{ glyph }}</span
            >{{ connLabel(rel) }}
          </button>
          <!-- where the bond is documented + how sure (sources/) -->
          <span class="rv-cite" :class="{ has: cited }" @click.stop>
            <CitationChips :ids="rel.source_ids || []" :confidence="rel.confidence ?? null" />
            <CiteControl
              v-if="!store.readOnly"
              :source-ids="rel.source_ids || []"
              :confidence="rel.confidence ?? null"
              :label="connLabel(rel)"
              @update="store.citeRelationship(rel.id, $event)"
            />
          </span>
        </div>
        <div
          class="rv-track-wrap"
          aria-hidden="true"
          :class="[rel.type, { divorced: rel.status === 'divorced', unsure }]"
        >
          <!-- 红线: the red thread of fate, knotted (or cut, once ended) -->
          <svg
            v-if="inkThread(rel)"
            class="rv-thread"
            :class="{ oneway: directed }"
            viewBox="0 0 190 14"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <template v-if="rel.status === 'divorced' || rel.ended">
              <path class="rv-thread-line" d="M3 7C25 3 50 11 82 7" />
              <path class="rv-thread-line" d="M108 7C140 3 165 11 187 7" />
              <path class="rv-thread-fray" d="M82 7l5-3M82 7l6 1M108 7l-5 3M108 7l-6-1" />
            </template>
            <template v-else>
              <path class="rv-thread-line" d="M3 7C35 2 62 12 95 7S155 2 187 7" />
              <path class="rv-thread-knot" d="M95 7c-5-7-12-3-7 1s7-1 7-1 1 5 7 1-2-8-7-1" />
            </template>
          </svg>
          <template v-else-if="rel.type === 'spouse'">
            <span class="rv-dot rv-dot-left"></span>
            <template v-if="rel.status === 'divorced'">
              <span class="rv-track rv-track-top rv-seg-left"></span>
              <span class="rv-track rv-track-top rv-seg-right"></span>
              <span class="rv-track rv-track-bottom rv-seg-left"></span>
              <span class="rv-track rv-track-bottom rv-seg-right"></span>
              <span class="rv-cut rv-cut-1"></span>
              <span class="rv-cut rv-cut-2"></span>
            </template>
            <template v-else>
              <span class="rv-track rv-track-top"></span>
              <span class="rv-track rv-track-bottom"></span>
            </template>
            <span class="rv-dot rv-dot-right"></span>
          </template>
          <template v-else>
            <span class="rv-dot rv-dot-left"></span>
            <span class="rv-track" :class="{ dashed: isDashed(rel.type) }"></span>
            <span v-if="directed" class="rv-arrow"></span>
            <span v-else class="rv-dot rv-dot-right"></span>
          </template>
        </div>
      </div>

      <!-- To person -->
      <button
        type="button"
        class="rv-person"
        :disabled="!b"
        :data-person-id="b?.id"
        :title="b ? t('relsView.viewPerson', { name: b.name }) : ''"
        @click.stop="b && store.selectPerson(b.id)"
      >
        <!-- photo avatars go through the thumbnail cache; the rest stay plain DOM -->
        <RelAvatar v-if="b?.primary_image" :person="b" />
        <div v-else class="rv-avatar" :style="{ background: avatarGradient(b?.gender, b?.id) }">
          <svg class="rv-avatar-icon" viewBox="0 0 24 24" aria-hidden="true">
            <path :d="PERSON_ICON_PATH" transform="translate(-5.28 -2.16) scale(1.44)" />
          </svg>
        </div>
        <div class="rv-pinfo">
          <div class="rv-pname" :class="{ unknown: !b }">
            {{ b?.name || t('relsView.unknown') }}
          </div>
          <div class="rv-psub">
            {{ roleLabel(rel.type, 'b')
            }}<template v-if="b?.birth?.year">
              · {{ t('personForm.bornAbbr', { year: b.birth.year }) }}</template
            >
          </div>
        </div>
      </button>

      <!-- Since (inline editable) -->
      <div class="rv-since" @click.stop>
        <input
          type="number"
          class="rv-since-input"
          :value="rel.formed?.year || ''"
          :aria-label="t('relsView.sinceYear')"
          placeholder="—"
          min="1"
          max="2200"
          :title="t('relsView.formedHint')"
          @change="emit('since', row(), $event.target.value)"
        />
      </div>

      <!-- Actions -->
      <div class="rv-actions" @click.stop>
        <span v-if="issues.length" class="rv-warn" :title="issues.join('\n')">
          <UiIcon name="triangle-alert" :size="16" :label="t('relsView.issues')" />
          <span class="sr-only">{{ issues.join('. ') }}</span>
        </span>
        <button
          v-if="directed"
          type="button"
          class="rv-action-btn"
          :title="t('relsView.swapDirection')"
          :aria-label="t('relsView.swapDirection')"
          @click="emit('swap', row())"
        >
          <UiIcon name="arrow-left-right" :size="14" />
        </button>
        <button
          type="button"
          class="rv-action-btn"
          :title="t('personModal.edit')"
          :aria-label="t('relsView.editRel')"
          @click="emit('edit', rel)"
        >
          <UiIcon name="pencil" :size="14" />
        </button>
        <button
          type="button"
          class="rv-action-btn rv-action-del"
          :title="t('dialog.delete')"
          :aria-label="t('relsView.deleteRel')"
          @click="emit('remove', row())"
        >
          <UiIcon name="trash-2" :size="14" />
        </button>
      </div>
    </div>

    <!-- Inline row editor (content slotted in by the view) -->
    <Transition name="rv-fade">
      <div v-if="expanded" class="rv-editor-slot"><slot /></div>
    </Transition>
  </div>
</template>

<script setup>
// One row of the virtualized Relationships table.
//
// A component of its own so a window shift (scrolling past a row boundary)
// only mounts the entering row and unmounts the leaving one: every prop here
// is a primitive or a stable store object, so rows that stay in the window
// are skipped by Vue and their DOM — inline style included — is untouched,
// which keeps the browser from re-styling the whole window every frame.
import { computed } from 'vue'
import { useMainStore } from '../../store/index.js'
import { useI18n } from '../../i18n'
import UiIcon from '../ui/UiIcon.js'
import RelAvatar from './RelAvatar.vue'
import { PERSON_ICON_PATH, useRelDisplay } from './relDisplay.js'
import CitationChips from '../sources/CitationChips.vue'
import CiteControl from '../sources/CiteControl.vue'
import { isUncertain } from '../../../../shared/sources'

const props = defineProps({
  rel: { type: Object, required: true },
  a: { type: Object, default: null },
  b: { type: Object, default: null },
  issues: { type: Array, required: true },
  /** Top offset inside the row body, px. */
  y: { type: Number, required: true },
  /** 1-based position in the filtered list (aria-posinset). */
  pos: { type: Number, required: true },
  setsize: { type: Number, required: true },
  expanded: { type: Boolean, default: false },
  animate: { type: Boolean, default: false },
  /** Entrance stagger slot; only meaningful while `animate` is on. */
  stagger: { type: Number, default: 0 }
})
const emit = defineEmits(['toggle', 'pill', 'since', 'swap', 'edit', 'remove'])

const store = useMainStore()
const { t } = useI18n()
const { avatarGradient, meta, inkThread, relGlyph, isDirected, isDashed, connLabel, roleLabel } =
  useRelDisplay()

// The handlers in the view take the row shape it builds ({ rel, a, b }).
function row() {
  return { rel: props.rel, a: props.a, b: props.b }
}

const directed = computed(() => isDirected(props.rel.type))
// Citations + confidence (sources.ts): an uncertain bond's track runs dotted.
const unsure = computed(() => isUncertain(props.rel.confidence))
const cited = computed(() => !!props.rel.source_ids?.length || unsure.value)
const glyph = computed(() => relGlyph(props.rel.type))
const color = computed(() => meta(props.rel.type).color)
// `--i` is only written while the entrance stagger plays: it is inherited by
// every element in the row, so changing it re-styles the whole row.
const rowStyle = computed(() =>
  props.animate
    ? { transform: `translateY(${props.y}px)`, '--i': props.stagger, '--rel-c': color.value }
    : { transform: `translateY(${props.y}px)`, '--rel-c': color.value }
)
</script>

<style scoped>
.rv-rowwrap {
  position: absolute;
  left: 0;
  right: 0;
  top: 0;
  border-bottom: 1px solid var(--border);
  transition:
    background 0.15s,
    box-shadow 0.2s;
  background: var(--surface);
  /* each row lays out and paints on its own — a row entering or leaving the
     window never dirties its neighbours */
  contain: layout style;
}
.rv-rowwrap.rv-animate {
  animation: rv-row-in 0.4s cubic-bezier(0.22, 1, 0.36, 1) backwards;
  animation-delay: calc(min(var(--i, 0), 20) * 0.022s);
}
@keyframes rv-row-in {
  from {
    opacity: 0;
  }
}
.rv-rowwrap.issue {
  box-shadow: inset 3px 0 0 var(--warning);
}
.rv-rowwrap.expanded {
  background: color-mix(in srgb, var(--elevated) 55%, transparent);
  z-index: 2;
}

.rv-row {
  display: grid;
  grid-template-columns: var(--grid);
  align-items: center;
  height: 56px;
  cursor: pointer;
  transition: background 0.14s;
}
.rv-row:hover {
  background: var(--hover);
}

/* Person cell */
.rv-person {
  display: flex;
  align-items: center;
  gap: 10px;
  border: none;
  background: transparent;
  font-family: var(--font);
  text-align: left;
  padding: 8px 14px;
  min-width: 0;
  cursor: pointer;
  border-radius: 8px;
}
.rv-person:disabled {
  cursor: default;
}
.rv-person:not(:disabled):hover .rv-pname {
  color: var(--accent-text);
}
.rv-person:not(:disabled):hover .rv-avatar {
  transform: scale(1.1);
}
.rv-avatar {
  width: 32px;
  height: 32px;
  border-radius: 50%;
  flex-shrink: 0;
  overflow: hidden;
  transition: transform 0.22s cubic-bezier(0.34, 1.4, 0.5, 1);
}
.rv-avatar-icon {
  width: 100%;
  height: 100%;
  display: block;
  overflow: visible;
  fill: rgba(255, 255, 255, 0.92);
}
.rv-pinfo {
  min-width: 0;
}
.rv-pname {
  font-size: 13px;
  font-weight: 600;
  color: var(--t1);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  transition: color 0.13s;
}
.rv-pname.unknown {
  color: var(--t3);
  font-style: italic;
}
.rv-psub {
  font-size: 11.5px;
  color: var(--t3);
  margin-top: 1px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* Connector cell */
.rv-connector {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: 0 14px;
  min-width: 0;
}
.rv-conn-pill {
  border: none;
  font-family: var(--font);
  font-size: 11px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.5px;
  /* the type colour is user data: pull it toward the text colour so the label stays readable */
  color: color-mix(in srgb, var(--rel-c) 40%, var(--t1));
  background: color-mix(in srgb, var(--rel-c) 13%, transparent);
  padding: 2px 9px;
  border-radius: 20px;
  cursor: default;
  line-height: 1.5;
  transition:
    background 0.15s,
    transform 0.15s;
}
.rv-conn-pill.toggleable {
  cursor: pointer;
}
.rv-conn-pill.toggleable:hover {
  background: color-mix(in srgb, var(--rel-c) 26%, transparent);
  transform: scale(1.06);
}
.rv-track-wrap {
  position: relative;
  width: 100%;
  max-width: 190px;
  height: 12px;
}

.rv-dot {
  position: absolute;
  top: 2px;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--rel-c);
  box-shadow: 0 0 6px color-mix(in srgb, var(--rel-c) 55%, transparent);
}
.rv-dot-left {
  left: 0;
}
.rv-dot-right {
  right: 0;
}

.rv-track {
  position: absolute;
  left: 7px;
  right: 12px;
  top: 5px;
  height: 2px;
  background: var(--rel-c);
  border-radius: 2px;
  transition: box-shadow 0.2s;
}
.rv-track.dashed {
  background: repeating-linear-gradient(90deg, var(--rel-c) 0 6px, transparent 6px 11px);
}
/* Uncertain bond: round dots, never the ended / adopted dash. */
.rv-track-wrap.unsure .rv-track {
  height: 3px;
  top: 4.5px;
  background: radial-gradient(circle, var(--rel-c) 1.3px, transparent 1.6px) 0 50% / 6px 3px
    repeat-x;
  box-shadow: none;
}
.rv-conn-head {
  display: flex;
  align-items: center;
  gap: 2px;
  max-width: 100%;
}
.rv-cite {
  display: inline-flex;
  align-items: center;
  gap: 2px;
}
.rv-cite :deep(.cc) {
  margin-left: 2px;
  vertical-align: middle;
}
/* An uncited, certain bond keeps a quiet row: the cite chip shows on hover. */
.rv-cite:not(.has) :deep(.ctl.none) {
  opacity: 0;
  transition: opacity var(--dur-fast) ease;
}
.rv-row:hover .rv-cite :deep(.ctl.none),
.rv-cite :deep(.ctl.none:focus-visible),
.rv-cite :deep(.ctl.open) {
  opacity: 1;
}
.rv-row:hover .rv-track {
  box-shadow: 0 0 8px color-mix(in srgb, var(--rel-c) 60%, transparent);
}
.rv-row:hover .rv-track.dashed {
  animation: rv-dash-flow 0.8s linear infinite;
  box-shadow: none;
}
@keyframes rv-dash-flow {
  to {
    background-position: 11px 0;
  }
}

.rv-arrow {
  position: absolute;
  right: 2px;
  top: 1px;
  width: 0;
  height: 0;
  border-left: 8px solid var(--rel-c);
  border-top: 5px solid transparent;
  border-bottom: 5px solid transparent;
  transition: transform 0.22s cubic-bezier(0.34, 1.4, 0.5, 1);
}
.rv-row:hover .rv-arrow {
  transform: translateX(2px);
}

/* Spouse: double line (genealogy marriage notation) */
.rv-track-wrap.spouse .rv-dot {
  top: 2px;
}
.rv-track-top {
  top: 2px !important;
  left: 7px;
  right: 7px;
}
.rv-track-bottom {
  top: 8px !important;
  left: 7px;
  right: 7px;
}
/* Divorced: double line broken by two red slashes */
.rv-seg-left {
  right: calc(50% + 13px) !important;
}
.rv-seg-right {
  left: calc(50% + 13px) !important;
}
.rv-cut {
  position: absolute;
  top: -2px;
  left: 50%;
  width: 2px;
  height: 16px;
  border-radius: 2px;
  background: var(--danger);
}
.rv-cut-1 {
  transform: translateX(-9px) rotate(26deg);
}
.rv-cut-2 {
  transform: translateX(-1px) rotate(26deg);
}
.rv-track-wrap.divorced .rv-track,
.rv-track-wrap.divorced .rv-dot {
  opacity: 0.55;
}

/* Since cell */
.rv-since {
  padding: 0 8px;
}
.rv-since-input {
  width: 60px;
  height: 28px;
  padding: 0 7px;
  font-size: 12.5px;
  font-weight: 600;
  color: var(--t2);
  background: transparent;
  border: 1px solid transparent;
  border-radius: 7px;
  text-align: center;
  transition:
    border-color 0.15s,
    background 0.15s,
    color 0.15s;
  appearance: textfield;
  -moz-appearance: textfield;
}
.rv-since-input::-webkit-outer-spin-button,
.rv-since-input::-webkit-inner-spin-button {
  -webkit-appearance: none;
  margin: 0;
}
.rv-row:hover .rv-since-input {
  border-color: var(--border);
  background: var(--elevated);
}
.rv-since-input:focus {
  border-color: var(--accent);
  background: var(--elevated);
  color: var(--t1);
  box-shadow: none;
}
.rv-since-input:focus-visible {
  outline: 2px solid var(--focus-color);
  outline-offset: 1px;
}

/* Actions cell */
.rv-actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 3px;
  padding: 0 12px;
}
.rv-warn {
  display: inline-flex;
  color: var(--warning);
  margin-right: auto;
  cursor: help;
  animation: rv-warn-pulse 2.4s ease-in-out infinite;
}
@keyframes rv-warn-pulse {
  0%,
  100% {
    opacity: 1;
  }
  50% {
    opacity: 0.45;
  }
}
.rv-action-btn {
  width: var(--ctl-sm);
  height: var(--ctl-sm);
  min-width: 24px;
  min-height: 24px;
  padding: 0;
  border: none;
  border-radius: 7px;
  background: transparent;
  color: var(--t3);
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  opacity: 0;
  transform: translateY(2px);
  transition:
    opacity 0.16s,
    transform 0.16s,
    background 0.13s,
    color 0.13s;
}
.rv-row:hover .rv-action-btn,
.rv-row:focus-within .rv-action-btn {
  opacity: 1;
  transform: translateY(0);
}
.rv-action-btn:nth-of-type(2) {
  transition-delay: 0.02s;
}
.rv-action-btn:nth-of-type(3) {
  transition-delay: 0.04s;
}
.rv-action-btn:hover {
  background: var(--hover);
  color: var(--t1);
}
.rv-action-del:hover {
  background: rgba(var(--danger-rgb), 0.14);
  color: var(--danger-text);
}

/* The inline editor fades in under its row. */
.rv-fade-enter-active,
.rv-fade-leave-active {
  transition:
    opacity 0.2s ease,
    transform 0.2s ease;
}
.rv-fade-enter-from,
.rv-fade-leave-to {
  opacity: 0;
  transform: translateY(3px);
}

/* ── 水墨 ink theme: rows on paper, each bond a brush stroke in its pigment,
   romantic bonds the red thread of fate (红线), knotted — or cut. ── */
:root[data-theme='ink'] .rv-rowwrap {
  background: transparent;
  border-bottom-color: rgba(48, 36, 20, 0.1);
}
:root[data-theme='ink'] .rv-rowwrap.issue {
  box-shadow: inset 3px 0 0 var(--ink-ochre);
}
:root[data-theme='ink'] .rv-rowwrap.expanded {
  background: rgba(214, 199, 166, 0.28);
}
/* hover: a wash of ink blooms across the row */
:root[data-theme='ink'] .rv-row {
  background: radial-gradient(closest-side, rgba(40, 30, 18, 0.075), transparent) center / 0% 0%
    no-repeat;
  transition: background-size 0.6s var(--ease-out);
}
:root[data-theme='ink'] .rv-row:hover {
  background-size: 130% 320%;
}
:root[data-theme='ink'] .rv-avatar {
  box-shadow:
    0 0 0 2px var(--surface),
    0 0 0 3px rgba(48, 36, 20, 0.18);
}
:root[data-theme='ink'] .rv-avatar-icon {
  fill: rgba(251, 244, 230, 0.88);
}
:root[data-theme='ink'] .rv-pname {
  font-family: var(--font-brush);
  font-size: 16px;
  font-weight: 400;
  letter-spacing: 0.01em;
}

/* the pill: the type's character in a tiny seal, then its name */
:root[data-theme='ink'] .rv-conn-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  background: transparent;
  font-family: var(--font-ink-label);
  font-size: 12.5px;
  font-weight: 600;
  font-variant: small-caps;
  text-transform: lowercase;
  letter-spacing: 0.1em;
  padding: 0 6px 0 0;
  border-radius: 2px;
}
:root[data-theme='ink'] .rv-conn-pill.toggleable:hover {
  background: color-mix(in srgb, var(--rel-c) 10%, transparent);
}
.rv-glyph {
  display: inline-grid;
  place-items: center;
  width: 17px;
  height: 17px;
  font-family: var(--font-brush);
  font-size: 13px;
  font-variant: normal;
  line-height: 1;
  letter-spacing: 0;
  color: #fbf4e6;
  background: var(--rel-c);
  border-radius: 2px 3px 2px 4px;
  box-shadow: inset 0 0 0 1px rgba(251, 244, 230, 0.35);
  transform: rotate(-4deg);
  transition: transform 0.4s var(--ease-spring);
}
.rv-row:hover .rv-glyph {
  transform: rotate(0deg) scale(1.1);
}

/* bonds are brush strokes: tapered, dry at the tail */
:root[data-theme='ink'] .rv-track {
  top: 2px;
  height: 8px;
  border-radius: 0;
  -webkit-mask: var(--ink-underline) center / 100% 100% no-repeat;
  mask: var(--ink-underline) center / 100% 100% no-repeat;
}
:root[data-theme='ink'] .rv-track.dashed {
  background: var(--rel-c);
  -webkit-mask:
    var(--ink-underline) center / 100% 100% no-repeat,
    repeating-linear-gradient(90deg, #000 0 10px, transparent 10px 15px);
  -webkit-mask-composite: source-in;
  mask:
    var(--ink-underline) center / 100% 100% no-repeat,
    repeating-linear-gradient(90deg, #000 0 10px, transparent 10px 15px);
  mask-composite: intersect;
}
:root[data-theme='ink'] .rv-row:hover .rv-track,
:root[data-theme='ink'] .rv-row:hover .rv-track.dashed {
  box-shadow: none;
  animation: none;
}
:root[data-theme='ink'] .rv-rowwrap.rv-animate .rv-track {
  animation: rv-ink-write 0.7s var(--ease-out) backwards;
  animation-delay: calc(0.1s + min(var(--i, 0), 20) * 0.03s);
}
@keyframes rv-ink-write {
  from {
    clip-path: inset(0 100% 0 0);
  }
  to {
    clip-path: inset(0 0 0 0);
  }
}
:root[data-theme='ink'] .rv-dot {
  box-shadow: none;
  border-radius: 46% 54% 40% 60% / 55% 42% 58% 45%;
}
:root[data-theme='ink'] .rv-arrow {
  border-left-width: 9px;
}
:root[data-theme='ink'] .rv-cut {
  background: var(--accent);
}

/* 红线 — the red thread of fate */
.rv-thread {
  position: absolute;
  inset: -1px 0 0;
  width: 100%;
  height: 14px;
  overflow: visible;
  fill: none;
  stroke: var(--rel-c);
  stroke-linecap: round;
  stroke-linejoin: round;
}
.rv-thread.oneway {
  -webkit-mask: linear-gradient(90deg, #000 55%, rgba(0, 0, 0, 0.3));
  mask: linear-gradient(90deg, #000 55%, rgba(0, 0, 0, 0.3));
}
.rv-thread-line {
  stroke-width: 1.3px;
  vector-effect: non-scaling-stroke;
  stroke-dasharray: 260;
  stroke-dashoffset: 0;
  animation: rv-thread-draw 1.1s var(--ease-out) backwards;
}
.rv-thread-knot {
  stroke-width: 1.5px;
  vector-effect: non-scaling-stroke;
  transform-box: fill-box;
  transform-origin: center;
  animation: rv-thread-knot 0.6s 0.7s var(--ease-spring) backwards;
}
.rv-thread-fray {
  stroke-width: 1px;
  vector-effect: non-scaling-stroke;
  opacity: 0.8;
}
.rv-row:hover .rv-thread-knot {
  animation: rv-thread-tug 0.7s var(--ease-spring);
}
@keyframes rv-thread-draw {
  from {
    stroke-dashoffset: 260;
  }
}
@keyframes rv-thread-knot {
  from {
    transform: scale(0);
    opacity: 0;
  }
}
@keyframes rv-thread-tug {
  40% {
    transform: scale(1.35) rotate(-10deg);
  }
}

:root[data-theme='ink'] .rv-since-input {
  font-family: var(--font-ink-label);
  font-size: 13px;
  background: transparent;
  border-color: transparent;
  box-shadow: none;
}
:root[data-theme='ink'] .rv-row:hover .rv-since-input {
  background: rgba(255, 251, 240, 0.6);
  border-color: rgba(48, 36, 20, 0.18);
}
:root[data-theme='ink'] .rv-warn {
  color: var(--ink-ochre);
}
:root[data-theme='ink'] .rv-action-btn {
  border-radius: 3px;
}
@media (prefers-reduced-motion: reduce) {
  .rv-thread-line,
  .rv-thread-knot,
  .rv-row:hover .rv-thread-knot {
    animation: none;
  }
}
</style>
