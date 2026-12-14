<template>
  <div class="fx-view">
    <!-- Toolbar -->
    <div class="fx-toolbar">
      <div class="fx-heading">
        <span class="fx-title">{{ t('groups.title') }}</span>
        <span class="fx-count">{{ activeFactions.length }}</span>
      </div>
      <div class="fx-actions">
        <span class="fx-hint">{{ t('groups.hint') }}</span>
        <div class="seg fx-style-seg" role="radiogroup" :aria-label="t('groups.style.label')">
          <button
            v-for="s in ZONE_STYLES"
            :key="s.id"
            class="seg-btn"
            :class="{ active: store.groupsSettings.zoneStyle === s.id }"
            role="radio"
            :aria-checked="store.groupsSettings.zoneStyle === s.id"
            :title="t(`groups.style.${s.id}Hint`)"
            @click="setZoneStyle(s.id)"
          >
            <UiIcon :name="s.icon" :size="14" />{{ t(`groups.style.${s.id}`) }}
          </button>
        </div>
        <button v-if="!store.readOnly" class="btn btn-sm" @click="store.openForm()">
          <UiIcon name="plus" :size="14" />{{ nounLabel(store.noun) }}
        </button>
        <button
          v-if="visibleFactions.length > 1"
          class="btn btn-sm"
          :title="isVenn ? t('groups.arrangeVennTitle') : t('groups.arrangeTitle')"
          @click="autoArrange"
        >
          <UiIcon name="sparkles" :size="14" />{{ t('groups.arrange') }}
        </button>
        <button
          v-if="!store.readOnly"
          class="btn btn-sm"
          :title="t('groups.manage.open')"
          @click="manageOpen = true"
        >
          <UiIcon name="tags" :size="14" />{{ t('groups.manage.button') }}
        </button>
        <button v-if="!store.readOnly" class="btn btn-primary btn-sm" @click="handleCreateFaction">
          <UiIcon name="plus" :size="14" />{{ t('groups.newGroup') }}
        </button>
        <CanvasToggles
          show-focus
          :focus="focusOpen"
          :legend="legendOpen"
          :modes="store.readOnly ? null : groupsRailModes"
          :active-mode-id="groupMode?.id || null"
          @update:focus="focusOpen = $event"
          @update:legend="legendOpen = $event"
          @pick-mode="wheel.pickMode($event)"
          @config-modes="wheel.openConfig()"
        />
      </div>
    </div>

    <!-- Stage: WebGL world + 2D text overlay -->
    <div
      ref="stageEl"
      class="fx-stage"
      :class="{
        panning,
        grabbing: !!dragNode || !!ghost,
        'hover-person': hoverKind === 'person',
        'hover-zone': hoverKind === 'zone',
        'wheel-editing': !!groupMode
      }"
      data-click-redundant
      @pointerdown="onStageDown"
      @pointermove="onStageHover"
      @pointerleave="onStageLeave"
      @dblclick="onStageDblClick"
      @wheel.prevent="onWheel"
      @click="onStageClick"
      @contextmenu="onStageContext"
      @dragover.prevent="onSidebarDragOver"
      @dragleave="onSidebarDragLeave"
      @drop.prevent="onSidebarDrop"
    >
      <canvas ref="glEl" class="fx-canvas" aria-hidden="true"></canvas>
      <!-- Interactive surface: arrows pan, + / - / 0 zoom and fit (onCanvasKeydown);
         Tab is never captured. People and their groups are listed in the CanvasAlt
         at the end of the stage, which also has the no-drag "add to group" form. -->
      <canvas
        ref="overlayEl"
        class="fx-canvas"
        role="application"
        tabindex="0"
        :aria-label="t('a11y.groups.canvasLabel')"
        aria-describedby="fx-alt-summary"
        @keydown="onCanvasKeydown"
      ></canvas>

      <!-- Action wheel (hold W / Tab): the Groups catalog of edit modes, the
           commit burst, the live-mode HUD and the feedback flash -->
      <WheelLayer
        :wheel="wheel"
        :slots="groupsWheelSlots"
        :active-id="groupMode?.id || null"
        :mode="groupMode ? liveGroupMode : null"
        :hint="groupModeHint"
        @config="wheel.openConfig()"
        @exit="exitGroupMode"
      />
      <WheelConfigModal
        view="groups"
        :open="wheelConfigOpen"
        :initial-slot="wheelConfigSlot"
        @close="wheelConfigOpen = false"
      />
      <!-- Assign mode: a marching line from the picked person to the cursor -->
      <svg v-if="modeGhost" class="fx-ghost-layer" aria-hidden="true">
        <line
          class="fx-ghost-line"
          :x1="modeGhost.x1"
          :y1="modeGhost.y1"
          :x2="modeGhost.x2"
          :y2="modeGhost.y2"
          :style="{ stroke: liveGroupMode?.color || 'var(--accent)' }"
        />
      </svg>
      <!-- Add mode: name the person you just placed -->
      <div
        v-if="addBubble"
        class="fx-name-bubble"
        role="dialog"
        :aria-label="t('graph.nameThis', { noun: nounLabel(store.noun).toLowerCase() })"
        :style="{ left: addBubble.sx + 'px', top: addBubble.sy + 'px', '--mc': addBubble.color }"
        @pointerdown.stop
        @click.stop
        @dblclick.stop
        @wheel.stop
      >
        <input
          ref="addInputEl"
          v-model="addBubble.value"
          class="fx-name-input"
          :aria-label="t('graph.nameThis', { noun: nounLabel(store.noun).toLowerCase() })"
          :placeholder="t('graph.nameThis', { noun: nounLabel(store.noun).toLowerCase() })"
          @keydown.enter.prevent="commitAddBubble(true)"
        />
        <div v-if="addBubble.groupId" class="fx-name-joins">
          <UiIcon name="log-in" :size="12" />{{
            t('viewWheel.groups.add.joins', { group: groupName(addBubble.groupId) })
          }}
        </div>
      </div>

      <!-- Empty state -->
      <div v-if="!activeFactions.length" class="fx-empty">
        <UiIcon class="fx-empty-icon" name="groups" :size="44" :stroke="1.6" />
        <div class="fx-empty-title">
          {{ store.groupsScenes.length > 1 ? t('groups.emptySceneTitle') : t('groups.emptyTitle') }}
        </div>
        <div class="fx-empty-text">
          {{ t('groups.emptyText') }}
        </div>
        <button class="btn btn-primary" @click="handleCreateFaction">
          <UiIcon name="plus" :size="16" />{{
            store.groupsScenes.length > 1 ? t('groups.createGroup') : t('groups.createFirstGroup')
          }}
        </button>
      </div>

      <!-- Minimap (top-left) -->
      <MiniMap
        v-if="visibleFactions.length"
        ref="minimapRef"
        :class="{ 'fx-cv-hide': store.cleanView }"
        :adapter="minimapAdapter"
      />

      <!-- Zoom controls -->
      <div
        v-if="activeFactions.length"
        class="fx-controls"
        :class="{ 'fx-cv-hide': store.cleanView }"
        @pointerdown.stop
        @click.stop
      >
        <button
          class="fx-ctrl-btn"
          :title="t('groups.zoomIn')"
          :aria-label="t('groups.zoomIn')"
          @click="zoomBy(1.3333)"
        >
          <UiIcon name="zoom-in" :size="16" />
        </button>
        <button
          class="fx-ctrl-btn"
          :title="t('groups.zoomOut')"
          :aria-label="t('groups.zoomOut')"
          @click="zoomBy(0.75)"
        >
          <UiIcon name="zoom-out" :size="16" />
        </button>
        <div class="fx-ctrl-sep"></div>
        <button
          class="fx-ctrl-btn"
          :title="t('groups.fitAll')"
          :aria-label="t('groups.fitAll')"
          @click="fitAll(true)"
        >
          <UiIcon name="maximize" :size="16" />
        </button>
        <div class="fx-ctrl-sep"></div>
        <span class="fx-zoom-label">{{ Math.round(k * 100) }}%</span>
      </div>

      <!-- Right-docked overlay panes: Focus + Groups (shared toggle cluster) -->
      <div
        v-if="activeFactions.length"
        class="canvas-pane-stack fx-pane-stack"
        :class="{ 'clean-hidden': store.cleanView }"
      >
        <Transition name="pane">
          <div
            v-if="focusOpen"
            class="canvas-pane fx-focus-pane"
            @pointerdown.stop
            @wheel.stop
            @click.stop
          >
            <div class="fx-panel-title">{{ t('groups.focus') }}</div>
            <div class="fx-focus-row">
              <span class="fx-focus-label">{{ t('groups.gender') }}</span>
              <div class="fx-focus-chips">
                <button
                  v-for="o in genderFocusOpts"
                  :key="o.id"
                  class="fx-focus-chip"
                  :class="{ on: focusGender === o.id, 'is-icon': !!o.icon }"
                  :title="o.icon ? t(o.labelKey) : undefined"
                  :aria-label="t(o.labelKey)"
                  :aria-pressed="focusGender === o.id"
                  @click="focusGender = o.id"
                >
                  <UiIcon v-if="o.icon" :name="o.icon" :size="14" />
                  <template v-else>{{ t(o.labelKey) }}</template>
                </button>
              </div>
            </div>
            <div class="fx-focus-row" :class="{ 'fx-focus-off': !store.currentDate }">
              <span class="fx-focus-label">{{ t('groups.life') }}</span>
              <div class="fx-focus-chips">
                <button
                  v-for="o in lifeFocusOpts"
                  :key="o.id"
                  class="fx-focus-chip"
                  :class="{ on: focusLife === o.id }"
                  :disabled="o.id !== 'all' && !store.currentDate"
                  :aria-pressed="focusLife === o.id"
                  @click="focusLife = o.id"
                >
                  {{ t(o.labelKey) }}
                </button>
              </div>
            </div>
          </div>
        </Transition>

        <Transition name="pane">
          <div
            v-if="legendOpen"
            class="canvas-pane fx-manager"
            @pointerdown.stop
            @wheel.stop
            @click.stop
          >
            <div class="fx-panel-title">{{ t('groups.title') }}</div>
            <div
              v-for="f in activeFactions"
              :key="f.id"
              class="fx-mrow"
              :class="{ off: f.visible === false, 'smart-shimmer': shimmering(store, f.id) }"
              @mouseenter="hoverFactionId = f.visible === false ? null : f.id"
              @mouseleave="hoverFactionId = null"
              @focusin="hoverFactionId = f.visible === false ? null : f.id"
              @focusout="hoverFactionId = null"
            >
              <span class="fx-mdot" aria-hidden="true" :style="{ background: f.color }"></span>
              <span class="fx-mname" :title="defaultNameLabel(f.name)">{{
                defaultNameLabel(f.name)
              }}</span>
              <SmartTagMark v-if="smartTagOf(f)" :tag="smartTagOf(f)" :size="12" editable />
              <span class="fx-mcount">{{ (f.member_ids || []).length }}</span>
              <button
                class="fx-mbtn"
                :title="f.visible === false ? t('groups.showGroup') : t('groups.hideGroup')"
                :aria-label="f.visible === false ? t('groups.showGroup') : t('groups.hideGroup')"
                @click="toggleVisible(f)"
              >
                <UiIcon :name="f.visible === false ? 'eye-off' : 'eye'" :size="14" />
              </button>
              <button
                class="fx-mbtn"
                :title="t('groups.editGroup')"
                :aria-label="t('groups.editGroup')"
                @click="openFactionEdit(f.id, $event)"
              >
                <UiIcon name="pencil" :size="14" />
              </button>
            </div>
            <div v-if="sharedCount" class="fx-mfoot">
              {{ t('groups.sharedCount', { n: sharedCount }) }}
            </div>
          </div>
        </Transition>
      </div>

      <!-- Unassigned tray -->
      <div
        v-if="unassigned.length && activeFactions.length && !store.readOnly"
        class="fx-tray"
        @wheel.stop
        @click.stop
      >
        <div class="fx-tray-title">
          {{ t('groups.unassigned') }} <span class="fx-tray-count">{{ unassigned.length }}</span>
        </div>
        <div class="fx-tray-hint">{{ t('groups.trayHint') }}</div>
        <div class="fx-tray-chips">
          <button
            v-for="p in trayChips"
            :key="p.id"
            type="button"
            class="fx-chip"
            :title="t('a11y.groups.chipHint')"
            @pointerdown.stop="onTrayChipDown(p, $event)"
            @click.stop="onTrayChipClick(p, $event)"
          >
            <span
              class="fx-chip-dot"
              aria-hidden="true"
              :style="{ background: genderColor(p.gender) }"
            ></span>
            <span class="fx-chip-name">{{ trunc(p.name, 16) }}</span>
            <span class="sr-only">, {{ genderWord(p.gender) }}</span>
          </button>
          <div v-if="trayOverflow" class="fx-chip fx-chip-more" :title="t('groups.trayMoreTitle')">
            {{ t('groups.trayMore', { n: trayOverflow }) }}
          </div>
        </div>
      </div>

      <!-- Faction edit popup -->
      <Transition name="fxpop">
        <div
          v-if="fEdit"
          ref="fEditEl"
          class="fx-popup fx-fedit"
          role="dialog"
          :aria-label="t('groups.editGroup')"
          :style="{ left: fEdit.px + 'px', top: fEdit.py + 'px' }"
          @pointerdown.stop
          @wheel.stop
          @click.stop
        >
          <div class="fx-popup-title">
            <span class="fx-mdot" aria-hidden="true" :style="{ background: fEdit.color }"></span>
            {{ t('groups.editGroup') }}
          </div>
          <input
            ref="fEditNameRef"
            v-model="fEdit.name"
            class="fx-input"
            :placeholder="t('groups.groupName')"
            :aria-label="t('groups.groupName')"
            @keydown.enter="saveFactionEdit"
            @keydown.escape="fEdit = null"
          />
          <div class="fx-swatch-row">
            <button
              v-for="c in PRESET_COLORS"
              :key="c"
              class="fx-swatch"
              :class="{ active: fEdit.color === c }"
              :style="{ background: c }"
              :aria-label="t('a11y.groups.colorSwatch', { color: c })"
              :aria-pressed="fEdit.color === c"
              @click="fEdit.color = c"
            ></button>
          </div>
          <IconPicker
            v-model="fEdit.icon"
            :options="ICON_PRESETS"
            :aria-label="t('groups.groupIcon')"
          />
          <div class="fx-popup-actions">
            <button class="fx-pbtn danger" @click="handleDeleteFaction">
              {{ t('dialog.delete') }}
            </button>
            <span class="fx-popup-spacer"></span>
            <button class="fx-pbtn" @click="fEdit = null">{{ t('dialog.cancel') }}</button>
            <button class="fx-pbtn primary" @click="saveFactionEdit">{{ t('groups.save') }}</button>
          </div>
        </div>
      </Transition>

      <!-- Person popup -->
      <Transition name="fxpop">
        <div
          v-if="pPop && pPopPerson"
          ref="pPopEl"
          class="fx-popup fx-ppop"
          role="dialog"
          :aria-label="pPopPerson.name || t('groups.unnamed')"
          :style="{ left: pPop.px + 'px', top: pPop.py + 'px' }"
          @pointerdown.stop
          @wheel.stop
          @click.stop
        >
          <div class="fx-popup-title">
            <span
              class="fx-mdot"
              aria-hidden="true"
              :style="{ background: genderColor(pPopPerson.gender) }"
            ></span>
            {{ pPopPerson.name || t('groups.unnamed') }}
            <span class="sr-only">, {{ genderWord(pPopPerson.gender) }}</span>
          </div>
          <div class="fx-chips">
            <span
              v-for="f in pPopMemberships"
              :key="f.id"
              class="fx-fchip"
              :style="{ borderColor: f.color }"
            >
              <span class="fx-mdot" aria-hidden="true" :style="{ background: f.color }"></span>
              {{ defaultNameLabel(f.name) }}
              <button
                v-if="!store.readOnly"
                type="button"
                class="fx-fchip-x"
                :title="t('groups.removeFromGroup')"
                :aria-label="t('groups.removeFromGroup')"
                @click="store.removePersonFromGroup(pPop.id, f.id)"
              >
                <UiIcon name="x" :size="12" />
              </button>
            </span>
            <span v-if="!pPopMemberships.length" class="fx-nochips">{{
              t('groups.emptyTitle')
            }}</span>
          </div>
          <!-- Choose, then press Add: a bare @change would add on the first arrow key -->
          <div v-if="pPopAddable.length && !store.readOnly" class="fx-add-row">
            <select v-model="popAddId" class="fx-select" :aria-label="t('groups.addToGroup')">
              <option value="" disabled>{{ t('groups.addToGroup') }}</option>
              <option v-for="f in pPopAddable" :key="f.id" :value="f.id">
                {{ defaultNameLabel(f.name) }}
              </option>
            </select>
            <button type="button" class="fx-pbtn" :disabled="!popAddId" @click="onAddToFaction">
              {{ t('a11y.groups.addButton') }}
            </button>
          </div>
          <div class="fx-popup-actions">
            <button class="fx-pbtn" @click="openPersonProfile">
              {{ t('groups.openProfile') }}
            </button>
            <span class="fx-popup-spacer"></span>
            <button class="fx-pbtn" @click="pPop = null">{{ t('groups.close') }}</button>
          </div>
        </div>
      </Transition>

      <!-- Text alternative: groups with their members, plus the no-drag way to add
         someone to a group (WCAG 1.1.1 / 2.5.7). Hidden until something in it has focus. -->
      <CanvasAlt id="fx-alt" :label="t('a11y.groups.altLabel')">
        <p id="fx-alt-summary">
          {{
            t('a11y.groups.altSummary', {
              groups: activeFactions.length,
              people: store.persons.length
            })
          }}
        </p>
        <form
          v-if="activeFactions.length && !store.readOnly"
          class="fx-alt-add"
          @submit.prevent="altAddToGroup"
        >
          <AppField v-slot="{ id }" :label="t('a11y.groups.addPerson')">
            <select :id="id" v-model="altPerson" class="fx-select">
              <option value="" disabled>{{ t('a11y.groups.choosePerson') }}</option>
              <option v-for="p in altPeople" :key="p.id" :value="p.id">
                {{ p.name || t('groups.unnamed') }}
              </option>
            </select>
          </AppField>
          <AppField v-slot="{ id }" :label="t('groups.addToGroup')">
            <select :id="id" v-model="altGroup" class="fx-select">
              <option value="" disabled>{{ t('a11y.groups.chooseGroup') }}</option>
              <option v-for="f in activeFactions" :key="f.id" :value="f.id">
                {{ defaultNameLabel(f.name) }}
              </option>
            </select>
          </AppField>
          <button type="submit" class="btn btn-sm btn-primary" :disabled="!altPerson || !altGroup">
            {{ t('a11y.groups.addButton') }}
          </button>
        </form>
        <section v-for="g in altGroups" :key="g.id" class="fx-alt-group">
          <h3>
            {{ g.name }} ({{ t('a11y.groups.memberCount', { n: g.total }) }}){{
              g.hidden ? ' – ' + t('a11y.groups.hiddenGroup') : ''
            }}
          </h3>
          <ul>
            <li v-for="(m, i) in g.members" :key="i">{{ m }}</li>
          </ul>
          <p v-if="g.more > 0">{{ t('a11y.groups.moreMembers', { n: g.more }) }}</p>
        </section>
        <p v-if="altOverflow > 0">{{ t('a11y.groups.altOverflow', { n: altOverflow }) }}</p>
      </CanvasAlt>
    </div>

    <!-- Scene tab strip (this view's scenes = the old scenario bar) -->
    <SceneTabs
      ref="sceneTabsRef"
      :scenes="store.groupsScenes"
      :active-id="store.activeSceneId"
      :label="t('groups.scenes')"
      :hint="t('groups.scenesHint')"
      :tooltip="scenarioTooltip"
      :add-title="t('groups.addScene')"
      :duplicate-title="t('groups.duplicateScene')"
      :delete-title="t('groups.deleteScene')"
      @switch="switchScenario"
      @create="addScenario(false)"
      @duplicate="addScenario(true)"
      @rename="(id, name) => store.renameScene(id, name)"
      @remove="handleDeleteScenario"
    >
      <template #badge="{ scene }">{{ peopleInScenario(scene.id) }}</template>
    </SceneTabs>

    <TagTraitManager v-if="manageOpen" :get-center="viewCenter" @close="manageOpen = false" />
    <NewSceneDialog
      v-if="newSceneOpen"
      @close="newSceneOpen = false"
      @create="createScene(false, $event)"
    />
  </div>
</template>

<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount, nextTick } from 'vue'
import { forceSimulation, forceCollide, forceManyBody } from 'd3'
import { useMainStore } from '../store/index.js'
import { api } from '../api'
import {
  factionRadius,
  computeTargets,
  nextFactionPosition,
  arrangeInRing,
  membershipArcSpans
} from './factions/factionLayout.js'
import {
  MEMBER_PAD,
  membraneShape,
  pointInShape,
  shapeExtent,
  vennTargets,
  arrangeVenn
} from './factions/vennLayout'
import { FactionsRenderer } from './factions/webgl/FactionsRenderer.js'
import { withAlpha } from './webgl/overlayUtils.js'
import SceneTabs from './SceneTabs.vue'
import MiniMap from './MiniMap.vue'
import CanvasToggles from './CanvasToggles.vue'
import TagTraitManager from './factions/TagTraitManager.vue'
import NewSceneDialog from './factions/NewSceneDialog.vue'
import { tagsForTypes } from './factions/sceneSeed'
import UiIcon from './ui/UiIcon.js'
import SmartTagMark from './smartTags/SmartTagMark.vue'
import { shimmering } from './smartTags/ruleWords.js'
import IconPicker from './ui/IconPicker.vue'
import AppField from './ui/AppField.vue'
import CanvasAlt from './ui/CanvasAlt.vue'
import { announce, useModalA11y } from '../lib/a11y'
import { singleKeyAllowed } from '../lib/shortcuts'
import { dirOfKey, panDelta } from './graph/graphKeyNav'
import { confirmDialog, promptDialog, toast } from '../lib/dialogs.js'
import { undoToast } from '../lib/undoToast.js'
import { openContextMenu } from '../lib/contextMenu'
import { personMenu, docsEntry } from '../lib/menus'
import { translate as tr, useI18n } from '../i18n'
import { nounLabel, defaultNameLabel } from '../lib/dataLabels'
import { hasIcon } from './ui/icons.js'
import WheelLayer from './wheel/WheelLayer.vue'
import WheelConfigModal from './wheel/WheelConfigModal.vue'
import { useActionWheel } from './wheel/useActionWheel'
import { railModes } from './wheel/wheelCore'
import { resolveGroupsSlots, groupToLeave } from './wheel/groupsWheel'

