<template>
  <div class="scene-tabs" @wheel.stop @contextmenu="onStripMenu">
    <span class="st-label">{{ label || t('scenes.label') }}</span>
    <div class="st-chips" role="group" :aria-label="label || t('scenes.label')">
      <TransitionGroup name="stpill">
        <div
          v-for="s in scenes"
          :key="s.id"
          class="st-chip"
          :class="{ active: s.id === activeId }"
          :data-scene-id="s.id"
        >
          <input
            v-if="renamingId === s.id"
            ref="renameRef"
            v-model="renameValue"
            class="st-rename"
            :aria-label="t('a11y.scenes.rename')"
            @keydown.enter="confirmRename"
            @keydown.escape="renamingId = null"
            @blur="confirmRename"
            @click.stop
          />
          <button
            v-else
            type="button"
            class="st-main"
            :aria-current="s.id === activeId ? 'true' : undefined"
            aria-keyshortcuts="F2"
            :title="tooltip ? tooltip(s) : defaultNameLabel(s.name)"
            @click="onChipClick(s)"
            @dblclick="startRename(s)"
            @keydown.f2.prevent="startRename(s)"
          >
            <span class="st-name">{{ defaultNameLabel(s.name) }}</span>
            <span v-if="$slots.badge" class="st-badge"><slot name="badge" :scene="s"></slot></span>
          </button>
          <button
            v-if="scenes.length > 1 && renamingId !== s.id"
            type="button"
            class="st-x"
            :title="deleteLabel"
            :aria-label="`${deleteLabel}: ${defaultNameLabel(s.name)}`"
            @click.stop="$emit('remove', s)"
          >
            <UiIcon name="x" :size="12" :stroke="2.4" />
          </button>
        </div>
      </TransitionGroup>
      <button
        type="button"
        class="st-add"
        :title="addLabel"
        :aria-label="addLabel"
        @click="$emit('create')"
      >
        <UiIcon name="plus" :size="14" />
      </button>
      <button
        v-if="activeId"
        type="button"
        class="st-add"
        :title="duplicateLabel"
        :aria-label="duplicateLabel"
        @click="$emit('duplicate')"
      >
        <UiIcon name="copy" :size="14" />
      </button>
    </div>
    <span v-if="hint" class="st-hint">{{ hint }}</span>
  </div>
</template>

<script setup>
import { ref, nextTick, computed } from 'vue'
import UiIcon from './ui/UiIcon.js'
import { useI18n } from '../i18n'
import { defaultNameLabel } from '../lib/dataLabels'
import { openContextMenu } from '../lib/contextMenu'
import { docsEntry } from '../lib/menus'
import { promptDialog } from '../lib/dialogs.js'

// The shared Scene tab strip: lists ONE view's scenes, marks the active one,
// and offers switch / new / rename (dblclick) / duplicate / delete. Purely
// presentational — the owning view supplies the scenes and reacts to events,
// so each view keeps its own switch/transition behaviour.
const props = defineProps({
  scenes: { type: Array, required: true },
  activeId: { type: String, default: null },
  label: { type: String, default: '' },
  hint: { type: String, default: '' },
  tooltip: { type: Function, default: null },
  addTitle: { type: String, default: '' },
  duplicateTitle: { type: String, default: '' },
  deleteTitle: { type: String, default: '' }
})
const { t } = useI18n()
// Defaults resolve at render time so they follow the UI language.
const addLabel = computed(() => props.addTitle || t('scenes.add'))
const duplicateLabel = computed(() => props.duplicateTitle || t('scenes.duplicate'))
const deleteLabel = computed(() => props.deleteTitle || t('scenes.remove'))

const emit = defineEmits(['switch', 'create', 'duplicate', 'rename', 'remove'])

const renamingId = ref(null)
const renameValue = ref('')
const renameRef = ref(null)

function onChipClick(s) {
  if (renamingId.value) return
  emit('switch', s.id)
}

function startRename(s) {
  renamingId.value = s.id
  renameValue.value = s.name
  nextTick(() => {
    const el = Array.isArray(renameRef.value) ? renameRef.value[0] : renameRef.value
    el?.focus()
    el?.select()
  })
}

function confirmRename() {
  const id = renamingId.value
  renamingId.value = null
  if (id && renameValue.value.trim()) emit('rename', id, renameValue.value.trim())
}

