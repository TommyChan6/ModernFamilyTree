<template>
  <nav
    class="mtb"
    :aria-label="t('a11y.map.toolsLabel')"
    @pointerdown.stop
    @wheel.stop
    @keydown.esc="onEsc"
  >
    <div
      v-for="g in TOOL_GROUPS"
      :key="g.id"
      class="mtb-group"
      @mouseleave="closeSoon(g.id)"
      @focusout="onFocusOut($event, g.id)"
    >
      <button
        class="mtb-btn"
        :class="{ active: groupOf(tool) === g.id, open: openGroup === g.id }"
        :title="groupTitle(g)"
        :aria-label="groupTitle(g)"
        :aria-pressed="groupOf(tool) === g.id"
        :aria-haspopup="g.tools.length > 1 ? 'true' : undefined"
        :aria-expanded="g.tools.length > 1 ? openGroup === g.id : undefined"
        @click="onGroupClick(g)"
        @mouseenter="hoverOpen(g)"
        @focus="onGroupFocus(g)"
        @keydown.down.prevent="openAndFocus(g, $event)"
      >
        <UiIcon :name="face(g).icon" :size="18" />
        <span v-if="g.tools.length > 1" class="mtb-more" aria-hidden="true"></span>
      </button>
      <Transition name="mtb-fly">
        <div
          v-if="openGroup === g.id && g.tools.length > 1"
          class="mtb-fly"
          @mouseenter="cancelClose"
          @focusin="cancelClose"
          @keydown="onFlyKey"
        >
          <div class="mtb-fly-title">{{ t('map.groups.' + g.id) }}</div>
          <div class="mtb-fly-grid" :class="{ wide: g.tools.length > 6 }">
            <button
              v-for="(tl, i) in g.tools"
              :key="tl.id"
              class="mtb-tool"
              :class="{ active: tool === tl.id }"
              :aria-pressed="tool === tl.id"
              :style="{ '--i': i }"
              @click="pick(g, tl)"
            >
              <UiIcon class="mtb-tool-icon" :name="tl.icon" :size="16" />
              <span class="mtb-tool-name">{{ toolName(tl.id) }}</span>
              <kbd v-if="tl.hotkey" class="mtb-kbd">{{ tl.hotkey.toUpperCase() }}</kbd>
            </button>
          </div>
        </div>
      </Transition>
    </div>
    <div class="mtb-sep"></div>
    <button
      class="mtb-btn"
      :class="{ active: peopleOpen }"
      :title="t('map.people.toggle')"
      :aria-label="t('map.people.toggle')"
      :aria-pressed="peopleOpen"
      @click="emit('toggle-people')"
    >
      <UiIcon name="users" :size="18" />
    </button>
  </nav>
</template>

<script setup>
import { nextTick, ref, reactive } from 'vue'
import { useI18n } from '../../i18n'
import { TOOL_GROUPS } from './mapKinds'
import UiIcon from '../ui/UiIcon.js'

// The Map view's left tool palette. Each group shows its last-used tool as
// its face; hovering (or clicking an active group) opens a labelled flyout
// with every tool and its hotkey, so nothing is hidden behind a mystery icon.
const props = defineProps({
  tool: { type: String, required: true },
  peopleOpen: { type: Boolean, default: false }
})
const emit = defineEmits(['update:tool', 'toggle-people'])
const { t } = useI18n()

const openGroup = ref(null)
const lastInGroup = reactive({})
let closeTimer = null
let openTimer = null

function groupOf(toolId) {
  return TOOL_GROUPS.find((g) => g.tools.some((tl) => tl.id === toolId))?.id
}
function face(g) {
  const id = lastInGroup[g.id] || (groupOf(props.tool) === g.id ? props.tool : null)
  return g.tools.find((tl) => tl.id === id) || g.tools[0]
}
function toolName(id) {
  return t('map.tools.' + id.replace(':', '_'))
}
function groupTitle(g) {
  const f = face(g)
  return `${t('map.groups.' + g.id)} — ${toolName(f.id)}${f.hotkey ? ` (${f.hotkey.toUpperCase()})` : ''}`
}
function onGroupClick(g) {
  const f = face(g)
  if (groupOf(props.tool) === g.id && g.tools.length > 1) {
    openGroup.value = openGroup.value === g.id ? null : g.id
    return
  }
  emit('update:tool', f.id)
  openGroup.value = g.tools.length > 1 ? g.id : null
}
function hoverOpen(g) {
  cancelClose()
  clearTimeout(openTimer)
  if (g.tools.length < 2) {
    openGroup.value = null
    return
  }
  openTimer = setTimeout(() => (openGroup.value = g.id), openGroup.value ? 0 : 260)
}
function pick(g, tl) {
  lastInGroup[g.id] = tl.id
  emit('update:tool', tl.id)
  openGroup.value = null
}
function closeSoon(id) {
  clearTimeout(openTimer)
  clearTimeout(closeTimer)
  closeTimer = setTimeout(() => {
    if (openGroup.value === id) openGroup.value = null
  }, 240)
}
function cancelClose() {
  clearTimeout(closeTimer)
}
// Keyboard parity for the hover flyouts: focusing another group closes an open
// flyout, tabbing out of a group closes its own, and ↓ opens one and steps in.
function onEsc(e) {
  // closing a flyout from inside it hands focus back to its group button
  const fly = e.target?.closest?.('.mtb-fly')
  if (fly) fly.parentElement?.querySelector('.mtb-btn')?.focus()
  openGroup.value = null
}
function onGroupFocus(g) {
  cancelClose()
  if (openGroup.value && openGroup.value !== g.id) openGroup.value = null
}
function onFocusOut(e, id) {
  const next = e.relatedTarget
  if (next && e.currentTarget.contains(next)) return
  if (openGroup.value === id) openGroup.value = null
}
function openAndFocus(g, e) {
  if (g.tools.length < 2) return
  const group = e.currentTarget.parentElement
  openGroup.value = g.id
  nextTick(() => group?.querySelector('.mtb-tool')?.focus())
}
function onFlyKey(e) {
  const stops = [...e.currentTarget.querySelectorAll('.mtb-tool')]
  const i = stops.indexOf(document.activeElement)
  let to = -1
  if (e.key === 'ArrowDown') to = (i + 1) % stops.length
  else if (e.key === 'ArrowUp') to = (i - 1 + stops.length) % stops.length
  else if (e.key === 'Home') to = 0
  else if (e.key === 'End') to = stops.length - 1
  if (to < 0 || !stops.length) return
  e.preventDefault()
  e.stopPropagation()
  stops[to].focus()
}
/** Remember a hotkey-picked tool as its group's face too. */
function remember(toolId) {
  const g = groupOf(toolId)
  if (g) lastInGroup[g] = toolId
}
defineExpose({ remember })
</script>