const store = useMainStore()
const { t, locale } = useI18n()

// This view stays mounted while hidden (App keeps its GL context alive to avoid a
// white flash on view switches); `active` tells us when it's actually on screen.
const props = defineProps({ active: { type: Boolean, default: true } })

const NODE_R = 17
const PRESET_COLORS = [
  '#6c8ef5',
  '#f06292',
  '#f5a623',
  '#4caf72',
  '#a06cf5',
  '#26c6da',
  '#ef5350',
  '#8bc34a',
  '#ff8a65',
  '#7986cb'
]
// Names for the right-click Colour submenu (ctx.graph.colours.<id>).
const PRESET_COLOR_NAMES = [
  'blue',
  'pink',
  'amber',
  'green',
  'violet',
  'cyan',
  'red',
  'lime',
  'coral',
  'indigo'
]
// Group icons (icon names, components/ui/icons.js) — the picker's search
// reaches the full set; new groups cycle through these.
const ICON_PRESETS = [
  'flag',
  'castle',
  'shield',
  'swords',
  'crown',
  'graduation-cap',
  'building-2',
  'zap',
  'flame',
  'droplet',
  'leaf',
  'moon'
]
const MIN_K = 0.2
const MAX_K = 3
const GLIDE_MS = 480

// ── Viewport ────────────────────────────────────────────────────────────────
const stageEl = ref(null)
const glEl = ref(null)
const overlayEl = ref(null)
const stageW = ref(0)
const stageH = ref(0)
const tx = ref(0)
const ty = ref(0)
const k = ref(1)
const panning = ref(false)

let renderer = null
function syncCam() {
  renderer?.setCamera({ x: tx.value, y: ty.value, k: k.value })
  minimapRef.value?.redraw()
}

// ── Minimap (top-left) ──────────────────────────────────────────────────────
// Group rings draw as tinted discs in their own colour, members as small dots;
// dragging the frame pans the same camera the stage gestures drive.
const minimapRef = ref(null)
const minimapAdapter = {
  getBounds: () => {
    const zones = zonesData(false)
    if (!zones.length && !simNodes.length) return null
    let minX = Infinity,
      minY = Infinity,
      maxX = -Infinity,
      maxY = -Infinity
    for (const z of zones) {
      minX = Math.min(minX, z.x - z.r)
      minY = Math.min(minY, z.y - z.r)
      maxX = Math.max(maxX, z.x + z.r)
      maxY = Math.max(maxY, z.y + z.r)
    }
    for (const n of simNodes) {
      minX = Math.min(minX, n.x)
      minY = Math.min(minY, n.y)
      maxX = Math.max(maxX, n.x)
      maxY = Math.max(maxY, n.y)
    }
    return { minX, minY, maxX, maxY }
  },
  getView: () => ({
    x: -tx.value / k.value,
    y: -ty.value / k.value,
    w: stageW.value / k.value,
    h: stageH.value / k.value
  }),
  drawContent: (g, proj, colors) => {
    for (const z of zonesData(false)) {
      const mx = z.x * proj.sx + proj.ox
      const my = z.y * proj.sy + proj.oy
      const mr = Math.max(2, z.r * proj.sx)
      g.beginPath()
      if (z.shape && isVenn.value) {
        // the membrane outline, every 4th sample is plenty at minimap scale
        const N = z.shape.length
        for (let j = 0; j < N; j += 4) {
          const a = (j / N) * Math.PI * 2
          const r = z.shape[j] * proj.sx
          const px = mx + Math.cos(a) * r
          const py = my + Math.sin(a) * r
          if (j) g.lineTo(px, py)
          else g.moveTo(px, py)
        }
        g.closePath()
      } else g.arc(mx, my, mr, 0, Math.PI * 2)
      g.fillStyle = withAlpha(z.color, 0.16)
      g.fill()
      g.strokeStyle = withAlpha(z.color, 0.55)
      g.lineWidth = 1
      g.stroke()
    }
    g.fillStyle = withAlpha(colors.t2, 0.7)
    for (const n of simNodes) {
      g.fillRect(n.x * proj.sx + proj.ox - 1, n.y * proj.sy + proj.oy - 1, 2, 2)
    }
  },
  panTo: (wx, wy, opts) => {
    const nk = k.value
    const ntx = stageW.value / 2 - wx * nk
    const nty = stageH.value / 2 - wy * nk
    if (opts?.smooth) {
      tweenView(nk, ntx, nty, 260)
    } else {
      cancelTween()
      tx.value = ntx
      ty.value = nty
      syncCam()
    }
  }
}

// ── Interaction state ───────────────────────────────────────────────────────
const hoverPersonId = ref(null)
const hoverFactionId = ref(null)
const hoverPillId = ref(null)
const hoverKind = ref(null) // 'person' | 'zone' | null — drives the cursor
const dragNode = ref(null) // sim node being dragged
const ghost = ref(null) // incoming person drag: { id, label, color, x, y, over }
const dropTargetId = ref(null) // faction ring under the current drag
const fEdit = ref(null) // faction edit popup model
const pPop = ref(null) // person popup: { id, px, py }
const fEditNameRef = ref(null)
const sceneTabsRef = ref(null)

// "Factions" here are the new Groups: tags placed in the active groups scene
// (identity + members from the tag, position/visibility from the placement).
const activeFactions = computed(() => store.activeGroups)
/** The tag behind a legend row when it's a smart tag (gets the wand). */
function smartTagOf(f) {
  if (!f.smart) return null
  return store.tags.find((tg) => tg.id === f.id) || null
}
const visibleFactions = computed(() => activeFactions.value.filter((f) => f.visible !== false))

// ── Zone style (Style Studio → Groups, or the toolbar switch) ──────────────
// rings: fixed discs, shared people tethered between them. venn: each group is
// an elastic membrane that reaches out to engulf its members, so groups that
// share people overlap around them.
const isVenn = computed(() => store.groupsSettings.zoneStyle === 'venn')
const ZONE_STYLES = [
  { id: 'rings', icon: 'share-2' },
  { id: 'venn', icon: 'blend' }
]
function setZoneStyle(id) {
  store.updateGroupsSetting('zoneStyle', id)
}