// ── Right-click ──────────────────────────────────────────────────────────────
// A tab: open / rename / duplicate / delete (the owning view's own flows, via
// the same events the buttons emit). The strip's empty part: new scene.
function onStripMenu(e) {
  if (e.defaultPrevented || renamingId.value) return
  const el = e.target instanceof Element ? e.target : null
  if (!el || el.closest('input')) return
  const id = el.closest('[data-scene-id]')?.dataset.sceneId
  const s = id && props.scenes.find((x) => x.id === id)
  const isActive = s && s.id === props.activeId
  openContextMenu(
    e,
    s
      ? [
          {
            label: t('ctx.scene.open'),
            icon: 'arrow-up-right',
            disabled: isActive,
            run: () => emit('switch', s.id)
          },
          { label: t('ctx.scene.rename'), icon: 'pencil', kbd: 'F2', run: () => promptRename(s) },
          // The views duplicate their ACTIVE scene (with its unsaved working
          // arrangement), so the copy verb belongs to the open tab.
          isActive && {
            label: t('ctx.scene.duplicate'),
            icon: 'copy',
            run: () => emit('duplicate')
          },
          { separator: true },
          docsEntry('scenes'),
          props.scenes.length > 1 && { separator: true },
          props.scenes.length > 1 && {
            label: t('ctx.scene.delete'),
            icon: 'trash-2',
            danger: true,
            run: () => emit('remove', s)
          }
        ]
      : [
          { label: addLabel.value, icon: 'plus', run: () => emit('create') },
          props.activeId && {
            label: duplicateLabel.value,
            icon: 'copy',
            run: () => emit('duplicate')
          },
          { separator: true },
          docsEntry('scenes')
        ],
    s
      ? {
          title: defaultNameLabel(s.name),
          subtitle: props.label || t('scenes.label'),
          icon: 'layers'
        }
      : null
  )
}

async function promptRename(s) {
  const name = await promptDialog({
    title: t('ctx.scene.renameTitle'),
    label: t('ctx.scene.renameLabel'),
    value: defaultNameLabel(s.name),
    placeholder: t('ctx.scene.renameLabel'),
    confirmLabel: t('ctx.project.renameConfirm'),
    icon: 'layers',
    maxLength: 60
  })
  if (name && name !== s.name) emit('rename', s.id, name)
}

defineExpose({ startRename })
</script>

<style scoped>
.scene-tabs {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 8px 16px;
  border-top: 1px solid var(--border);
  background: var(--glass-soft);
  backdrop-filter: blur(10px);
  z-index: 2;
  min-height: 46px;
}
.st-label {
  font-size: 11px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.8px;
  color: var(--t3);
  flex-shrink: 0;
}
.st-chips {
  display: flex;
  align-items: center;
  gap: 6px;
  flex: 1;
  min-width: 0;
  overflow-x: auto;
  scrollbar-width: none;
}
.st-chips::-webkit-scrollbar {
  display: none;
}

.st-main {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  height: 100%;
  padding: 0;
  border: none;
  background: transparent;
  color: inherit;
  font: inherit;
  cursor: pointer;
  white-space: nowrap;
}
.st-chip {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  height: var(--ctl-sm);
  padding: 0 11px;
  border-radius: 18px;
  border: 1px solid var(--border);
  background: var(--elevated);
  color: var(--t2);
  font-family: var(--font);
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
  flex-shrink: 0;
  transition:
    background 0.15s,
    color 0.15s,
    border-color 0.15s,
    transform 0.15s;
}
.st-chip:hover {
  background: var(--hover);
  color: var(--t1);
  transform: translateY(-1px);
}
.st-chip.active {
  background: var(--adim);
  color: var(--accent-text);
  border-color: rgba(var(--accent-rgb), 0.35);
}
.st-name {
  max-width: 140px;
  overflow: hidden;
  text-overflow: ellipsis;
}
.st-badge {
  font-size: 11px;
  font-weight: 700;
  background: var(--surface);
  color: var(--t3);
  padding: 0 6px;
  border-radius: 9px;
  font-variant-numeric: tabular-nums;
}
.st-badge:empty {
  display: none;
}
.st-chip.active .st-badge {
  color: var(--accent-text);
}
/* The delete affordance stays mounted and animates open on chip hover — it
   springs out from nothing rather than snapping in. `max-width` + a negative
   margin (to absorb the flex gap while collapsed) keep the chip from jumping. */