<style scoped>
.mtb {
  position: absolute;
  left: 14px;
  top: 50%;
  transform: translateY(-50%);
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 6px;
  background: var(--glass-strong);
  backdrop-filter: blur(14px) saturate(1.3);
  -webkit-backdrop-filter: blur(14px) saturate(1.3);
  border: 1px solid var(--border);
  border-radius: 16px;
  box-shadow: var(--shadow);
  z-index: 9;
  animation: mtb-in 0.5s cubic-bezier(0.22, 1, 0.36, 1) backwards;
}
@keyframes mtb-in {
  from {
    opacity: 0;
    transform: translate(-20px, -50%);
  }
}
.mtb-group {
  position: relative;
}
.mtb-btn {
  position: relative;
  width: var(--ctl-lg);
  height: var(--ctl-lg);
  padding: 0;
  border: none;
  border-radius: 11px;
  background: transparent;
  color: var(--t1);
  cursor: pointer;
  display: grid;
  place-items: center;
  transition:
    background 0.15s,
    transform 0.15s;
}
.mtb-btn:hover {
  background: var(--hover);
  transform: scale(1.05);
}
.mtb-btn.active {
  background: var(--adim);
  box-shadow: inset 0 0 0 1.5px var(--accent);
}
.mtb-more {
  /* small corner wedge: this group has more tools in its flyout */
  position: absolute;
  right: 4px;
  bottom: 4px;
  width: 5px;
  height: 5px;
  border-right: 1.5px solid var(--t3);
  border-bottom: 1.5px solid var(--t3);
  border-bottom-right-radius: 1px;
}
.mtb-sep {
  height: 1px;
  background: var(--border);
  margin: 3px 6px;
}
.mtb-fly {
  position: absolute;
  left: calc(100% + 12px);
  top: -6px;
  padding: 8px;
  min-width: 190px;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 14px;
  box-shadow: var(--shadow);
  z-index: 10;
}
.mtb-fly::before {
  content: '';
  position: absolute;
  left: -14px;
  top: 0;
  width: 14px;
  height: 60px;
}
.mtb-fly-title {
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 1.2px;
  text-transform: uppercase;
  color: var(--t3);
  padding: 2px 6px 6px;
}
.mtb-fly-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 2px;
}
.mtb-fly-grid.wide {
  grid-template-columns: 1fr 1fr;
  min-width: 330px;
}
.mtb-tool {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 7px 9px;
  border: none;
  border-radius: 9px;
  background: transparent;
  color: var(--t1);
  font-family: var(--font);
  font-size: 13px;
  cursor: pointer;
  text-align: left;
  animation: mtb-tool-in 0.3s cubic-bezier(0.22, 1, 0.36, 1) backwards;
  animation-delay: calc(var(--i) * 18ms);
  transition: background 0.12s;
}
@keyframes mtb-tool-in {
  from {
    opacity: 0;
    transform: translateX(-6px);
  }
}
.mtb-tool:hover {
  background: var(--hover);
}
.mtb-tool.active {
  background: var(--adim);
  color: var(--accent-text);
}
.mtb-tool-icon {
  flex: 0 0 auto;
}
.mtb-tool-name {
  flex: 1;
  white-space: nowrap;
}
.mtb-kbd {
  font-family: var(--font);
  font-size: 11px;
  color: var(--t3);
  border: 1px solid var(--border);
  border-radius: 4px;
  padding: 0 5px;
}
.mtb-fly-enter-active,
.mtb-fly-leave-active {
  transition:
    opacity 0.16s,
    transform 0.2s cubic-bezier(0.22, 1, 0.36, 1);
}
.mtb-fly-enter-from,
.mtb-fly-leave-to {
  opacity: 0;
  transform: translateX(-8px) scale(0.97);
}
</style>