// Membrane outlines (Venn), recomputed lazily after any sim tick / glide /
// membership change — never more than once per frame.
let zoneShapes = new Map() // factionId -> Float32Array (polar outline)
let shapesDirty = true
function shapesWanted() {
  return isVenn.value || (renderer?.vennMorph || 0) > 0
}
function refreshShapes() {
  shapesDirty = false
  if (!shapesWanted()) {
    zoneShapes.clear()
    return
  }
  const soft = store.groupsSettings.membraneSoftness
  const next = new Map()
  for (const f of visibleFactions.value) {
    const p = getZonePos(f)
    const members = []
    for (const pid of f.member_ids || []) {
      const n = nodeById.get(pid)
      if (n) members.push(n)
    }
    next.set(
      f.id,
      membraneShape(p.x, p.y, factionRadius((f.member_ids || []).length), members, {
        softness: soft,
        out: zoneShapes.get(f.id)
      })
    )
  }
  zoneShapes = next
}
// refresh = false reads the outlines as last built (the minimap and the drop
// hit test — a frame-old membrane is invisible there): only the renderer's
// frame rebuilds them, so a sim tick + a glide step + the minimap no longer
// cost two or three full membrane passes per frame.
//
// Budget: while everything moves at once (Arrange, a scene switch, the
// Venn swell) every member sits outside its gliding ring and a full pass
// can cost ~15 ms at 2000 people. Then the outlines refresh only once the
// time since the last pass is twice what that pass cost (≤ ~⅓ of the frame
// time goes to membranes), the frames in between reuse them, and a trailing
// refresh lands the final shape once things settle. At rest it's every frame.
let shapeCost = 0
let shapeAt = 0
let shapeTrail = 0
function shapeOf(fid, refresh = true) {
  if (shapesDirty && refresh && zoneShapes.size) {
    const now = performance.now()
    if (shapeCost > 6 && now - shapeAt < shapeCost * 2) {
      if (!shapeTrail)
        shapeTrail = requestAnimationFrame(() => {
          shapeTrail = 0
          if (shapesDirty) repaint()
        })
      refresh = false
    }
  }
  if (shapesDirty && refresh) {
    const t0 = performance.now()
    refreshShapes()
    shapeAt = performance.now()
    shapeCost = shapeAt - t0
  }
  return zoneShapes.get(fid) || null
}

// ── Zone display positions (outside Vue reactivity; the renderer reads them) ─
// zonePos is what the stage draws and what the simulation steers toward; it
// tracks the persisted faction x/y except while a glide tween or a ring drag
// is animating it. Data coordinates are never mutated for animation.
let zonePos = new Map() // factionId -> { x, y }
const getZonePos = (f) => (f && zonePos.get(f.id)) || f

function syncZonePos() {
  const seen = new Set()
  for (const f of activeFactions.value) {
    seen.add(f.id)
    if (!zonePos.has(f.id)) zonePos.set(f.id, { x: f.x, y: f.y })
  }
  for (const id of [...zonePos.keys()]) {
    if (!seen.has(id)) zonePos.delete(id)
  }
}

// Glide tweens (scenario switch, auto-arrange). New tweens snapshot the
// current display position, so overlapping animations hand over smoothly
// instead of jumping.
let zoneTweens = new Map() // factionId -> { from: {x,y}, to: {x,y} }
let glideRaf = 0
let glideT0 = 0

function repaint() {
  shapesDirty = true
  renderer?.markGeomDirty()
  renderer?.requestRedraw()
  if (props.active) minimapRef.value?.redraw()
}

// Heat the simulation. While the view is hidden (it stays mounted behind the
// other views) the sim only stores the heat and stays stopped — a 2000-person
// collide + charge pass per tick used to run behind the graph after every
// project switch or membership edit. Showing the view resumes it.
function simKick(alpha) {
  if (!sim) return
  sim.alpha(Math.max(sim.alpha(), alpha))
  if (props.active) sim.restart()
}

function startZoneTweens(entries) {
  if (!entries.length) return
  for (const e of entries) {
    zoneTweens.set(e.id, { from: { ...e.from }, to: { ...e.to } })
  }
  glideT0 = performance.now()
  simKick(0.6) // members chase the moving rings
  if (!glideRaf) glideRaf = requestAnimationFrame(glideStep)
}

function glideStep(now) {
  const t = Math.min(1, (now - glideT0) / GLIDE_MS)
  const e = 1 - Math.pow(1 - t, 3)
  for (const [id, tw] of zoneTweens) {
    const p = zonePos.get(id)
    if (!p) {
      zoneTweens.delete(id)
      continue
    }
    p.x = tw.from.x + (tw.to.x - tw.from.x) * e
    p.y = tw.from.y + (tw.to.y - tw.from.y) * e
  }
  repaint()
  if (t < 1 && zoneTweens.size) {
    glideRaf = requestAnimationFrame(glideStep)
  } else {
    zoneTweens.clear()
    glideRaf = 0
  }
}

// ── Simulation (positions live outside Vue; ticks poke the renderer) ────────
let sim = null
let simNodes = []
let nodeById = new Map()
let pendingSpawn = null // { id, x, y } — where a freshly dropped person materialises

// Venn: the zones as plain discs at their live display positions.
function vennDiscs() {
  return visibleFactions.value.map((f) => {
    const p = getZonePos(f)
    return {
      id: f.id,
      x: p.x,
      y: p.y,
      r: factionRadius((f.member_ids || []).length),
      member_ids: f.member_ids || []
    }
  })
}

// Targets depend only on the groups (membership, visibility) and where their
// rings are — not on the people — so the per-tick attract force reuses them
// until a ring moves (glide / drag) or the groups change: rebuilding a target
// for every person on every tick was a steady cost while the sim ran.
let targetsCache = null // { factions, venn, pos: number[], targets }
function currentTargets() {
  const factions = activeFactions.value
  const venn = isVenn.value
  const pos = []
  for (const f of factions) {
    const p = getZonePos(f)
    pos.push(p.x, p.y)
  }
  const c = targetsCache
  if (
    c &&
    c.factions === factions &&
    c.venn === venn &&
    c.pos.length === pos.length &&
    c.pos.every((v, i) => v === pos[i])
  )
    return c.targets
  const targets = venn ? vennTargets(vennDiscs()) : computeTargets(factions, getZonePos)
  targetsCache = { factions, venn, pos, targets }
  return targets
}

function forceAttract(alpha) {
  const targets = currentTargets()
  for (const n of simNodes) {
    const t = targets[n.id]
    if (!t) continue
    n.vx += (t.x - n.x) * 0.09 * alpha
    n.vy += (t.y - n.y) * 0.09 * alpha
  }
}

// Venn only: ease people out of the discs of groups they don't belong to, so
// position alone tells you someone's memberships.
// One member Set per group, rebuilt only when its member list changes (the
// exclude force used to build every group's Set on every tick).
const memberSets = new WeakMap() // member_ids array -> Set
function memberSetOf(ids) {
  let set = memberSets.get(ids)
  if (!set) memberSets.set(ids, (set = new Set(ids)))
  return set
}
function forceExclude(alpha) {
  if (!isVenn.value) return
  const discs = vennDiscs()
  if (discs.length < 2) return
  const sets = discs.map((d) => memberSetOf(d.member_ids))
  for (const n of simNodes) {
    if (n.fx != null) continue
    for (let i = 0; i < discs.length; i++) {
      if (sets[i].has(n.id)) continue
      const d = discs[i]
      const dx = n.x - d.x
      const dy = n.y - d.y
      const dist = Math.hypot(dx, dy) || 1e-3
      const pen = d.r + NODE_R + 6 - dist
      if (pen <= 0) continue
      const k = Math.min(pen, 40) * 0.5 * alpha
      n.vx += (dx / dist) * k
      n.vy += (dy / dist) * k
    }
  }
}

function rebuildNodes() {
  syncZonePos()
  shapesDirty = true
  const targets = currentTargets()
  const next = []
  const nextMap = new Map()
  for (const p of store.persons) {
    const t = targets[p.id]
    if (!t) continue
    let n = nodeById.get(p.id)
    if (!n) {
      const spawn = pendingSpawn && pendingSpawn.id === p.id ? pendingSpawn : null
      n = {
        id: p.id,
        x: spawn ? spawn.x : t.x + (Math.random() - 0.5) * 60,
        y: spawn ? spawn.y : t.y + (Math.random() - 0.5) * 60
      }
    }
    next.push(n)
    nextMap.set(p.id, n)
  }
  pendingSpawn = null
  simNodes = next
  nodeById = nextMap
  if (sim) {
    sim.nodes(simNodes)
    simKick(0.7)
  }
  renderer?.noteDataChange()
}

// Rebuild only when membership / visibility / the roster / the scenario
// changes — not on every faction x/y mutation during a ring drag (the attract
// force reads display positions live each tick anyway).
const membershipKey = computed(
  () =>
    store.persons.map((p) => p.id).join(',') +
    '|' +
    activeFactions.value
      .map((f) => `${f.id}:${f.visible === false ? 0 : 1}:${(f.member_ids || []).join('.')}`)
      .join(';')
)
watch(membershipKey, rebuildNodes)

// Stored placements moved from outside the view (undo / redo of a ring move or
// an auto-arrange): glide each ring to its new home instead of snapping.
watch(
  () => activeFactions.value.map((f) => `${f.id}:${f.x},${f.y}`).join(';'),
  () => {
    const tweens = []
    for (const f of activeFactions.value) {
      const cur = zonePos.get(f.id)
      if (!cur || zoneDrag?.f.id === f.id || zoneTweens.has(f.id)) continue
      if (Math.hypot(cur.x - f.x, cur.y - f.y) < 1.5) continue
      tweens.push({ id: f.id, from: { ...cur }, to: { x: f.x, y: f.y } })
    }
    startZoneTweens(tweens)
  }
)

// ── Scenario switching: zones of the SAME tag glide, everyone else pops ─────
// Group identity is the tag id, shared across scenes, so matching placements
// directly replaces the old fuzzy match-by-name.
watch(
  () => store.activeSceneId,
  (newId, oldId) => {
    fEdit.value = null
    pPop.value = null
    dropTargetId.value = null
    const oldByTag = new Map(
      store.sceneTags.filter((st) => st.scene_id === oldId).map((st) => [st.tag_id, st])
    )
    const newPlacements = store.sceneTags.filter((st) => st.scene_id === newId)
    const tweens = []
    for (const st of newPlacements) {
      const old = oldByTag.get(st.tag_id)
      if (!old) continue
      const from = zonePos.get(st.tag_id) ? { ...zonePos.get(st.tag_id) } : { x: old.x, y: old.y }
      zonePos.set(st.tag_id, { ...from })
      tweens.push({ id: st.tag_id, from, to: { x: st.x, y: st.y } })
    }
    startZoneTweens(tweens)
    if (newPlacements.some((st) => st.visible !== false)) fitAll(true)
  }
)

// ── Derived display data ────────────────────────────────────────────────────
function genderColor(g) {
  if (g === 'male') return store.graphSettings.maleColor
  if (g === 'female') return store.graphSettings.femaleColor
  return store.graphSettings.unknownColor
}

/** The gender in words — colour alone never carries it (WCAG 1.4.1). */
function genderWord(g) {
  if (g === 'male') return tr('data.gender.male')
  if (g === 'female') return tr('data.gender.female')
  return tr('a11y.groups.genderUnknown')
}

function trunc(s, n) {
  s = s || tr('groups.unnamed')
  return s.length > n ? s.slice(0, n - 1) + '…' : s
}

const factionById = computed(() => {
  const m = new Map()
  activeFactions.value.forEach((f) => m.set(f.id, f))
  return m
})

// Live display list for the zones (persisted position unless gliding/dragging).
// Approximate rendered width in Latin-letter units (CJK ≈ 1.9 letters).
function textUnits(s) {
  let u = 0
  for (const ch of s) u += /[\u2e80-\u9fff\uac00-\ud7af\uff00-\uffef]/.test(ch) ? 1.9 : 1
  return u
}

function zonesData(refresh = true) {
  return visibleFactions.value.map((f) => {
    const p = getZonePos(f)
    const count = (f.member_ids || []).length
    const label = trunc(defaultNameLabel(f.name), 18)
    return {
      id: f.id,
      x: p.x,
      y: p.y,
      r: factionRadius(count),
      shape: shapesWanted() ? shapeOf(f.id, refresh) : null,
      color: f.color,
      icon: f.icon,
      label,
      count,
      smart: !!f.smart, // a smart tag's group: the pill wears a wand
      // CJK glyphs are roughly twice as wide as Latin letters at this size.
      headerW: textUnits(label) * 7.2 + String(count).length * 7 + 44 + (f.smart ? 17 : 0)
    }
  })
}

const personById = computed(() => {
  const m = new Map()
  store.persons.forEach((p) => m.set(p.id, p))
  return m
})

// person id → visible-faction ids (active scene), built once per membership
// change. factionIdsOf used to scan every group's member list per call — and
// the hover dimming called it once per person per style sync (O(people ×
// memberships), ~4M comparisons at 2000 people).
const factionIdsByPerson = computed(() => {
  const m = new Map()
  for (const f of visibleFactions.value) {
    for (const pid of f.member_ids || []) {
      const list = m.get(pid)
      if (list) list.push(f.id)
      else m.set(pid, [f.id])
    }
  }
  return m
})
const NO_IDS = Object.freeze([])
/** Visible-faction ids for a person (active scenario) */
function factionIdsOf(personId) {
  return factionIdsByPerson.value.get(personId) || NO_IDS
}

// Static per-person display data — recomputed on membership changes only,
// never per simulation tick (the renderer reads it through a hook).
const nodeMeta = computed(() => {
  const m = new Map()
  for (const p of store.persons) {
    const ids = factionIdsOf(p.id)
    if (!ids.length) continue
    const colors = ids.map((fid) => factionById.value.get(fid)?.color).filter(Boolean)
    const spans = membershipArcSpans(colors.length)
    m.set(p.id, {
      color: genderColor(p.gender),
      imageUrl: p.primary_image ? api.getImageUrl(p.primary_image) || null : null,
      label: trunc(p.name, 14),
      factionIds: ids,
      multi: ids.length > 1,
      count: ids.length,
      arcs: spans.map((s, i) => ({ a0: s.a0, a1: s.a1, color: colors[i] }))
    })
  }
  return m
})

const unassigned = computed(() => {
  const assigned = new Set()
  visibleFactions.value.forEach((f) => (f.member_ids || []).forEach((pid) => assigned.add(pid)))
  return store.persons
    .filter((p) => !assigned.has(p.id))
    .slice()
    .sort((a, b) => (a.name || '').localeCompare(b.name || ''))
})

// The tray caps its chips — with thousands of unassigned people the sidebar
// member list (searchable, virtualized) is the better drag source anyway.
const TRAY_MAX = 60
const trayChips = computed(() => unassigned.value.slice(0, TRAY_MAX))
const trayOverflow = computed(() => Math.max(0, unassigned.value.length - TRAY_MAX))

const sharedCount = computed(() => {
  const seen = new Map()
  visibleFactions.value.forEach((f) =>
    (f.member_ids || []).forEach((pid) => seen.set(pid, (seen.get(pid) || 0) + 1))
  )
  let n = 0
  seen.forEach((count) => {
    if (count > 1) n++
  })
  return n
})