.st-x {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  padding: 0;
  border: none;
  background: transparent;
  color: var(--t3);
  border-radius: 4px;
  max-width: 0;
  margin-left: -7px;
  opacity: 0;
  transform: scale(0.5);
  overflow: hidden;
  cursor: pointer;
  pointer-events: none;
  transition:
    max-width 0.24s cubic-bezier(0.22, 1, 0.36, 1),
    margin-left 0.24s cubic-bezier(0.22, 1, 0.36, 1),
    opacity 0.18s ease,
    transform 0.24s cubic-bezier(0.34, 1.56, 0.64, 1),
    color 0.12s ease;
}
.st-chip:hover .st-x,
.st-chip:focus-within .st-x {
  max-width: 24px;
  margin-left: 0;
  opacity: 1;
  transform: scale(1);
  pointer-events: auto;
}
.st-x:hover {
  color: var(--danger-text);
  transform: scale(1.18);
}
.st-rename {
  width: 110px;
  background: transparent;
  border: 1px solid var(--accent);
  border-radius: 6px;
  color: var(--t1);
  font-family: var(--font);
  font-size: 12.5px;
  font-weight: 600;
  padding: 1px 6px;
  min-height: 24px;
  outline: none;
  box-shadow: none;
}
.st-rename:focus-visible {
  outline: 2px solid var(--focus-color);
  outline-offset: 1px;
}
.st-add {
  width: var(--ctl-sm);
  height: var(--ctl-sm);
  padding: 0;
  border-radius: 50%;
  border: 1px dashed var(--border);
  background: transparent;
  color: var(--t3);
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  transition:
    background 0.15s,
    color 0.15s,
    border-color 0.15s;
}
.st-add:hover {
  background: var(--hover);
  color: var(--accent-text);
  border-color: var(--accent);
  border-style: solid;
}
.st-hint {
  font-size: 11.5px;
  color: var(--t3);
  flex-shrink: 0;
}
@media (max-width: 1100px) {
  .st-hint {
    display: none;
  }
}

/* Chip enter/leave */
.stpill-enter-active {
  transition:
    opacity 0.25s cubic-bezier(0.22, 1, 0.36, 1),
    transform 0.25s cubic-bezier(0.22, 1, 0.36, 1);
}
.stpill-leave-active {
  transition:
    opacity 0.18s ease,
    transform 0.18s ease;
}
.stpill-enter-from {
  opacity: 0;
  transform: translateY(6px) scale(0.9);
}
.stpill-leave-to {
  opacity: 0;
  transform: scale(0.9);
}

/* ── 水墨 ink theme: scenes are paper tabs; the active one is underlined by
   a cinnabar brush stroke that writes in ─────────────────────────────── */
:root[data-theme='ink'] .scene-tabs {
  background: color-mix(in srgb, var(--surface) 78%, transparent);
  backdrop-filter: none;
  border-top-color: rgba(48, 36, 20, 0.16);
}
:root[data-theme='ink'] .st-label {
  font-family: var(--font-ink-label);
  font-size: 12.5px;
  font-weight: 600;
  font-variant: small-caps;
  text-transform: lowercase;
  letter-spacing: 0.12em;
  color: var(--t2);
}
:root[data-theme='ink'] .st-chip {
  position: relative;
  border-color: transparent;
  border-radius: 2px;
  background: radial-gradient(closest-side, rgba(40, 30, 18, 0.1), transparent) center / 0% 0%
    no-repeat;
  font-family: var(--font-ink-label);
  font-size: 13.5px;
  transition:
    background-size 0.5s var(--ease-out),
    color 0.15s,
    transform 0.15s;
}
:root[data-theme='ink'] .st-chip:hover {
  background-size: 160% 220%;
  transform: none;
}
:root[data-theme='ink'] .st-chip::after {
  content: '';
  position: absolute;
  left: 8%;
  right: 8%;
  bottom: -1px;
  height: 6px;
  background-color: var(--accent);
  -webkit-mask: var(--ink-underline) center / 100% 100% no-repeat;
  mask: var(--ink-underline) center / 100% 100% no-repeat;
  clip-path: inset(0 100% 0 0);
  transition: clip-path 0.5s var(--ease-out);
  pointer-events: none;
}
:root[data-theme='ink'] .st-chip.active {
  background-color: transparent;
  border-color: transparent;
  color: var(--t1);
}
:root[data-theme='ink'] .st-chip.active::after {
  clip-path: inset(0 0 0 0);
}
:root[data-theme='ink'] .st-chip.active .st-name {
  font-family: var(--font-brush);
  font-size: 16px;
  font-weight: 400;
}
:root[data-theme='ink'] .st-badge {
  background: transparent;
  box-shadow: inset 0 0 0 1px rgba(48, 36, 20, 0.22);
  border-radius: 2px;
}
:root[data-theme='ink'] .st-add {
  border-radius: 3px;
  border-color: rgba(48, 36, 20, 0.3);
}
:root[data-theme='ink'] .st-add:hover {
  background: rgba(179, 53, 42, 0.06);
}
:root[data-theme='ink'] .st-rename {
  border-radius: 2px;
}
</style>