// ── Highlights (appearance only — never touches data) ──────────────────────
const activePersonId = computed(() => dragNode.value?.id || ghost.value?.id || hoverPersonId.value)

function personDimmed(id, factionIds) {
  if (activePersonId.value) {
    if (id === activePersonId.value) return false
    const mine = activeMemberZones.value
    return !factionIds.some((fid) => mine.has(fid))
  }
  if (hoverFactionId.value) {
    return !factionIds.includes(hoverFactionId.value)
  }
  if (focusActive.value) return focusDimmed(id)
  return false
}

// ── Focus pane (shared header toggle cluster): dim non-matching people ──────
const focusOpen = ref(false)
const legendOpen = ref(true)
const focusGender = ref('all') // 'all' | 'male' | 'female' | 'unknown'
const focusLife = ref('all') // 'all' | 'living' | 'deceased'
const genderFocusOpts = [
  { id: 'all', labelKey: 'groups.all' },
  { id: 'male', labelKey: 'data.gender.male', icon: 'mars' },
  { id: 'female', labelKey: 'data.gender.female', icon: 'venus' },
  { id: 'unknown', labelKey: 'groups.unknown', icon: 'circle-help' }
]
const lifeFocusOpts = [
  { id: 'all', labelKey: 'groups.all' },
  { id: 'living', labelKey: 'groups.living' },
  { id: 'deceased', labelKey: 'groups.remembered' }
]
const focusActive = computed(() => focusGender.value !== 'all' || focusLife.value !== 'all')
const focusPersonById = computed(() => {
  const m = new Map()
  store.persons.forEach((p) => m.set(p.id, p))
  return m
})
function focusDimmed(id) {
  const p = focusPersonById.value.get(id)
  if (!p) return false
  if (focusGender.value !== 'all') {
    const g = p.gender === 'male' || p.gender === 'female' ? p.gender : 'unknown'
    if (g !== focusGender.value) return true
  }
  if (focusLife.value !== 'all') {
    const dead = !!(p.death?.year && store.currentDate && p.death.year <= store.currentDate.year)
    if (focusLife.value === 'deceased' && !dead) return true
    if (focusLife.value === 'living' && dead) return true
  }
  return false
}

function zoneDimmed(fid) {
  if (dropTargetId.value) return fid !== dropTargetId.value && !isActiveMemberZone(fid)
  if (activePersonId.value) return !isActiveMemberZone(fid)
  if (hoverFactionId.value) return fid !== hoverFactionId.value
  return false
}

function zoneLit(fid) {
  return fid === hoverFactionId.value || (activePersonId.value && isActiveMemberZone(fid))
}

// The hovered / dragged person's groups (one Set per change, not per lookup).
const activeMemberZones = computed(
  () => new Set(activePersonId.value ? factionIdsOf(activePersonId.value) : NO_IDS)
)
function isActiveMemberZone(fid) {
  return activeMemberZones.value.has(fid)
}

// ── Per-item visual targets consumed (and tweened) by the renderer ──────────
function personVisual(id) {
  const factionIds = nodeMeta.value.get(id)?.factionIds || []
  const dimmed = personDimmed(id, factionIds)
  const grabbed = dragNode.value?.id === id
  const hovered = hoverPersonId.value === id
  const lit = hoverFactionId.value ? factionIds.includes(hoverFactionId.value) : false
  // The app-wide selection (profile, Directory, search…) rings here too, so
  // switching to Groups shows where the person you were looking at sits.
  const selected = store.selectedPersonId === id
  // An action-wheel mode's armed / anchored person wears the mode's ring.
  const ring = modeRing(id)
  return {
    opacity: dimmed ? 0.22 : 1,
    scale: ring ? 1.14 : hovered || grabbed ? 1.12 : lit || selected ? 1.08 : 1,
    grabbed,
    selected,
    lit,
    ring,
    tetherOp: dimmed ? 0.15 : 1
  }
}

function zoneVisual(id) {
  const lit = zoneLit(id)
  const droppable = id === dropTargetId.value
  return {
    opacity: zoneDimmed(id) ? 0.25 : 1,
    fillA: lit || droppable ? 0.16 : 0.07,
    ringA: lit ? 0.95 : 0.55,
    ringW: lit ? 2.4 : 1.6,
    dropA: droppable ? 1 : 0,
    pillHover: hoverPillId.value === id
  }
}

// Bright membership links for the hovered / dragged person.
function activeLinksData() {
  const pid = activePersonId.value
  // Venn: the membranes already show the memberships — no lines.
  if (!pid || isVenn.value) return []
  const n = nodeById.get(pid)
  if (!n) return []
  const out = []
  for (const fid of factionIdsOf(pid)) {
    const f = factionById.value.get(fid)
    if (!f) continue
    const p = getZonePos(f)
    out.push({ x1: n.x, y1: n.y, x2: p.x, y2: p.y, color: f.color })
  }
  return out
}

// ── Coordinate helpers ──────────────────────────────────────────────────────
function toWorld(e) {
  const rect = stageEl.value.getBoundingClientRect()
  return {
    x: (e.clientX - rect.left - tx.value) / k.value,
    y: (e.clientY - rect.top - ty.value) / k.value
  }
}

function toScreen(e) {
  const rect = stageEl.value.getBoundingClientRect()
  return { x: e.clientX - rect.left, y: e.clientY - rect.top }
}

/** Smallest visible zone containing the world point — the intended drop target
 *  (in Venn, "containing" means inside the membrane, lobes included). */
function zoneAt(w) {
  let best = null
  for (const z of zonesData(false)) {
    const inside = z.shape
      ? pointInShape(z.shape, z.x, z.y, w.x, w.y)
      : Math.hypot(z.x - w.x, z.y - w.y) <= z.r
    if (inside && (!best || z.r < best.r)) best = z
  }
  return best
}

function clampPopup(x, y, w, h) {
  return {
    px: Math.min(Math.max(8, x), Math.max(8, stageW.value - w - 8)),
    py: Math.min(Math.max(8, y), Math.max(8, stageH.value - h - 8))
  }
}

// ── Pointer routing: person > header pill > zone > pan ──────────────────────
// Every stage handler bails when the stage ref is gone: during the view-switch
// leave transition the DOM (and its listeners) outlives the component.
function onStageDown(e) {
  if (e.button !== 0 || !stageEl.value || !renderer) return
  cancelTween()
  // A live wheel mode: clicks are its verb (on click), a drag only pans.
  if (groupMode.value && !store.readOnly) return startPan(e)
  const w = toWorld(e)
  const person = renderer?.pickPerson(w.x, w.y)
  if (person) {
    startNodeDrag(person, e)
    return
  }
  const s = toScreen(e)
  const pill = renderer?.pillAt(s.x, s.y)
  const zid = pill ? pill.id : zoneAt(w)?.id
  if (zid) {
    startZoneDrag(zid, e)
    return
  }
  startPan(e)
}

function onStageHover(e) {
  if (!stageEl.value || !renderer) return
  wheelPointer = toScreen(e)
  if (assignAnchor.value) trackModeGhost(wheelPointer)
  if (panning.value || dragNode.value || zoneDrag || trayDrag) return
  const w = toWorld(e)
  const person = renderer?.pickPerson(w.x, w.y)
  if (person) {
    hoverPersonId.value = person.id
    hoverPillId.value = null
    hoverKind.value = 'person'
    return
  }
  hoverPersonId.value = null
  const s = toScreen(e)
  const pill = renderer?.pillAt(s.x, s.y)
  const zid = pill ? pill.id : zoneAt(w)?.id || null
  hoverPillId.value = pill ? pill.id : null
  hoverFactionId.value = zid
  hoverKind.value = zid ? 'zone' : null
}

function onStageLeave() {
  hoverPersonId.value = null
  hoverFactionId.value = null
  hoverPillId.value = null
  hoverKind.value = null
}

function onStageDblClick(e) {
  if (!stageEl.value || !renderer || groupMode.value) return
  const w = toWorld(e)
  const person = renderer?.pickPerson(w.x, w.y)
  if (person) {
    pPop.value = null
    store.selectPerson(person.id)
  }
}

// ── Pan & zoom ──────────────────────────────────────────────────────────────
let panStart = null
let suppressClick = false

function startPan(e) {
  panning.value = true
  panStart = { x: e.clientX, y: e.clientY, tx: tx.value, ty: ty.value, moved: false }
  window.addEventListener('pointermove', onPanMove)
  window.addEventListener('pointerup', onPanUp)
}

function onPanMove(e) {
  if (!panStart) return
  const dx = e.clientX - panStart.x
  const dy = e.clientY - panStart.y
  if (!panStart.moved && Math.hypot(dx, dy) > 4) panStart.moved = true
  if (!panStart.moved) return
  tx.value = panStart.tx + dx
  ty.value = panStart.ty + dy
  syncCam()
}

function onPanUp() {
  suppressClick = !!panStart?.moved
  panStart = null
  panning.value = false
  window.removeEventListener('pointermove', onPanMove)
  window.removeEventListener('pointerup', onPanUp)
}

function onWheel(e) {
  if (!stageEl.value) return
  cancelTween()
  const rect = stageEl.value.getBoundingClientRect()
  const mx = e.clientX - rect.left
  const my = e.clientY - rect.top
  const factor = Math.exp(-e.deltaY * 0.0022)
  const nk = Math.min(MAX_K, Math.max(MIN_K, k.value * factor))
  tx.value = mx - (mx - tx.value) * (nk / k.value)
  ty.value = my - (my - ty.value) * (nk / k.value)
  k.value = nk
  syncCam()
}

// Keyboard on the focused canvas (WCAG 2.1.1): arrows pan (Shift = bigger),
// + / - zoom, 0 fits everything. The bare keys honour singleKeyAllowed().
function onCanvasKeydown(e) {
  if (e.defaultPrevented || e.target !== overlayEl.value) return
  const dir = dirOfKey(e.key)
  if (dir) {
    if (e.ctrlKey || e.metaKey || e.altKey) return
    cancelTween()
    const { dx, dy } = panDelta(dir, e.shiftKey)
    tx.value += dx
    ty.value += dy
    syncCam()
    e.preventDefault()
    return
  }
  if (e.ctrlKey || e.metaKey || e.altKey) return
  if (!singleKeyAllowed(e)) return
  if (e.key === '+' || e.key === '=') zoomBy(1.3333)
  else if (e.key === '-' || e.key === '_') zoomBy(0.75)
  else if (e.key === '0') fitAll(true)
  else return
  e.preventDefault()
}

function onStageClick(e) {
  if (suppressClick) {
    suppressClick = false
    return
  }
  if (wheel.justClosed()) return // the click that picked a wheel slot
  fEdit.value = null
  pPop.value = null
  if (groupMode.value) groupModeClick(e)
}

// ── Right-click menus: person > header pill > zone > empty space ────────────
// Hit tests run once, on the event (same routing as a left press).
function onStageContext(e) {
  if (e.defaultPrevented || !stageEl.value || !renderer) return
  if (!e.target?.classList?.contains('fx-canvas')) return // panes / tray inside the stage
  fEdit.value = null
  pPop.value = null
  // Shift+F10 / the Menu key: no point under a pointer — the canvas menu.
  if (e.button !== 2) return openGroupsCanvasMenu(e)
  const w = toWorld(e)
  const person = renderer.pickPerson(w.x, w.y)
  if (person) return openGroupsPersonMenu(e, person.id, zoneAt(w)?.id)
  const s = toScreen(e)
  const pill = renderer.pillAt(s.x, s.y)
  const zid = pill ? pill.id : zoneAt(w)?.id
  if (zid) return openGroupMenu(e, zid)
  openGroupsCanvasMenu(e)
}

function openGroupsPersonMenu(e, id, zoneId) {
  store.selectPerson(id, { modal: false })
  const ro = store.readOnly
  const member = activeFactions.value.filter((f) => (f.member_ids || []).includes(id))
  // the group they were right-clicked in comes first
  member.sort((a, b) => (b.id === zoneId) - (a.id === zoneId))
  const addable = activeFactions.value.filter((f) => !(f.member_ids || []).includes(id))
  const extra = ro
    ? []
    : [
        ...member.map((f) => ({
          label: tr('ctx.groups.removeFrom', { group: defaultNameLabel(f.name) }),
          icon: 'user-minus',
          swatch: f.color,
          run: () => store.removePersonFromGroup(id, f.id)
        })),
        addable.length && {
          label: tr('groups.addToGroup'),
          icon: 'user-plus',
          items: addable.map((f) => ({
            label: defaultNameLabel(f.name),
            swatch: f.color,
            run: () => store.addPersonToGroup(id, f.id)
          }))
        }
      ]
  const m = personMenu(id, { extra, topic: 'groups' })
  openContextMenu(e, m.items, m.header)
}

async function renameGroup(f) {
  const name = await promptDialog({
    title: tr('ctx.groups.renameTitle'),
    label: tr('ctx.groups.renameLabel'),
    value: defaultNameLabel(f.name),
    placeholder: tr('groups.groupName'),
    confirmLabel: tr('ctx.project.renameConfirm'),
    icon: 'pencil',
    maxLength: 60
  })
  if (!name || name === f.name) return
  await store.updateGroup({ id: f.id, name, color: f.color, icon: f.icon })
}

/** Delete the group's tag everywhere (one undo step), like the tag manager. */
async function deleteGroupTag(f) {
  const name = defaultNameLabel(f.name)
  const count = (f.member_ids || []).length
  const ok = await confirmDialog({
    title: tr('confirm.deleteGroup', { name }),
    message: (count ? tr('confirm.deleteGroupBody', { count }) + ' ' : '') + tr('dialog.undoHint'),
    tone: 'danger'
  })
  if (!ok) return
  const res = await store.deleteTag(f.id)
  if (res?.success) undoToast(tr('groups.manage.tagDeleted', { name }), 'tags:delete')
}

function openGroupMenu(e, fid) {
  const f = factionById.value.get(fid)
  if (!f) return
  const ro = store.readOnly
  const hidden = f.visible === false
  openContextMenu(
    e,
    [
      !ro && {
        id: 'rename',
        label: tr('ctx.groups.rename'),
        icon: 'pencil',
        run: () => renameGroup(f)
      },
      !ro && {
        id: 'colour',
        label: tr('ctx.groups.recolour'),
        icon: 'palette',
        items: PRESET_COLORS.map((c, i) => ({
          label: tr(`ctx.graph.colours.${PRESET_COLOR_NAMES[i]}`),
          swatch: c,
          checked: (f.color || '').toLowerCase() === c,
          run: () => store.updateGroup({ id: f.id, name: f.name, color: c, icon: f.icon })
        }))
      },
      !ro && {
        id: 'effect',
        label: tr('ctx.groups.effect'),
        icon: 'sparkles',
        run: () => store.openAuras({ kind: 'tag', id: f.id })
      },
      { separator: true },
      {
        id: 'visible',
        label: hidden ? tr('ctx.groups.show') : tr('ctx.groups.hide'),
        icon: hidden ? 'eye' : 'eye-off',
        run: () => toggleVisible(f)
      },
      !ro && {
        id: 'unplace',
        label: tr('ctx.groups.remove'),
        icon: 'layers',
        run: () => store.unplaceGroup(f.id)
      },
      !ro && {
        id: 'manage',
        label: tr('ctx.groups.manage'),
        icon: 'tags',
        run: () => (manageOpen.value = true)
      },
      { separator: true },
      docsEntry('groups#zones'),
      docsEntry('tags'),
      !ro && { separator: true },
      !ro && {
        id: 'delete',
        label: tr('ctx.groups.deleteTag'),
        icon: 'trash-2',
        danger: true,
        run: () => deleteGroupTag(f)
      }
    ],
    {
      title: defaultNameLabel(f.name),
      subtitle: tr('ctx.groups.members', { n: (f.member_ids || []).length }),
      color: f.color,
      icon: f.icon || 'groups'
    }
  )
}

function openGroupsCanvasMenu(e) {
  const ro = store.readOnly
  openContextMenu(e, [
    !ro && {
      id: 'add-person',
      label: tr('ctx.addPerson'),
      icon: 'user-plus',
      run: () => store.openForm()
    },
    !ro && {
      id: 'new-group',
      label: tr('groups.newGroup'),
      icon: 'plus',
      run: handleCreateFaction
    },
    !ro && {
      id: 'manage',
      label: tr('ctx.groups.manage'),
      icon: 'tags',
      run: () => (manageOpen.value = true)
    },
    { separator: true },
    {
      id: 'zones',
      label: tr('ctx.groups.zones'),
      icon: 'circle-dashed',
      items: ZONE_STYLES.map((s) => ({
        label: tr(`ctx.groups.${s.id}`),
        icon: s.icon,
        checked: store.groupsSettings.zoneStyle === s.id,
        run: () => setZoneStyle(s.id)
      }))
    },
    visibleFactions.value.length > 1 && {
      id: 'arrange',
      label: tr('ctx.groups.arrange'),
      icon: 'sparkles',
      run: autoArrange
    },
    activeFactions.value.length && {
      id: 'fit',
      label: tr('ctx.canvas.fit'),
      icon: 'maximize',
      run: () => fitAll(true)
    },
    !ro && {
      id: 'new-scene',
      label: tr('ctx.canvas.newScene'),
      icon: 'layers',
      run: () => addScenario(false)
    },
    { separator: true },
    {
      id: 'style',
      label: tr('ctx.styleView'),
      icon: 'style',
      run: () => store.toggleSettings(true, { layer: 'view' })
    },
    { separator: true },
    docsEntry('groups')
  ])
}

// ── Smooth tween for zoom buttons / fit ─────────────────────────────────────
let tweenRaf = 0
function cancelTween() {
  if (tweenRaf) {
    cancelAnimationFrame(tweenRaf)
    tweenRaf = 0
  }
}

function tweenView(targetK, targetTx, targetTy, ms = 340) {
  cancelTween()
  const s = { k: k.value, tx: tx.value, ty: ty.value }
  const t0 = performance.now()
  const ease = (t) => 1 - Math.pow(1 - t, 3)
  const step = (now) => {
    const t = Math.min(1, (now - t0) / ms)
    const e = ease(t)
    k.value = s.k + (targetK - s.k) * e
    tx.value = s.tx + (targetTx - s.tx) * e
    ty.value = s.ty + (targetTy - s.ty) * e
    syncCam()
    tweenRaf = t < 1 ? requestAnimationFrame(step) : 0
  }
  tweenRaf = requestAnimationFrame(step)
}

function zoomBy(factor) {
  const nk = Math.min(MAX_K, Math.max(MIN_K, k.value * factor))
  const cx = stageW.value / 2
  const cy = stageH.value / 2
  tweenView(nk, cx - (cx - tx.value) * (nk / k.value), cy - (cy - ty.value) * (nk / k.value))
}

// Fit uses the persisted (target) faction positions, so fitting during a
// glide frames the final layout rather than a mid-animation snapshot.
function fitAll(animate = false) {
  if (!stageW.value) return
  const fs = visibleFactions.value
  if (!fs.length) {
    if (animate) tweenView(1, stageW.value / 2, stageH.value / 2)
    else {
      k.value = 1
      tx.value = stageW.value / 2
      ty.value = stageH.value / 2
      syncCam()
    }
    return
  }
  let minX = Infinity,
    minY = Infinity,
    maxX = -Infinity,
    maxY = -Infinity
  for (const f of fs) {
    const base = factionRadius((f.member_ids || []).length)
    const shape = isVenn.value ? shapeOf(f.id) : null
    // a membrane's lobes can reach past its disc (approximated as a circle)
    const r = shape ? Math.min(shapeExtent(shape), base * 2.2) : base
    minX = Math.min(minX, f.x - r)
    minY = Math.min(minY, f.y - r - 44) // room for the header pill
    maxX = Math.max(maxX, f.x + r)
    maxY = Math.max(maxY, f.y + r)
  }
  const w = Math.max(200, maxX - minX)
  const h = Math.max(200, maxY - minY)
  const nk = Math.min(
    MAX_K,
    Math.max(MIN_K, Math.min((stageW.value - 120) / w, (stageH.value - 140) / h))
  )
  const ntx = stageW.value / 2 - ((minX + maxX) / 2) * nk
  const nty = stageH.value / 2 - ((minY + maxY) / 2) * nk
  if (animate) tweenView(nk, ntx, nty)
  else {
    k.value = nk
    tx.value = ntx
    ty.value = nty
    syncCam()
  }
}

// ── Image export ────────────────────────────────────────────────────────────
// Capture the whole stage, fit-all, at the requested pixel size (mirrors
// fitAll()'s zone bounds but against the export dimensions, with margins that
// scale with the output instead of the on-screen clamp).
function exportImage({ width, height, light = null }) {
  const fs = visibleFactions.value
  if (!renderer || (!fs.length && !simNodes.length)) return null
  let minX = Infinity,
    minY = Infinity,
    maxX = -Infinity,
    maxY = -Infinity
  for (const f of fs) {
    const p = getZonePos(f)
    const r = factionRadius((f.member_ids || []).length)
    minX = Math.min(minX, p.x - r)
    minY = Math.min(minY, p.y - r - 44) // room for the header pill
    maxX = Math.max(maxX, p.x + r)
    maxY = Math.max(maxY, p.y + r)
  }
  for (const n of simNodes) {
    minX = Math.min(minX, n.x - 30)
    minY = Math.min(minY, n.y - 30)
    maxX = Math.max(maxX, n.x + 30)
    maxY = Math.max(maxY, n.y + 40)
  }
  const w = Math.max(200, maxX - minX)
  const h = Math.max(200, maxY - minY)
  const maxK = Math.max(3, (2.5 * width) / 1200)
  const nk = Math.max(0.02, Math.min(maxK, Math.min((width * 0.9) / w, (height * 0.9) / h)))
  const transform = {
    x: width / 2 - ((minX + maxX) / 2) * nk,
    y: height / 2 - ((minY + maxY) / 2) * nk,
    k: nk
  }
  return renderer.exportFrame({ width, height, transform, light })
}

defineExpose({ exportImage })

// ── Faction ring dragging ───────────────────────────────────────────────────
let zoneDrag = null

function startZoneDrag(fid, e) {
  const f = factionById.value.get(fid)
  if (!f) return
  zoneTweens.delete(fid) // a grab overrides any running glide for this ring
  const p = getZonePos(f)
  const w = toWorld(e)
  zoneDrag = { f, offX: w.x - p.x, offY: w.y - p.y, startX: p.x, startY: p.y, moved: false }
  sim?.alphaTarget(0.35).restart()
  window.addEventListener('pointermove', onZoneMove)
  window.addEventListener('pointerup', onZoneUp)
}

function onZoneMove(e) {
  if (!zoneDrag) return
  const w = toWorld(e)
  const nx = w.x - zoneDrag.offX
  const ny = w.y - zoneDrag.offY
  if (!zoneDrag.moved && Math.hypot(nx - zoneDrag.startX, ny - zoneDrag.startY) > 3 / k.value) {
    zoneDrag.moved = true
  }
  if (!zoneDrag.moved) return
  const p = zonePos.get(zoneDrag.f.id)
  if (p) {
    p.x = nx
    p.y = ny
    repaint()
  }
}

function onZoneUp(e) {
  window.removeEventListener('pointermove', onZoneMove)
  window.removeEventListener('pointerup', onZoneUp)
  if (!zoneDrag) return
  const { f, moved } = zoneDrag
  zoneDrag = null
  sim?.alphaTarget(0)
  // The click that follows this pointerup bubbles to the stage and would
  // close whatever we just opened — suppress it either way
  suppressClick = true
  if (moved) {
    const p = zonePos.get(f.id)
    if (p) {
      store.recordGroupMoves([f.id]) // Ctrl+Z glides the ring back
      store.moveGroup(f.id, Math.round(p.x), Math.round(p.y))
    }
  } else if (!store.readOnly) {
    openFactionEdit(f.id, e)
  }
}

// ── Person node dragging ────────────────────────────────────────────────────
let nodeDrag = null

function startNodeDrag(n, e) {
  nodeDrag = { n, moved: false, downX: e.clientX, downY: e.clientY }
  window.addEventListener('pointermove', onNodeMove)
  window.addEventListener('pointerup', onNodeUp)
}

function onNodeMove(e) {
  if (!nodeDrag) return
  const w = toWorld(e)
  if (!nodeDrag.moved && Math.hypot(w.x - nodeDrag.n.x, w.y - nodeDrag.n.y) > 4 / k.value) {
    nodeDrag.moved = true
    dragNode.value = nodeDrag.n
    sim?.alphaTarget(0.35).restart()
  }
  if (!nodeDrag.moved) return
  nodeDrag.n.fx = w.x
  nodeDrag.n.fy = w.y
  dropTargetId.value = zoneAt(w)?.id || null
}

function onNodeUp(e) {
  window.removeEventListener('pointermove', onNodeMove)
  window.removeEventListener('pointerup', onNodeUp)
  if (!nodeDrag) return
  const { n, moved } = nodeDrag
  nodeDrag = null
  dragNode.value = null
  dropTargetId.value = null
  suppressClick = true
  if (!moved) {
    openPersonPopup(n.id, e)
    return
  }
  const w = toWorld(e)
  const z = zoneAt(w)
  const memberships = factionIdsOf(n.id)
  n.fx = null
  n.fy = null
  sim?.alphaTarget(0)
  if (store.readOnly) return // visiting: people spring back, nothing is written
  if (z && !memberships.includes(z.id)) {
    // Dropped into a new camp — join it (existing memberships are kept;
    // remove via the person popup)
    store.addPersonToGroup(n.id, z.id)
    renderer?.inkRipple(w.x, w.y, z.color) // 水墨: ink spreading in water (no-op otherwise)
  } else if (!z && memberships.length === 1) {
    // Deliberately pulled out of their only faction — back to the tray
    store.removePersonFromGroup(n.id, memberships[0])
  }
  // Multi-faction people dropped in open space just spring back — no
  // accidental data loss from a sloppy drag.
}

// ── Tray chip dragging (assign someone new) ─────────────────────────────────
let trayDrag = null

function onTrayChipDown(p, e) {
  if (e.button !== 0) return
  trayDrag = { p, moved: false }
  window.addEventListener('pointermove', onTrayMove)
  window.addEventListener('pointerup', onTrayUp)
}

function onTrayMove(e) {
  if (!trayDrag) return
  if (!trayDrag.moved) trayDrag.moved = true
  const rect = stageEl.value.getBoundingClientRect()
  const over =
    e.clientX >= rect.left &&
    e.clientX <= rect.right &&
    e.clientY >= rect.top &&
    e.clientY <= rect.bottom
  const w = toWorld(e)
  ghost.value = {
    id: trayDrag.p.id,
    label: trunc(trayDrag.p.name, 14),
    color: genderColor(trayDrag.p.gender),
    x: w.x,
    y: w.y,
    over
  }
  dropTargetId.value = over ? zoneAt(w)?.id || null : null
}

// Keyboard / assistive-tech activation of a tray chip (click with no pointer,
// detail 0): open the person popup, which holds the no-drag "add to group" picker.
// A real mouse click is the tap handled in onTrayUp (it opens the profile).
function onTrayChipClick(p, e) {
  if (e.detail !== 0) return
  const el = e.currentTarget
  const r = el.getBoundingClientRect()
  const s = stageEl.value.getBoundingClientRect()
  fEdit.value = null
  const { px, py } = clampPopup(r.left - s.left, r.top - s.top - 230, 240, 220)
  pPop.value = { id: p.id, px, py }
}

function onTrayUp(e) {
  window.removeEventListener('pointermove', onTrayMove)
  window.removeEventListener('pointerup', onTrayUp)
  if (!trayDrag) return
  const { p, moved } = trayDrag
  trayDrag = null
  ghost.value = null
  const target = dropTargetId.value
  dropTargetId.value = null
  if (!moved) {
    if (groupMode.value && groupModePerson(p.id)) return // a live wheel mode takes the tap
    store.selectPerson(p.id)
    return
  }
  if (target) {
    const w = toWorld(e)
    pendingSpawn = { id: p.id, x: w.x, y: w.y }
    store.addPersonToGroup(p.id, target)
    renderer?.inkRipple(w.x, w.y, factionById.value.get(target)?.color)
  }
}

// ── Member-list drag-in (HTML5 dnd from the right sidebar) ─────────────────
function onSidebarDragOver(e) {
  const pid = store.draggingPersonId
  if (!pid || !stageEl.value) return
  e.dataTransfer.dropEffect = 'copy'
  const w = toWorld(e)
  // Only ghost people who aren't already on stage — assigned people get the
  // drop-ring highlight without a duplicate avatar
  if (!nodeById.has(pid)) {
    const p = personById.value.get(pid)
    if (p) {
      ghost.value = {
        id: pid,
        label: trunc(p.name, 14),
        color: genderColor(p.gender),
        x: w.x,
        y: w.y,
        over: true
      }
    }
  }
  dropTargetId.value = zoneAt(w)?.id || null
}

function onSidebarDragLeave(e) {
  if (!store.draggingPersonId) return
  if (e.relatedTarget && stageEl.value?.contains(e.relatedTarget)) return
  ghost.value = null
  dropTargetId.value = null
}

function onSidebarDrop(e) {
  const pid = store.draggingPersonId || e.dataTransfer.getData('text/plain')
  ghost.value = null
  const target = dropTargetId.value
  dropTargetId.value = null
  if (!pid || !target || !stageEl.value || store.readOnly) return
  const f = factionById.value.get(target)
  if (!f || (f.member_ids || []).includes(pid)) return
  const w = toWorld(e)
  if (!nodeById.has(pid)) pendingSpawn = { id: pid, x: w.x, y: w.y }
  store.addPersonToGroup(pid, target)
  renderer?.inkRipple(w.x, w.y, f.color)
}

// A smart tag's rule was just saved: its group's pill does one soft shimmer.
watch(
  () => store.tagShimmer,
  (s) => {
    if (s) renderer?.shimmerZone(s.id)
  }
)

// Ghost/highlight must not outlive an aborted sidebar drag (Esc, drop outside)
watch(
  () => store.draggingPersonId,
  (pid) => {
    if (!pid && !trayDrag) {
      ghost.value = null
      dropTargetId.value = null
    }
  }
)

// ── Faction create / edit / arrange ─────────────────────────────────────────
// Tag & trait manager: tags it puts on the stage land at the view centre.
const manageOpen = ref(false)
const viewCenter = () => ({
  x: (stageW.value / 2 - tx.value) / k.value,
  y: (stageH.value / 2 - ty.value) / k.value
})
watch(
  () => props.active,
  (on) => {
    if (!on) {
      manageOpen.value = false
      newSceneOpen.value = false
    }
  }
)

async function handleCreateFaction() {
  const cx = (stageW.value / 2 - tx.value) / k.value
  const cy = (stageH.value / 2 - ty.value) / k.value
  const pos = nextFactionPosition(activeFactions.value, cx, cy)
  const res = await store.createGroup({
    name: tr('groups.defaultGroupName', { n: activeFactions.value.length + 1 }),
    color: PRESET_COLORS[activeFactions.value.length % PRESET_COLORS.length],
    icon: ICON_PRESETS[activeFactions.value.length % ICON_PRESETS.length],
    x: Math.round(pos.x),
    y: Math.round(pos.y)
  })
  if (res?.success) {
    openFactionEdit(res.data.id, null)
  }
}

function openFactionEdit(fid, e) {
  const f = factionById.value.get(fid)
  if (!f) return
  pPop.value = null
  const s = e ? toScreen(e) : { x: stageW.value / 2 - 130, y: stageH.value / 2 - 160 }
  const { px, py } = clampPopup(s.x + 12, s.y + 12, 260, 400)
  fEdit.value = {
    id: f.id,
    name: f.name,
    color: f.color,
    icon: f.icon,
    px,
    py
  }
  nextTick(() => fEditNameRef.value?.focus())
}

async function saveFactionEdit() {
  if (!fEdit.value) return
  const { id, name, color, icon } = fEdit.value
  fEdit.value = null
  await store.updateGroup({
    id,
    name: name.trim() || tr('groups.unnamedGroup'),
    color,
    icon
  })
}

async function handleDeleteFaction() {
  if (!fEdit.value) return
  const f = factionById.value.get(fEdit.value.id)
  const count = (f?.member_ids || []).length
  const ok = await confirmDialog({
    title: tr('confirm.deleteGroup', { name: defaultNameLabel(f?.name) }),
    message: count ? tr('confirm.deleteGroupBody', { count }) : tr('dialog.undoHint'),
    tone: 'danger'
  })
  if (!ok || !fEdit.value) return
  const id = fEdit.value.id
  fEdit.value = null
  await store.deleteGroup(id)
}

function toggleVisible(f) {
  hoverFactionId.value = null
  store.setGroupVisible(f.id, f.visible === false)
}

async function autoArrange() {
  const cx = (stageW.value / 2 - tx.value) / k.value
  const cy = (stageH.value / 2 - ty.value) / k.value
  // Venn: groups that share people slide into overlap, strangers keep apart.
  const placed = isVenn.value
    ? arrangeVenn(vennDiscs(), cx, cy, { pad: MEMBER_PAD })
    : arrangeInRing(visibleFactions.value, cx, cy)
  store.recordGroupMoves(
    placed.map((p) => p.id),
    'layout'
  )
  startZoneTweens(
    placed.map((p) => {
      const cur = zonePos.get(p.id) || { x: p.x, y: p.y }
      return { id: p.id, from: cur, to: { x: p.x, y: p.y } }
    })
  )
  await Promise.all(placed.map((p) => store.moveGroup(p.id, Math.round(p.x), Math.round(p.y))))
  fitAll(true)
}

// ── Action wheel: edit modes (hold W, or Tab on the pointer-focused canvas) ──
// The graph's radial menu with the Groups catalog (wheel/groupsWheel.ts). A live
// mode turns plain clicks into its verb (drags pan instead of moving people);
// the HUD names it, Esc / a quick tap of the key leaves it. Every verb is an
// existing store action. Layout per project: the `wheelSlots:groups` setting.
const groupMode = ref(null) // the running resolved slot, or null
const assignAnchor = ref(null) // assign: the person picked first
const deleteArm = ref(null) // delete: the person awaiting the confirm click
const addBubble = ref(null) // add: { sx, sy, wx, wy, groupId, value }
const addInputEl = ref(null)
const modeGhost = ref(null) // assign: anchor → cursor line, screen px
let wheelPointer = null
let deleteArmTimer = null

const groupsWheelSlots = computed(() =>
  resolveGroupsSlots(store.wheelSlotsFor('groups'), {
    t: tr,
    tagById: new Map(store.tags.map((tg) => [tg.id, tg])),
    noun: nounLabel(store.noun).toLowerCase(),
    tagLabel: defaultNameLabel,
    hasIcon,
    readOnly: store.readOnly
  })
)
const groupsRailModes = computed(() => railModes(groupsWheelSlots.value))
// The live resolved slot (labels follow a language switch while the mode runs).
const liveGroupMode = computed(() => {
  const m = groupMode.value
  return (m && groupsWheelSlots.value.find((x) => x.id === m.id)) || m
})
const groupModeHint = computed(() => {
  const m = liveGroupMode.value
  if (!m) return null
  if (m.kind === 'assign' && assignAnchor.value)
    return tr('viewWheel.groups.assign.next', { name: personName(assignAnchor.value) })
  if (m.kind === 'delete' && deleteArm.value) return tr('graph.hud.deleteConfirm')
  return m.hint
})

const wheel = useActionWheel({
  view: 'groups',
  slots: () => groupsWheelSlots.value,
  containerEl: stageEl,
  tabTarget: () => overlayEl.value,
  pointer: () => wheelPointer,
  isActive: () => props.active && store.activeView === 'groups',
  blocked: () =>
    !!addBubble.value ||
    !!fEdit.value ||
    manageOpen.value ||
    newSceneOpen.value ||
    !!document.querySelector('.dh-backdrop'),
  activeId: () => groupMode.value?.id || null,
  activate: activateGroupMode,
  exit: exitGroupMode
})
const { wheelConfigOpen, wheelConfigSlot } = wheel

function activateGroupMode(m) {
  if (groupMode.value?.id === m.id) return exitGroupMode() // the running mode again: off
  resetModeGesture()
  groupMode.value = m
  fEdit.value = null
  pPop.value = null
}
function exitGroupMode() {
  resetModeGesture()
  groupMode.value = null
}
function resetModeGesture() {
  assignAnchor.value = null
  modeGhost.value = null
  addBubble.value = null
  disarmDelete()
}
function disarmDelete() {
  if (deleteArmTimer) clearTimeout(deleteArmTimer)
  deleteArmTimer = null
  if (deleteArm.value) {
    deleteArm.value = null
    renderer?.markStylesDirty()
  }
}
watch([assignAnchor, deleteArm], () => renderer?.markStylesDirty())
watch(
  () => props.active,
  (on) => {
    if (on) return
    wheel.dispose()
    exitGroupMode()
  }
)
// Visiting a tree read-only: no edit mode may stay live.
watch(
  () => store.readOnly,
  (ro) => {
    if (ro) exitGroupMode()
  }
)

function personName(id) {
  return personById.value.get(id)?.name || tr('graph.flash.node')
}
function groupName(id) {
  return defaultNameLabel(factionById.value.get(id)?.name)
}
/** The armed / anchored ring colour for a person (personVisual reads it). */
function modeRing(id) {
  if (deleteArm.value === id) return '#ef5350'
  if (assignAnchor.value === id) return liveGroupMode.value?.color || null
  return null
}

/** A plain click while a mode is live (stage). */
function groupModeClick(e) {
  const m = groupMode.value
  if (!m || !renderer || store.readOnly) return
  const w = toWorld(e)
  const sp = toScreen(e)
  const person = renderer.pickPerson(w.x, w.y)
  const pill = renderer.pillAt(sp.x, sp.y)
  const zid = pill ? pill.id : zoneAt(w)?.id || null
  if (addBubble.value) {
    commitAddBubble(!!addBubble.value.value.trim())
    return
  }
  // Assign's second click lands on a group — even over one of its members.
  if (m.kind === 'assign' && assignAnchor.value && zid && person?.id !== assignAnchor.value)
    return assignTo(zid, w)
  if (person) return groupModePerson(person.id, zid, w)
  if (m.target === 'person' || (m.kind === 'assign' && !assignAnchor.value)) {
    disarmDelete()
    assignAnchor.value = null
    modeGhost.value = null
    return wheel.showFlash(m.icon, tr('viewWheel.groups.flash.clickPerson', { noun: nounLower() }))
  }
  if (m.target === 'space') {
    if (zid && m.kind !== 'add')
      return wheel.showFlash(m.icon, tr('viewWheel.groups.flash.emptySpot'))
    if (m.kind === 'add') return openAddBubble(sp, w, zid, m)
    if (m.kind === 'newGroup') return newGroupAt(w, e)
    if (m.kind === 'place') return placeMenuAt(w, e)
    return
  }
  // group-targeting verbs (and assign's second click)
  if (!zid) return wheel.showFlash(m.icon, tr('viewWheel.groups.flash.clickGroup'))
  const f = factionById.value.get(zid)
  if (!f) return
  if (m.kind === 'assign') return assignTo(zid, w)
  if (m.kind === 'paint') {
    if ((f.color || '').toLowerCase() === (m.color || '').toLowerCase())
      return wheel.showFlash(m.icon, tr('viewWheel.groups.flash.samePaint'))
    store.updateGroup({ id: f.id, name: f.name, color: m.color, icon: f.icon })
    renderer?.inkRipple(w.x, w.y, m.color)
    return wheel.showFlash(m.icon, tr('viewWheel.groups.flash.painted', { group: groupName(f.id) }))
  }
  if (m.kind === 'unplace') {
    const name = groupName(f.id)
    hoverFactionId.value = null
    store.unplaceGroup(f.id)
    return wheel.showFlash(m.icon, tr('viewWheel.groups.flash.unplaced', { group: name }))
  }
  if (m.kind === 'edit') return openFactionEdit(f.id, e)
}

/** A person was clicked (on the stage, or a tray chip) in a live mode.
 *  Returns false when the mode has nothing to do with people. */
function groupModePerson(id, zid = null, w = null) {
  const m = groupMode.value
  if (!m || store.readOnly) return false
  switch (m.kind) {
    case 'assign':
      if (assignAnchor.value === id) {
        assignAnchor.value = null
        modeGhost.value = null
      } else assignAnchor.value = id
      return true
    case 'remove': {
      const left = groupToLeave(factionIdsOf(id), zid)
      if (!left) {
        const any = factionIdsOf(id).length
        wheel.showFlash(
          m.icon,
          tr(any ? 'viewWheel.groups.flash.clickInside' : 'viewWheel.groups.flash.noGroup', {
            name: personName(id)
          })
        )
        return true
      }
      store.removePersonFromGroup(id, left)
      wheel.showFlash(
        m.icon,
        tr('viewWheel.groups.flash.left', { name: personName(id), group: groupName(left) })
      )
      return true
    }
    case 'join': {
      const tagId = m.slot?.tagId
      if (!tagId) return true
      const has = (store.tagsOf.get(id) || []).some((tg) => tg.id === tagId)
      if (has) store.removePersonFromGroup(id, tagId)
      else {
        if (w) pendingSpawn = { id, x: w.x, y: w.y }
        store.addPersonToGroup(id, tagId)
      }
      wheel.showFlash(
        m.icon,
        tr(has ? 'graph.flash.tagRemoved' : 'graph.flash.tagAdded', { tag: m.label })
      )
      return true
    }
    case 'delete':
      if (deleteArm.value === id) {
        disarmDelete()
        deletePersonNow(id)
      } else {
        disarmDelete()
        deleteArm.value = id
        deleteArmTimer = setTimeout(disarmDelete, 2600)
      }
      return true
    default:
      if (m.target === 'space') wheel.showFlash(m.icon, tr('viewWheel.groups.flash.emptySpot'))
      else if (m.target === 'group')
        wheel.showFlash(m.icon, tr('viewWheel.groups.flash.clickGroup'))
      return true
  }
}

async function deletePersonNow(id) {
  const name = personName(id)
  const res = await store.deletePerson(id)
  if (res?.success) wheel.showFlash('trash-2', tr('toasts.deletedPerson', { name }))
}

function assignTo(zid, w) {
  const id = assignAnchor.value
  assignAnchor.value = null
  modeGhost.value = null
  if (!id) return
  if (factionIdsOf(id).includes(zid)) {
    wheel.showFlash('log-in', tr('viewWheel.groups.flash.already', { name: personName(id) }))
    return
  }
  if (!nodeById.has(id)) pendingSpawn = { id, x: w.x, y: w.y }
  store.addPersonToGroup(id, zid)
  renderer?.inkRipple(w.x, w.y, factionById.value.get(zid)?.color)
  wheel.showFlash(
    'log-in',
    tr('viewWheel.groups.flash.joined', { name: personName(id), group: groupName(zid) })
  )
}

async function newGroupAt(w, e) {
  const n = activeFactions.value.length
  const res = await store.createGroup({
    name: tr('groups.defaultGroupName', { n: n + 1 }),
    color: PRESET_COLORS[n % PRESET_COLORS.length],
    icon: ICON_PRESETS[n % ICON_PRESETS.length],
    x: Math.round(w.x),
    y: Math.round(w.y)
  })
  if (res?.success) openFactionEdit(res.data.id, e)
}

function placeMenuAt(w, e) {
  const placed = new Set(activeFactions.value.map((f) => f.id))
  const free = store.tags.filter((tg) => !placed.has(tg.id))
  if (!free.length) return wheel.showFlash('layers', tr('viewWheel.groups.flash.allPlaced'))
  openContextMenu(
    e,
    free.map((tg) => ({
      id: 'place:' + tg.id,
      label: defaultNameLabel(tg.label),
      swatch: tg.color || undefined,
      run: () => store.placeGroup(tg.id, Math.round(w.x), Math.round(w.y))
    })),
    { title: tr('viewWheel.groups.place.label'), icon: 'layers' }
  )
}

function nounLower() {
  return nounLabel(store.noun).toLowerCase()
}
function openAddBubble(sp, w, zid, m) {
  addBubble.value = {
    sx: Math.min(Math.max(110, sp.x), stageW.value - 110),
    sy: Math.max(70, sp.y),
    wx: w.x,
    wy: w.y,
    groupId: zid,
    color: (zid && factionById.value.get(zid)?.color) || m.color,
    value: ''
  }
  nextTick(() => addInputEl.value?.focus())
}
async function commitAddBubble(ok) {
  const b = addBubble.value
  addBubble.value = null
  const name = (b?.value || '').trim()
  if (!ok || !b || !name) return
  // One write, one undo step: the person is created already in the group.
  const res = await store.createPerson(
    { name, ...(b.groupId ? { tag_ids: [b.groupId] } : {}) },
    { onCreated: (id) => (pendingSpawn = { id, x: b.wx, y: b.wy }) }
  )
  if (!res?.success) return
  if (b.groupId) {
    renderer?.inkRipple(b.wx, b.wy, b.color)
    wheel.showFlash(
      'user-plus',
      tr('viewWheel.groups.flash.joined', { name, group: groupName(b.groupId) })
    )
  } else wheel.showFlash('user-plus', tr('viewWheel.groups.flash.added', { name }))
}

/** Assign mode's ghost line follows the cursor from the anchor person. */
function trackModeGhost(sp) {
  const id = assignAnchor.value
  const n = id ? nodeById.get(id) : null
  modeGhost.value = n
    ? { x1: n.x * k.value + tx.value, y1: n.y * k.value + ty.value, x2: sp.x, y2: sp.y }
    : null
}

/** Esc's layers for this view: wheel → bubble → half-done gesture → mode. */
function onGroupsEscape(e) {
  if (e.key !== 'Escape' || !props.active || store.activeView !== 'groups') return
  if (store.modalOpen || store.formOpen) return
  let consumed = true
  if (wheel.escape()) {
    /* the wheel's editor / the open wheel */
  } else if (addBubble.value) addBubble.value = null
  else if (assignAnchor.value || deleteArm.value) {
    assignAnchor.value = null
    modeGhost.value = null
    disarmDelete()
  } else if (groupMode.value && !fEdit.value && !pPop.value) exitGroupMode()
  else consumed = false
  if (consumed) {
    e.preventDefault()
    e.stopImmediatePropagation()
  }
}

// ── Person popup ────────────────────────────────────────────────────────────
function openPersonPopup(id, e) {
  fEdit.value = null
  const s = toScreen(e)
  const { px, py } = clampPopup(s.x + 12, s.y + 12, 240, 220)
  pPop.value = { id, px, py }
}

const pPopPerson = computed(() => (pPop.value ? personById.value.get(pPop.value.id) : null))
const pPopMemberships = computed(() =>
  pPop.value ? activeFactions.value.filter((f) => (f.member_ids || []).includes(pPop.value.id)) : []
)
const pPopAddable = computed(() =>
  pPop.value
    ? activeFactions.value.filter((f) => !(f.member_ids || []).includes(pPop.value.id))
    : []
)

const popAddId = ref('')
const fEditEl = ref(null)
const pPopEl = ref(null)
// Escape closes both popups; focus goes back to whatever opened them.
useModalA11y(fEditEl, { onClose: () => (fEdit.value = null) })
useModalA11y(pPopEl, { onClose: () => (pPop.value = null) })
watch(pPop, () => (popAddId.value = ''))

function onAddToFaction() {
  const fid = popAddId.value
  popAddId.value = ''
  if (fid && pPop.value) {
    const f = factionById.value.get(fid)
    store.addPersonToGroup(pPop.value.id, fid)
    announce(
      tr('a11y.groups.added', {
        name: pPopPerson.value?.name || tr('groups.unnamed'),
        group: defaultNameLabel(f?.name || '')
      })
    )
  }
}

// ── Text alternative: groups → members, capped, + the no-drag add form ────────
const ALT_MEMBER_CAP = 300
const altGroups = computed(() => {
  let budget = ALT_MEMBER_CAP
  return activeFactions.value.map((f) => {
    const ids = f.member_ids || []
    const shown = ids.slice(0, Math.max(0, budget))
    budget -= shown.length
    return {
      id: f.id,
      name: defaultNameLabel(f.name),
      hidden: f.visible === false,
      total: ids.length,
      more: ids.length - shown.length,
      members: shown.map((id) => {
        const p = personById.value.get(id)
        return `${p?.name || tr('groups.unnamed')} (${genderWord(p?.gender)})`
      })
    }
  })
})
const altOverflow = computed(() => altGroups.value.reduce((n, g) => n + g.more, 0))
const ALT_PEOPLE_CAP = 500
const altPeople = computed(() =>
  store.persons
    .slice()
    .sort((a, b) => (a.name || '').localeCompare(b.name || ''))
    .slice(0, ALT_PEOPLE_CAP)
)
const altPerson = ref('')
const altGroup = ref('')
async function altAddToGroup() {
  if (!altPerson.value || !altGroup.value) return
  const p = personById.value.get(altPerson.value)
  const f = factionById.value.get(altGroup.value)
  await store.addPersonToGroup(altPerson.value, altGroup.value)
  announce(
    tr('a11y.groups.added', {
      name: p?.name || tr('groups.unnamed'),
      group: defaultNameLabel(f?.name || '')
    })
  )
  altPerson.value = ''
}

function openPersonProfile() {
  if (!pPop.value) return
  store.selectPerson(pPop.value.id)
  pPop.value = null
}

// ── Scenario bar ────────────────────────────────────────────────────────────
const peopleByScenario = computed(() => {
  const m = new Map()
  for (const st of store.sceneTags) {
    if (st.visible === false) continue
    let set = m.get(st.scene_id)
    if (!set) m.set(st.scene_id, (set = new Set()))
    for (const pid of store.membersOf.get(st.tag_id) || []) set.add(pid)
  }
  return m
})

function peopleInScenario(sid) {
  return peopleByScenario.value.get(sid)?.size || 0
}

function scenarioTooltip(s) {
  const fCount = store.sceneTags.filter((st) => st.scene_id === s.id).length
  const groups = tr(fCount === 1 ? 'groups.sceneGroupsOne' : 'groups.sceneGroupsOther', {
    n: fCount
  })
  return tr('groups.sceneTooltip', { groups, n: peopleInScenario(s.id) })
}

function switchScenario(id) {
  store.setActiveScene('groups', id)
}

// With no tags there is nothing to seed from, so "+" stays a one-click empty scene.
const newSceneOpen = ref(false)

async function addScenario(duplicate) {
  if (!duplicate && store.tags.length) {
    newSceneOpen.value = true
    return
  }
  await createScene(duplicate, [])
}

/** types: tag types to fill the new scene from ('' = untyped); [] = empty scene.
 *  The placements land as one write BEFORE the scene is activated, so the view
 *  switches straight to a populated, framed scene. */
async function createScene(duplicate, types) {
  newSceneOpen.value = false
  const name = tr('groups.defaultSceneName', { n: store.groupsScenes.length + 1 })
  const res = duplicate
    ? await store.duplicateScene(store.activeSceneId, name)
    : await store.createScene('groups', name)
  if (!res?.success) return
  const scene = duplicate ? res.data.scene : res.data
  const picked = tagsForTypes(store.tags, new Set(types))
  if (picked.length) {
    const ring = arrangeInRing(
      picked.map((tg) => ({ id: tg.id, member_ids: store.membersOf.get(tg.id) || [] })),
      0,
      0
    )
    const placed = await store.addSceneTags(
      scene.id,
      ring.map((p) => ({ tag_id: p.id, x: Math.round(p.x), y: Math.round(p.y) }))
    )
    if (!placed.success) toast(tr('groups.newScene.placeFailed'), { tone: 'error' })
  }
  store.setActiveScene('groups', scene.id)
  sceneTabsRef.value?.startRename(scene)
}

async function handleDeleteScenario(s) {
  const fCount = store.sceneTags.filter((st) => st.scene_id === s.id).length
  const ok = await confirmDialog({
    title: tr('confirm.deleteScene', { name: defaultNameLabel(s.name) }),
    message: fCount
      ? tr('confirm.deleteSceneGroups', { count: fCount })
      : tr('confirm.deleteSceneBody'),
    tone: 'danger'
  })
  if (ok) await store.deleteScene(s.id)
}

// ── Lifecycle ───────────────────────────────────────────────────────────────
let ro = null
let hasFitted = false
onMounted(() => {
  window.addEventListener('keydown', onGroupsEscape, true)
  window.addEventListener('keydown', wheel.onKeyDown)
  window.addEventListener('keyup', wheel.onKeyUp)
  window.addEventListener('blur', wheel.cancelWheel)
  const measure = () => {
    stageW.value = stageEl.value?.clientWidth || 0
    stageH.value = stageEl.value?.clientHeight || 0
    renderer?.resize(stageW.value, stageH.value)
  }
  renderer = new FactionsRenderer({
    glCanvas: glEl.value,
    overlayCanvas: overlayEl.value,
    hooks: {
      getNodes: () => simNodes,
      getMeta: () => nodeMeta.value,
      getZones: () => zonesData(true),
      getActiveLinks: activeLinksData,
      getGhost: () => ghost.value,
      personVisual,
      zoneVisual
    }
  })
  renderer.setTheme(store.isLightTheme)
  renderer.setInk(store.isInk)
  renderer.setZoneStyle(store.groupsSettings.zoneStyle, {
    lens: store.groupsSettings.lensGlow ? 1 : 0,
    animate: false
  })
  renderer.setHidden(!props.active)
  measure()
  // Ignore size reports while hidden (display:none reports 0×0, which would
  // corrupt the pan/zoom state); re-measure only when actually laid out.
  ro = new ResizeObserver(() => {
    if (!stageEl.value?.clientWidth) return
    measure()
  })
  if (stageEl.value) ro.observe(stageEl.value)

  sim = forceSimulation([])
    .force('attract', forceAttract)
    .force('exclude', forceExclude)
    .force(
      'collide',
      forceCollide()
        .radius(NODE_R + 8)
        .strength(0.85)
    )
    .force('charge', forceManyBody().strength(-26).distanceMax(130))
    .alphaDecay(0.03)
    .on('tick', repaint)
  rebuildNodes()
  nextTick(() => {
    measure()
    if (props.active && stageW.value) {
      fitAll(false)
      syncCam()
      hasFitted = true
    }
  })

  watch(
    () => props.active,
    (on) => {
      renderer?.setHidden(!on)
      if (!sim) return
      if (!on) sim.stop()
      else if (sim.alpha() > sim.alphaMin()) sim.restart()
    }
  )
  if (!props.active) sim.stop()

  // Coming back into view: fit once (first reveal), otherwise keep the user's
  // pan/zoom and just re-sync to the current stage size.
  watch(
    () => props.active,
    (on) => {
      if (!on) return
      nextTick(() => {
        measure()
        if (!stageW.value) return
        if (!hasFitted) {
          fitAll(false)
          hasFitted = true
        }
        syncCam()
      })
    }
  )
})

// Appearance-only state → re-sync style targets (the renderer tweens toward them).
watch(
  [
    hoverPersonId,
    hoverFactionId,
    hoverPillId,
    dropTargetId,
    dragNode,
    ghost,
    focusGender,
    focusLife,
    () => store.selectedPersonId
  ],
  () => renderer?.markStylesDirty()
)
// Zone style: the discs swell into membranes (or relax back) and everyone walks
// to where the new style wants them.
watch(
  () => [store.groupsSettings.zoneStyle, store.groupsSettings.lensGlow],
  ([style, lens], old) => {
    renderer?.setZoneStyle(style, { lens: lens ? 1 : 0, animate: props.active })
    if (old && style !== old[0]) {
      shapesDirty = true
      simKick(0.8)
      renderer?.markStylesDirty()
    }
  }
)
watch(
  () => store.groupsSettings.membraneSoftness,
  () => repaint()
)
// Meta changes (memberships, colours, renames) also change arc counts → full rebuild.
watch(nodeMeta, () => {
  renderer?.markAllDirty()
  renderer?.requestRedraw()
})
function syncTheme() {
  renderer?.setTheme(store.isLightTheme)
  renderer?.setInk(store.isInk)
}
watch([() => store.theme, () => store.accent], syncTheme)
// Canvas labels (default group names, the 'Unnamed' fallback) follow the UI language.
watch(locale, () => {
  renderer?.markAllDirty()
  renderer?.requestRedraw()
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onGroupsEscape, true)
  window.removeEventListener('keydown', wheel.onKeyDown)
  window.removeEventListener('keyup', wheel.onKeyUp)
  window.removeEventListener('blur', wheel.cancelWheel)
  wheel.dispose()
  disarmDelete()
  sim?.stop()
  sim = null
  if (ro) ro.disconnect()
  cancelTween()
  if (glideRaf) {
    cancelAnimationFrame(glideRaf)
    glideRaf = 0
  }
  if (shapeTrail) cancelAnimationFrame(shapeTrail)
  zoneTweens.clear()
  window.removeEventListener('pointermove', onPanMove)
  window.removeEventListener('pointerup', onPanUp)
  window.removeEventListener('pointermove', onZoneMove)
  window.removeEventListener('pointerup', onZoneUp)
  window.removeEventListener('pointermove', onNodeMove)
  window.removeEventListener('pointerup', onNodeUp)
  window.removeEventListener('pointermove', onTrayMove)
  window.removeEventListener('pointerup', onTrayUp)
  renderer?.dispose()
  renderer = null
})
</script>

<style scoped>
.fx-view {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  height: 100%;
  width: 100%;
  background:
    radial-gradient(1100px 560px at 80% -10%, rgba(var(--accent-rgb), 0.07), transparent 60%),
    var(--bg);
  min-height: 0;
}

/* ── Toolbar (matches the other views) ───────────────────── */
.fx-toolbar {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 16px 22px;
  border-bottom: 1px solid var(--border);
  background: var(--glass-soft);
  backdrop-filter: blur(10px);
  flex-wrap: wrap;
  z-index: 2;
}
.fx-heading {
  display: flex;
  align-items: center;
  gap: 10px;
}
.fx-title {
  font-size: 18px;
  font-weight: 700;
  letter-spacing: -0.2px;
  color: var(--t1);
}
.fx-count {
  font-size: 12.5px;
  font-weight: 700;
  color: var(--accent-text);
  background: var(--adim);
  padding: 2px 9px;
  border-radius: 20px;
}
.fx-actions {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}
.fx-hint {
  font-size: 12px;
  color: var(--t3);
  font-weight: 500;
}
/* Rings / Venn switch — sized to the strip's --ctl-sm buttons */
.fx-style-seg {
  padding: 2px;
}
.fx-style-seg .seg-btn {
  min-height: calc(var(--ctl-sm) - 6px);
  padding: 0 10px;
  font-size: 12.5px;
}

/* ── Stage ───────────────────────────────────────────────── */
.fx-stage {
  position: relative;
  flex: 1 1 0;
  min-height: 0;
  overflow: hidden;
  cursor: grab;
  touch-action: none;
  /* the action wheel's HUD rides above the zoom bar (WheelLayer) */
  --wheel-hud-bottom: 64px;
  /* a pan that starts over a pane mustn't paint a text selection across the stage */
  user-select: none;
}
/* 水墨: the stage is a sheet of rice paper (the canvases are transparent) */
:root[data-theme='ink'] .fx-view {
  background: var(--bg);
}
:root[data-theme='ink'] .fx-stage {
  background-color: var(--bg);
  background-image: var(--ink-paper, none);
  background-size: 512px 512px;
}
:root[data-theme='ink'] .fx-title {
  font-family: var(--font-brush);
  font-weight: 400;
  font-size: 22px;
}
.fx-stage.panning,
.fx-stage.grabbing {
  cursor: grabbing;
}
.fx-stage.hover-person:not(.panning):not(.grabbing) {
  cursor: grab;
}
.fx-stage.hover-zone:not(.panning):not(.grabbing) {
  cursor: move;
}
/* A live action-wheel mode: aim, don't drag. */
.fx-stage.wheel-editing:not(.panning) {
  cursor: crosshair;
}
.fx-stage.wheel-editing.hover-person:not(.panning),
.fx-stage.wheel-editing.hover-zone:not(.panning) {
  cursor: pointer;
}

/* Assign mode's ghost: picked person → cursor, marching like the graph's link ghost. */
.fx-ghost-layer {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  z-index: 6;
  pointer-events: none;
  overflow: visible;
}
.fx-ghost-line {
  stroke-width: 2.5;
  stroke-linecap: round;
  stroke-dasharray: 8 7;
  opacity: 0.85;
  animation: fx-ghost-march 0.5s linear infinite;
}
@keyframes fx-ghost-march {
  to {
    stroke-dashoffset: -15;
  }
}

/* Add mode's christening bubble (same language as the graph's). */
.fx-name-bubble {
  --mc: var(--accent);
  position: absolute;
  z-index: 21;
  transform: translate(-50%, calc(-100% - 16px));
  background: var(--glass-strong);
  backdrop-filter: blur(14px) saturate(1.2);
  -webkit-backdrop-filter: blur(14px) saturate(1.2);
  border: 1px solid color-mix(in srgb, var(--mc) 45%, var(--border));
  border-radius: 12px;
  padding: 6px 8px;
  box-shadow: var(--shadow);
  animation: fx-bubble-in 0.32s var(--ease-spring) backwards;
}
.fx-name-bubble::after {
  content: '';
  position: absolute;
  left: 50%;
  bottom: -5px;
  width: 9px;
  height: 9px;
  transform: translateX(-50%) rotate(45deg);
  background: inherit;
  border-right: 1px solid color-mix(in srgb, var(--mc) 45%, var(--border));
  border-bottom: 1px solid color-mix(in srgb, var(--mc) 45%, var(--border));
}
@keyframes fx-bubble-in {
  from {
    opacity: 0;
    transform: translate(-50%, calc(-100% - 4px)) scale(0.85);
  }
}
.fx-name-bubble:focus-within {
  outline: 2px solid var(--focus-color);
  outline-offset: 2px;
}
.fx-name-input {
  width: 168px;
  border: none;
  /* a11y:focus-managed — the .fx-name-bubble wrapper draws the :focus-within ring */
  outline: none;
  background: transparent;
  color: var(--t1);
  font-family: var(--font);
  font-size: 13px;
  font-weight: 600;
}
.fx-name-input::placeholder {
  color: var(--t3);
  font-weight: 500;
}
.fx-name-joins {
  display: flex;
  align-items: center;
  gap: 4px;
  margin-top: 3px;
  font-size: 11px;
  font-weight: 600;
  color: var(--t2);
}
.fx-name-joins :deep(svg) {
  color: var(--mc);
}
@media (prefers-reduced-motion: reduce) {
  .fx-ghost-line,
  .fx-name-bubble {
    animation: none;
  }
}
.fx-canvas {
  position: absolute;
  inset: 0;
  display: block;
  width: 100%;
  height: 100%;
}
/* Keyboard focus on the canvas: an inset ring. Mouse focus stays quiet. */
.fx-canvas:focus {
  outline: none;
}
.fx-canvas:focus-visible {
  outline: 2px solid var(--focus-color);
  outline-offset: -3px;
}
.fx-add-row {
  display: flex;
  gap: 6px;
  align-items: center;
}
.fx-alt-add {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  align-items: flex-end;
  margin: 8px 0;
}
.fx-alt-group h3 {
  margin: 10px 0 2px;
  font-size: var(--fs-md);
}
.fx-alt-group ul {
  margin: 0;
  padding-left: 20px;
  font-size: var(--fs-sm);
  line-height: 1.5;
}

/* ── Zoom controls (shared control-bar style) ────────────── */
.fx-controls {
  position: absolute;
  bottom: 18px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 5;
  display: flex;
  align-items: center;
  gap: 4px;
  background: var(--surface);
  border: 1px solid var(--border);
  padding: 5px;
  border-radius: 12px;
  box-shadow: var(--shadow);
  cursor: default;
}
.fx-ctrl-btn {
  border: none;
  background: transparent;
  color: var(--t2);
  font-family: var(--font);
  width: 30px;
  height: 30px;
  border-radius: 7px;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition:
    background 0.12s,
    color 0.12s;
}
.fx-ctrl-btn:hover {
  background: var(--hover);
  color: var(--t1);
}
.fx-zoom-label {
  font-size: 12px;
  font-weight: 600;
  color: var(--t3);
  min-width: 42px;
  text-align: center;
  font-variant-numeric: tabular-nums;
  padding: 0 6px;
}
.fx-ctrl-sep {
  width: 1px;
  align-self: stretch;
  background: var(--border);
  margin: 3px 2px;
}

/* Clean view fades the floating overlays away (the header cluster stays). */
.fx-cv-hide {
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.3s ease;
}
.fx-pane-stack {
  cursor: default;
}

/* ── Manager panel (now inside .canvas-pane-stack — chrome from global) ───── */
.fx-manager {
  padding: 12px 12px 10px;
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 190px;
  max-width: 250px;
  max-height: 46vh;
  overflow-y: auto;
}

/* ── Focus pane ──────────────────────────────────────────── */
.fx-focus-pane {
  padding: 12px 14px;
  display: flex;
  flex-direction: column;
  gap: 9px;
  min-width: 210px;
}
.fx-focus-row {
  display: flex;
  align-items: center;
  gap: 10px;
}
.fx-focus-row.fx-focus-off .fx-focus-label {
  color: var(--t3);
}
.fx-focus-label {
  font-size: 12px;
  font-weight: 600;
  color: var(--t2);
  min-width: 46px;
}
.fx-focus-chips {
  display: flex;
  gap: 4px;
  flex-wrap: wrap;
}
.fx-focus-chip {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 26px;
  border: 1px solid var(--border);
  background: var(--elevated);
  color: var(--t2);
  font-family: var(--font);
  font-size: 12px;
  font-weight: 600;
  padding: 0 10px;
  border-radius: 16px;
  cursor: pointer;
  transition:
    background 0.16s ease,
    color 0.16s ease,
    border-color 0.16s ease,
    transform 0.16s cubic-bezier(0.34, 1.5, 0.5, 1);
}
.fx-focus-chip.is-icon {
  width: 30px;
  padding: 0;
}
.fx-focus-chip:hover:not(:disabled) {
  color: var(--t1);
  transform: translateY(-1px);
}
.fx-focus-chip.on {
  background: var(--adim);
  border-color: color-mix(in srgb, var(--accent) 50%, transparent);
  color: var(--accent-text);
}
.fx-focus-chip:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
.fx-panel-title {
  font-size: 11px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.8px;
  color: var(--t3);
  padding: 0 4px 6px;
}
.fx-mrow {
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 5px 6px;
  border-radius: 8px;
  transition:
    background 0.12s,
    opacity 0.2s;
}
.fx-mrow:hover {
  background: var(--hover);
}
.fx-mrow.off .fx-mname,
.fx-mrow.off .fx-mcount {
  color: var(--t3);
}
.fx-mrow.off .fx-mdot {
  opacity: 0.45;
}
.fx-mdot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  flex-shrink: 0;
}
.fx-mname {
  flex: 1;
  min-width: 0;
  font-size: 12.5px;
  font-weight: 600;
  color: var(--t1);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.fx-mcount {
  font-size: 12px;
  font-weight: 700;
  color: var(--t3);
  font-variant-numeric: tabular-nums;
}
.fx-mbtn {
  border: none;
  background: transparent;
  color: var(--t3);
  width: 24px;
  height: 24px;
  border-radius: 6px;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  padding: 0;
  transition:
    background 0.12s,
    color 0.12s;
  opacity: 0;
}
.fx-mrow:hover .fx-mbtn,
.fx-mrow.off .fx-mbtn:first-of-type,
.fx-mbtn:focus-visible {
  opacity: 1;
}
.fx-mbtn:hover {
  background: var(--adim);
  color: var(--accent-text);
}
.fx-mfoot {
  font-size: 11px;
  color: var(--t3);
  font-weight: 500;
  padding: 6px 4px 0;
  border-top: 1px solid var(--border);
  margin-top: 6px;
}

/* ── Unassigned tray ─────────────────────────────────────── */
.fx-tray {
  position: absolute;
  bottom: 18px;
  left: 16px;
  z-index: 5;
  background: var(--glass-soft);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  border: 1px solid var(--border);
  border-radius: 12px;
  padding: 10px 12px;
  box-shadow: var(--shadow);
  max-width: 300px;
  cursor: default;
}
.fx-tray-title {
  font-size: 11px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.8px;
  color: var(--t3);
  display: flex;
  align-items: center;
  gap: 6px;
}
.fx-tray-count {
  font-size: 11px;
  font-weight: 700;
  color: var(--accent-text);
  background: var(--adim);
  padding: 0 6px;
  border-radius: 8px;
}
.fx-tray-hint {
  font-size: 11px;
  color: var(--t3);
  margin: 2px 0 7px;
}
.fx-tray-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  max-height: 96px;
  overflow-y: auto;
}
.fx-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px 4px 7px;
  background: var(--elevated);
  border: 1px solid var(--border);
  border-radius: 20px;
  font-family: var(--font);
  font-size: 12.5px;
  font-weight: 600;
  color: var(--t2);
  cursor: grab;
  user-select: none;
  transition:
    border-color 0.15s,
    color 0.15s,
    transform 0.15s;
}
.fx-chip:hover {
  border-color: var(--accent);
  color: var(--t1);
  transform: translateY(-1px);
}
.fx-chip:active {
  cursor: grabbing;
}
.fx-chip-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  flex-shrink: 0;
}
.fx-chip-more {
  cursor: help;
  color: var(--t3);
  border-style: dashed;
}
.fx-chip-more:hover {
  border-color: var(--border);
  color: var(--t3);
  transform: none;
}

/* ── Popups (shared) ─────────────────────────────────────── */
.fx-popup {
  position: absolute;
  z-index: 6;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 12px;
  padding: 13px;
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.4);
  cursor: default;
  display: flex;
  flex-direction: column;
  gap: 9px;
}
.fx-fedit {
  width: 260px;
}
.fx-ppop {
  width: 240px;
}

.fx-popup-title {
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 13px;
  font-weight: 700;
  color: var(--t1);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.fx-input,
.fx-select {
  font-size: 12.5px;
  padding: 7px 9px;
}

.fx-swatch-row {
  display: flex;
  gap: 5px;
  flex-wrap: wrap;
}
.fx-swatch {
  width: 24px;
  height: 24px;
  border-radius: 50%;
  border: 2px solid transparent;
  cursor: pointer;
  padding: 0;
  transition:
    transform 0.15s,
    border-color 0.15s;
}
.fx-swatch:hover {
  transform: scale(1.18);
}
.fx-swatch.active {
  border-color: var(--t1);
  transform: scale(1.12);
}

.fx-popup-actions {
  display: flex;
  align-items: center;
  gap: 6px;
}
.fx-popup-spacer {
  flex: 1;
}
.fx-pbtn {
  border: 1px solid var(--border);
  background: transparent;
  color: var(--t2);
  font-family: var(--font);
  font-size: 12.5px;
  font-weight: 600;
  padding: 5px 12px;
  border-radius: 8px;
  cursor: pointer;
  transition: all 0.13s;
}
.fx-pbtn:hover {
  background: var(--hover);
  color: var(--t1);
}
.fx-pbtn.primary {
  background: var(--accent-strong, var(--accent));
  border-color: var(--accent-strong, var(--accent));
  color: var(--on-accent, #fff);
}
.fx-pbtn.primary:hover {
  filter: brightness(1.1);
}
.fx-pbtn.danger {
  border-color: rgba(var(--danger-rgb), 0.35);
  color: var(--danger-text);
}
.fx-pbtn.danger:hover {
  background: rgba(var(--danger-rgb), 0.12);
}

.fx-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}
.fx-fchip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 7px;
  background: var(--elevated);
  border: 1px solid;
  border-radius: 14px;
  font-size: 12px;
  font-weight: 600;
  color: var(--t1);
}
.fx-fchip-x {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  margin: -4px -6px -4px 0;
  border: none;
  background: transparent;
  color: var(--t3);
  cursor: pointer;
  padding: 0;
  border-radius: 4px;
  transition: color 0.12s;
}
.fx-fchip-x:hover {
  color: var(--danger-text);
}
.fx-nochips {
  font-size: 12px;
  color: var(--t3);
  font-style: italic;
}

.fxpop-enter-active {
  transition:
    opacity 0.18s ease,
    transform 0.18s cubic-bezier(0.34, 1.4, 0.5, 1);
}
.fxpop-leave-active {
  transition:
    opacity 0.12s ease,
    transform 0.12s ease;
}
.fxpop-enter-from,
.fxpop-leave-to {
  opacity: 0;
  transform: translateY(6px) scale(0.96);
}

/* ── Empty state ─────────────────────────────────────────── */
.fx-empty {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  gap: 10px;
  color: var(--t2);
}
.fx-empty-icon {
  color: rgba(var(--accent-rgb), 0.6);
}
.fx-empty-title {
  font-size: 16px;
  font-weight: 700;
  color: var(--t1);
}
.fx-empty-text {
  font-size: 13px;
  max-width: 340px;
  margin-bottom: 6px;
}
</style>
