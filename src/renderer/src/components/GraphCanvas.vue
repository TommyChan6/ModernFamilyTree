<template>
  <div class="graph-view">
    <ViewHeader icon="graph" :title="t('rail.graph')" :count="store.persons.length">
      <CanvasToggles
        :show-focus="store.caps.focus && !spaceActive"
        show-rel-types
        :show-marquee="!spaceActive"
        :focus="focusOpen"
        :legend="legendOpen"
        :rel-types="relTypesOpen"
        :show-kinship="!spaceActive"
        :kinship="kinOpen"
        :show-clusters="!spaceActive && store.caps.tags"
        :clusters="tagStripOpen"
        :show-chronicle="!spaceActive"
        :chronicle="chronOpen"
        :show-time-drag="!spaceActive && !store.readOnly"
        :time-drag="timeDragOn"
        :modes="spaceActive || store.readOnly ? null : pillModes"
        :active-mode-id="editMode?.id || null"
        @update:focus="focusOpen = $event"
        @update:legend="legendOpen = $event"
        @update:rel-types="relTypesOpen = $event"
        @update:kinship="kinOpen = $event"
        @update:clusters="tagStripOpen = $event"
        @update:chronicle="chronOpen = $event"
        @update:time-drag="setTimeDrag"
        @pick-mode="pickPillMode"
        @config-modes="openWheelConfig()"
      />
    </ViewHeader>
    <div
      ref="containerEl"
      class="graph-area"
      :class="{ 'wheel-editing': editMode }"
      @dragover.prevent="onDirectoryDragOver"
      @drop.prevent="onDirectoryDrop"
      @dragleave="bgCtl.onDragLeave"
    >
      <!-- 水墨 backdrop (rice paper + distant mountains, parallax) — painted by
         graph/InkBackdrop.js behind the transparent WebGL canvas -->
      <div v-show="!spaceActive" ref="inkBackdropEl" class="ink-backdrop" aria-hidden="true"></div>
      <!-- medieval backdrop (vellum, a portolan's rhumb lines, castles) —
         graph/MedievalBackdrop.js, shown in the medieval theme -->
      <div v-show="!spaceActive" ref="medBackdropEl" class="ink-backdrop" aria-hidden="true"></div>
      <!-- the Surface the tree is drawn on (paper, stone, clay, wood…) —
         webgl/SurfaceBackdrop.js; replaces the two above when one is chosen -->
      <div v-show="!spaceActive" ref="surfaceEl" class="ink-backdrop" aria-hidden="true"></div>
      <!-- the scene's background picture (graph/background/) -->
      <div v-show="!spaceActive" ref="bgImageEl" class="ink-backdrop" aria-hidden="true"></div>
      <canvas v-show="!spaceActive" ref="glCanvasEl" class="graph-gl" aria-hidden="true"></canvas>
      <!-- The interactive surface. role=application hands the arrow / bracket /
         Enter / Space keys to the graph (see onCanvasKeydown); Tab is never
         captured — it leaves the canvas like anywhere else. The text twin of the
         picture is the CanvasAlt list at the end of this area. -->
      <canvas
        v-show="!spaceActive"
        ref="overlayEl"
        class="graph-overlay"
        role="application"
        tabindex="0"
        :aria-label="t('a11y.graph.canvasLabel')"
        aria-describedby="graph-alt-summary"
        @keydown="onCanvasKeydown"
        @blur="onCanvasBlur"
      ></canvas>
      <!-- Marquee (box / lasso) selection region — screen-space, drawn over the
         canvas while the user shift-drags. Pointer-events off so it never eats input. -->
      <svg v-if="marquee" class="marquee-layer" aria-hidden="true">
        <rect
          v-if="marqueeRect"
          class="marquee-shape"
          :x="marqueeRect.x"
          :y="marqueeRect.y"
          :width="marqueeRect.w"
          :height="marqueeRect.h"
          rx="5"
        />
        <polygon v-else class="marquee-shape" :points="marqueePoints" />
      </svg>
      <!-- Time drag: the year the dragged life will be born in, beside the cursor -->
      <div
        v-if="timeBadge"
        class="time-badge"
        :style="{ left: timeBadge.x + 'px', top: timeBadge.y + 'px' }"
      >
        <UiIcon class="time-badge-ic" name="calendar-clock" :size="13" />{{ timeBadge.text }}
      </div>
      <!-- Experimental Space (3D) type takes over the stage; the 2D canvases keep
         their state hidden underneath, like the graph itself does across views -->
      <Graph3DView
        v-if="spaceActive"
        :key="activeSceneId + ':' + reloadTick"
        ref="graph3dRef"
        :scene-id="activeSceneId"
        :working="spaceWorking"
        :search-query="searchQuery"
        :active="graphShown"
        @persist="(id) => schedulePersist(id || activeSceneId)"
      />
      <div class="graph-search" :class="{ 'clean-hide-up': store.cleanView }">
        <SearchField v-model="searchQuery" size="md" :placeholder="t('graph.searchPh')" />
      </div>
      <!-- Spotlight: who holds the stage, and the switch to recast it -->
      <Transition name="spothud">
        <div
          v-if="spotlightActive && spotlightMain"
          class="spot-hud"
          :class="{ 'clean-hide-up': store.cleanView }"
        >
          <UiIcon class="spot-star" name="star" :size="14" />
          <span class="spot-k">{{ t('graph.spot.on') }}</span>
          <button
            class="spot-name"
            :style="{ '--pc': kinship.personColor(spotlightMain) }"
            :title="t('graph.spot.choose')"
            aria-haspopup="true"
            :aria-expanded="spotPickerOpen"
            @click="spotPickerOpen = !spotPickerOpen"
          >
            <span class="spot-dot"></span>{{ kinship.personName(spotlightMain) }}
            <UiIcon class="spot-caret" name="chevron-down" :size="14" />
          </button>
          <button
            v-if="store.selectedPersonId && store.selectedPersonId !== spotlightMain"
            class="spot-btn"
            :title="t('graph.spot.put', { name: kinship.personName(store.selectedPersonId) })"
            @click="setMainCharacter(store.selectedPersonId)"
          >
            <UiIcon name="arrow-right-left" :size="14" />
            {{ kinship.personName(store.selectedPersonId).split(' ')[0] }}
          </button>
          <button
            class="spot-btn spot-btn-icon"
            :class="{ on: spotlightTitles }"
            :title="t('graph.spot.titles')"
            :aria-label="t('graph.spot.titlesAria')"
            :aria-pressed="spotlightTitles"
            @click="spotlightTitles = !spotlightTitles"
          >
            <UiIcon name="tag" :size="14" />
          </button>
          <div v-if="spotPickerOpen" class="spot-picker" @pointerdown.stop>
            <PersonPicker
              :exclude="[spotlightMain]"
              :allow-create="false"
              :placeholder="t('graph.spot.pickerPh')"
              @pick="onSpotPick"
              @cancel="spotPickerOpen = false"
            />
          </div>
        </div>
      </Transition>
      <!-- Tag strip: cluster people into neighbourhoods by tag (useTagClusters) -->
      <Transition name="tcs-pop">
        <TagClusterStrip
          v-if="tagStripOpen && !spaceActive && store.caps.tags"
          ref="tagStripEl"
          class="graph-tag-strip"
          :class="{ 'tcs-clean': store.cleanView }"
          :groups="clusters.groups.value"
          :active-set="clusters.activeSet.value"
          :active-type="clusters.config.value?.type ?? null"
          :supported="clusters.supported.value"
          :strength="store.graphSettings.clusterStrength ?? 0.5"
          @toggle-tag="clusters.toggleTag"
          @toggle-type="clusters.toggleType"
          @clear="clusters.clear"
          @close="tagStripOpen = false"
          @focus="(id) => (clusters.focusId.value = id)"
          @strength="(v) => store.updateGraphSetting('clusterStrength', v)"
        />
      </Transition>
      <BackgroundPlacer
        v-if="bgState.placing && !spaceActive && !store.readOnly"
        :get-camera="bgCamera"
        :get-bounds="bgBounds"
        :wheel-target="() => overlayEl"
      />
      <BackgroundDropPrompt v-if="!store.readOnly" />
      <!-- Fan: who holds the fan chart, its span and its shape -->
      <Transition name="spothud">
        <FanHud
          v-if="fanActive && fanMain"
          :class="{ 'clean-hide-up': store.cleanView }"
          :main-id="fanMain"
          :name="kinship.personName(fanMain)"
          :color="kinship.personColor(fanMain)"
          :cfg="fanCfg"
          :shows-descendants="fanShowsDescendants"
          :picker-open="fanPickerOpen"
          :selected-id="store.selectedPersonId"
          :selected-name="kinship.personName(store.selectedPersonId)"
          @toggle-picker="fanPickerOpen = !fanPickerOpen"
          @pick="setFanCentre"
          @config="setFanConfig"
        />
      </Transition>
      <MiniMap
        v-if="!spaceActive && store.persons.length"
        ref="minimapRef"
        :adapter="minimapAdapter"
        class="graph-minimap"
        :class="{ 'clean-hide-left': store.cleanView }"
      />
      <div class="bottom-bars" :class="{ 'clean-hide-down': store.cleanView }">
        <div class="graph-controls">
          <button
            class="ctrl-btn"
            :title="t('graph.ctrl.zoomIn')"
            :aria-label="t('graph.ctrl.zoomIn')"
            @click="spaceActive ? graph3dRef?.dollyIn() : zoomIn()"
          >
            <UiIcon name="zoom-in" :size="16" />
          </button>
          <button
            class="ctrl-btn"
            :title="t('graph.ctrl.zoomOut')"
            :aria-label="t('graph.ctrl.zoomOut')"
            @click="spaceActive ? graph3dRef?.dollyOut() : zoomOut()"
          >
            <UiIcon name="zoom-out" :size="16" />
          </button>
          <template v-if="!spaceActive">
            <div class="ctrl-sep"></div>
            <button
              class="ctrl-btn"
              :title="t('graph.ctrl.stretchWideTitle')"
              :aria-label="t('graph.ctrl.stretchWide')"
              @click="stretchBy('x', 1.3)"
            >
              <UiIcon name="unfold-horizontal" :size="16" />
            </button>
            <button
              class="ctrl-btn"
              :title="t('graph.ctrl.squeezeNarrowTitle')"
              :aria-label="t('graph.ctrl.squeezeNarrow')"
              @click="stretchBy('x', 1 / 1.3)"
            >
              <UiIcon name="fold-horizontal" :size="16" />
            </button>
            <button
              class="ctrl-btn"
              :title="t('graph.ctrl.stretchTallTitle')"
              :aria-label="t('graph.ctrl.stretchTall')"
              @click="stretchBy('y', 1.3)"
            >
              <UiIcon name="unfold-vertical" :size="16" />
            </button>
            <button
              class="ctrl-btn"
              :title="t('graph.ctrl.squeezeShortTitle')"
              :aria-label="t('graph.ctrl.squeezeShort')"
              @click="stretchBy('y', 1 / 1.3)"
            >
              <UiIcon name="fold-vertical" :size="16" />
            </button>
          </template>
          <div class="ctrl-sep"></div>
          <button
            class="ctrl-btn"
            :title="t('graph.ctrl.fitAll')"
            :aria-label="t('graph.ctrl.fitAll')"
            @click="spaceActive ? graph3dRef?.fitAll() : fitAll()"
          >
            <UiIcon name="maximize" :size="16" />
          </button>
          <button
            v-if="!spaceActive"
            class="ctrl-btn"
            :disabled="!hasSelection"
            :title="t('graph.ctrl.frameSelectionTitle')"
            :aria-label="t('graph.ctrl.frameSelection')"
            @click="frameSelection"
          >
            <UiIcon name="scan" :size="16" />
          </button>
          <button
            class="ctrl-btn"
            :title="t('graph.ctrl.resetView')"
            :aria-label="t('graph.ctrl.resetView')"
            @click="spaceActive ? graph3dRef?.resetView() : resetZoom()"
          >
            <UiIcon name="crosshair" :size="16" />
          </button>
          <button
            v-if="!spaceActive"
            class="ctrl-btn ctrl-btn-tilt"
            :class="{ 'ctrl-btn-active': tiltOn }"
            :title="tiltOn ? t('graph.ctrl.tiltOffTitle') : t('graph.ctrl.tiltOnTitle')"
            :aria-label="t('graph.ctrl.tilt')"
            :aria-pressed="tiltOn"
            @click="toggleTilt"
          >
            <UiIcon name="rotate-3d" :size="16" />
          </button>
          <div class="ctrl-sep"></div>
          <button
            v-for="m in visibleModes"
            :key="m.id"
            class="ctrl-btn ctrl-btn-wide"
            :class="{ 'ctrl-btn-active': currentMode === m.id }"
            :title="t(`graph.modes.${m.key}.title`)"
            :aria-pressed="currentMode === m.id"
            @click="switchMode(m.id)"
          >
            <UiIcon :name="m.icon" :size="16" />{{ t(`graph.modes.${m.key}.label`) }}
          </button>
          <div class="ctrl-sep"></div>
          <button
            class="ctrl-btn ctrl-btn-refresh"
            :class="{ 'ctrl-btn-refreshing': refreshSpinning }"
            :title="refreshTitle"
            :aria-label="refreshTitle"
            @click="spaceActive ? graph3dRef?.refreshLayout() : refreshLayout()"
          >
            <UiIcon class="refresh-icon" name="refresh-cw" :size="16" />
          </button>
          <template v-if="canArrange">
            <ArrangeMenu kind="siblings" :scope-count="selIds.length" @pick="arrangeSiblings" />
            <ArrangeMenu kind="couples" :scope-count="selIds.length" @pick="arrangeCouples" />
          </template>
          <LanesMenu
            v-if="!spaceActive && lanes.supported.value"
            :on="lanes.active.value"
            :width="lanes.cfg.value?.width || 'normal'"
            :keep="lanes.keep.value"
            :insert="lanes.insertDrops.value"
            @pick="pickLanes"
          />
          <div class="ctrl-sep"></div>
          <button
            class="ctrl-btn"
            :class="{ 'ctrl-btn-lock': store.lockNodes }"
            :title="store.lockNodes ? t('graph.ctrl.unlockNodes') : t('graph.ctrl.lockNodes')"
            :aria-label="store.lockNodes ? t('graph.ctrl.unlockNodes') : t('graph.ctrl.lockNodes')"
            :aria-pressed="store.lockNodes"
            @click="store.lockNodes = !store.lockNodes"
          >
            <UiIcon :name="store.lockNodes ? 'lock' : 'user'" :size="16" />
          </button>
          <button
            class="ctrl-btn"
            :class="{ 'ctrl-btn-lock': store.lockLines }"
            :title="store.lockLines ? t('graph.ctrl.unlockLines') : t('graph.ctrl.lockLines')"
            :aria-label="store.lockLines ? t('graph.ctrl.unlockLines') : t('graph.ctrl.lockLines')"
            :aria-pressed="store.lockLines"
            @click="store.lockLines = !store.lockLines"
          >
            <UiIcon :name="store.lockLines ? 'lock' : 'link'" :size="16" />
          </button>
          <template v-if="spaceActive">
            <div class="ctrl-sep"></div>
            <button
              class="ctrl-btn"
              :class="{ 'ctrl-btn-active': graph3dRef?.autoRotateOn }"
              :title="t('graph.ctrl.autoRotateTitle')"
              :aria-label="t('graph.ctrl.autoRotate')"
              :aria-pressed="!!graph3dRef?.autoRotateOn"
              @click="graph3dRef?.toggleAutoRotate()"
            >
              <UiIcon name="rotate-cw" :size="16" />
            </button>
            <button
              class="ctrl-btn"
              :class="{ 'ctrl-btn-active': graph3dRef?.layeredOn }"
              :title="t('graph.ctrl.layersTitle')"
              :aria-label="t('graph.ctrl.layers')"
              :aria-pressed="!!graph3dRef?.layeredOn"
              @click="graph3dRef?.toggleLayers()"
            >
              <UiIcon name="layers" :size="16" />
            </button>
            <button
              class="ctrl-btn"
              :title="t('graph.ctrl.help3dTitle')"
              :aria-label="t('graph.ctrl.help3d')"
              @click="graph3dRef?.openHelp()"
            >
              <UiIcon name="circle-help" :size="16" />
            </button>
          </template>
        </div>
        <SceneTabs
          v-if="store.caps.scenes"
          class="graph-scene-tabs"
          :scenes="graphScenes"
          :active-id="activeSceneId"
          :label="t('graph.scenes.label')"
          :add-title="t('graph.scenes.add')"
          :duplicate-title="t('graph.scenes.duplicate')"
          :delete-title="t('graph.scenes.delete')"
          @switch="switchScene"
          @create="addScene"
          @duplicate="duplicateActiveScene"
          @rename="(id, name) => store.renameScene(id, name)"
          @remove="removeScene"
        />
      </div>
      <!-- Action pane (lower-left, clear of the time slider): contextual verbs
         for whatever is selected — a person, a pair, a crowd, or a bond. -->
      <GraphActionPane
        :mode3d="spaceActive"
        :can-pin="currentMode === 'auto' && !spaceActive"
        :pinned="selPinned"
        :style-size="selStyle.size"
        :style-color="selStyle.color"
        :solo-type="soloType"
        @focus-person="focusOnPerson"
        @trace="traceFrom"
        @trace-pair="tracePair"
        @kin-lens="openKinLens"
        @spotlight="setMainCharacter"
        @toggle-pin="togglePinSelected"
        @set-size="(v) => setSelectedStyle({ size: v })"
        @set-color="(c) => setSelectedStyle({ color: c })"
        @solo="toggleSolo"
      />

      <!-- ── Action wheel (hold W, or Tab on the focused canvas): flick toward an edit mode ─────────────
         The wheel layer owns the pointer while it's up; releasing Tab (or
         clicking a sector) commits, the dead zone / Esc cancels. WheelLayer also
         draws the commit burst, the live-mode HUD and the feedback flash. -->
      <WheelLayer
        :wheel="wheel"
        :slots="wheelSlots"
        :active-id="editMode?.id || null"
        :mode="editMode ? liveEditMode : null"
        :hint="hudHint"
        @config="openWheelConfig()"
        @exit="exitEditMode"
      />

      <!-- Link mode's ghost bond: anchor → cursor, marching until click two -->
      <svg v-if="ghostLink" class="ghost-layer" aria-hidden="true">
        <line
          class="ghost-line"
          :x1="ghostLink.x1"
          :y1="ghostLink.y1"
          :x2="ghostLink.x2"
          :y2="ghostLink.y2"
          :style="{ stroke: ghostLink.color }"
        />
        <circle
          class="ghost-dot"
          :cx="ghostLink.x1"
          :cy="ghostLink.y1"
          r="5"
          :style="{ fill: ghostLink.color }"
        />
      </svg>

      <!-- Add mode's christening bubble: name the person you just placed -->
      <div
        v-if="nameBubble"
        class="name-bubble"
        :style="{ left: nameBubble.x + 'px', top: nameBubble.y + 'px' }"
      >
        <input
          ref="nameInputEl"
          v-model="nameBubble.value"
          class="name-bubble-input"
          :aria-label="t('graph.nameThis', { noun: nounLabel(store.noun).toLowerCase() })"
          :placeholder="t('graph.nameThis', { noun: nounLabel(store.noun).toLowerCase() })"
          @keydown.enter.prevent="commitNameBubble(true)"
          @keydown.esc.stop.prevent="commitNameBubble(false)"
        />
      </div>

      <KinshipQuiz :open="quizOpen" @close="quizOpen = false" />

      <WheelConfigModal
        :open="wheelConfigOpen"
        :initial-slot="wheelConfigSlot"
        @close="wheelConfigOpen = false"
      />

      <!-- Connection trace: armed hint / the traced chain / no-connection notice -->
      <Transition name="pathcard">
        <TracePicker
          v-if="pathAnchor && !pathInfo"
          key="armed"
          :anchor-id="pathAnchor"
          :hint="t('graph.path.armedHint')"
          @pick="traceTo"
          @close="clearPath"
        />
        <div v-else-if="pathInfo && pathInfo.none" key="none" class="path-card path-none">
          <UiIcon class="path-none-icon" name="satellite" :size="16" />
          <span>
            {{ t('graph.path.noConnPre') }}<b>{{ personName(pathInfo.fromId) }}</b
            >{{ t('graph.path.noConnMid') }}<b>{{ personName(pathInfo.toId) }}</b
            >{{ t('graph.path.noConnPost') }}
          </span>
          <button
            class="path-close"
            :title="t('graph.path.dismiss')"
            :aria-label="t('dialog.dismiss')"
            @click="clearPath"
          >
            <UiIcon name="x" :size="14" />
          </button>
        </div>
        <div v-else-if="pathActive" key="path" class="path-card path-card-kin">
          <!-- What the chain MEANS: the kinship name, arch, DNA & bloodline -->
          <KinshipCard
            :key="pathInfo.ids[0] + '>' + pathInfo.ids[pathInfo.ids.length - 1]"
            :a="pathInfo.ids[0]"
            :b="pathInfo.ids[pathInfo.ids.length - 1]"
            @pick="kinFocus"
          />
          <div class="path-row">
            <div class="path-title">
              <UiIcon class="path-title-icon" name="route" :size="14" />
              {{ t('graph.path.title') }}
              <span class="path-count">
                {{
                  t(pathHops.length > 2 ? 'graph.path.hopOther' : 'graph.path.hopOne', {
                    n: pathHops.length - 1
                  })
                }}
              </span>
            </div>
            <div class="path-chain">
              <template v-for="(hop, i) in pathHops" :key="hop.id">
                <div v-if="hop.via" class="path-via" :style="{ '--i': i * 2 - 1 }">
                  <span class="path-via-label">
                    <UiIcon :name="iconOr(hop.via.glyph, 'link')" :size="12" />{{ hop.via.text }}
                  </span>
                  <span class="path-via-line"></span>
                </div>
                <button
                  class="path-person"
                  :style="{ '--i': i * 2, '--pc': hop.color }"
                  :title="t('graph.path.view', { name: hop.name })"
                  @click="store.selectPerson(hop.id)"
                >
                  <span class="path-person-dot"></span>
                  {{ hop.name }}
                </button>
              </template>
            </div>
          </div>
          <button
            class="path-close"
            :title="t('graph.path.clear')"
            :aria-label="t('graph.path.clearAria')"
            @click="clearPath"
          >
            <UiIcon name="x" :size="14" />
          </button>
        </div>
      </Transition>
      <!-- Right-docked overlay panes: Focus, Relationships, Legend. They stack and
         spring in from the header toggle cluster; Clean view sweeps them away. -->
      <div class="canvas-pane-stack" :class="{ 'clean-hidden': store.cleanView }">
        <!-- Chronicle: eras & story events (they band the Birth layout) -->
        <Transition name="pane">
          <ChroniclePane v-if="chronOpen && !spaceActive" @jump="graphJumpToYear" />
        </Transition>
        <!-- Kinship: the lens, the kin walker & the family's structure -->
        <Transition name="pane">
          <KinshipPane
            v-if="kinOpen && !spaceActive"
            v-model:anchor-id="kinAnchor"
            v-model:lens-on="kinLensOn"
            v-model:filter="kinFilter"
            :selected-id="store.selectedPersonId"
            @highlight="kinWalkSet = $event"
            @focus-person="kinFocus"
            @trace-pair="tracePair"
            @quiz="quizOpen = true"
          />
        </Transition>
        <!-- Highlights (Focus) -->
        <Transition name="pane">
          <div
            v-if="focusOpen && store.caps.focus && !spaceActive"
            class="canvas-pane highlights-panel"
          >
            <div class="highlights-title">{{ t('graph.focus.title') }}</div>
            <div class="highlight-row">
              <div class="highlight-label">{{ t('graph.focus.lineage') }}</div>
              <div class="seg-slider">
                <div class="seg-track">
                  <div
                    class="seg-thumb seg-thumb-lineage"
                    :class="'seg-pos-' + lineageIndex"
                    :style="{ '--side-f': legendColors.father, '--side-m': legendColors.mother }"
                  ></div>
                </div>
                <button
                  v-for="opt in lineageOptions"
                  :key="opt.id"
                  class="seg-option"
                  :class="{ 'seg-active': activeEmphasis === opt.id }"
                  :aria-pressed="activeEmphasis === opt.id"
                  @click="cycleEmphasis(opt.id)"
                >
                  {{ t(opt.labelKey) }}
                </button>
              </div>
            </div>
            <div class="highlight-row">
              <div class="highlight-label">{{ t('data.fields.gender') }}</div>
              <div class="seg-slider">
                <div class="seg-track">
                  <div class="seg-thumb seg-thumb-gender" :class="'seg-pos-' + genderIndex"></div>
                </div>
                <button
                  v-for="opt in genderOptions"
                  :key="opt.id"
                  class="seg-option"
                  :class="{ 'seg-active': activeGender === opt.id }"
                  :aria-pressed="activeGender === opt.id"
                  @click="setGenderHighlight(opt.id)"
                >
                  {{ t(opt.labelKey) }}
                </button>
              </div>
            </div>
            <div class="highlight-row">
              <div class="highlight-label">{{ t('graph.focus.marriage') }}</div>
              <div class="seg-slider">
                <div class="seg-track">
                  <div class="seg-thumb seg-thumb-couples" :class="'seg-pos-' + couplesIndex"></div>
                </div>
                <button
                  v-for="opt in couplesOptions"
                  :key="opt.id"
                  class="seg-option"
                  :class="{ 'seg-active': activeCouples === opt.id }"
                  :aria-pressed="activeCouples === opt.id"
                  @click="setCouplesHighlight(opt.id)"
                >
                  {{ t(opt.labelKey) }}
                </button>
              </div>
            </div>
            <div class="highlight-divider"></div>
            <div
              class="highlight-row"
              :class="{ 'highlight-disabled': !store.currentDate }"
              :title="!store.currentDate ? t('graph.focus.needDate') : ''"
            >
              <div class="highlight-label">{{ t('graph.focus.deceased') }}</div>
              <div class="seg-slider" :class="{ 'seg-disabled': !store.currentDate }">
                <div class="seg-track">
                  <div
                    class="seg-thumb seg-thumb-deceased"
                    :class="'seg-pos-' + deceasedIndex"
                  ></div>
                </div>
                <button
                  v-for="opt in deceasedOptions"
                  :key="opt.id"
                  class="seg-option"
                  :class="{ 'seg-active': activeDeceased === opt.id }"
                  :aria-pressed="activeDeceased === opt.id"
                  :disabled="!store.currentDate"
                  @click="setDeceasedHighlight(opt.id)"
                >
                  {{ t(opt.labelKey) }}
                </button>
              </div>
            </div>
            <div class="highlight-divider"></div>
            <!-- Orbit rings: keep N hops around the selected person lit -->
            <div
              class="highlight-row"
              :class="{ 'highlight-disabled': !store.selectedPersonId }"
              :title="!store.selectedPersonId ? t('graph.focus.needSel') : ''"
            >
              <div class="highlight-label">{{ t('graph.focus.orbit') }}</div>
              <div class="orbit-opts">
                <button
                  v-for="d in [0, 1, 2, 3]"
                  :key="d"
                  class="orbit-opt"
                  :class="{ on: egoDepth === d, rings: d > 0 }"
                  :aria-pressed="egoDepth === d"
                  :disabled="!store.selectedPersonId && d > 0"
                  :title="orbitTitle(d)"
                  @click="egoDepth = d"
                >
                  <template v-if="d === 0">{{ t('graph.focus.off') }}</template>
                  <template v-else>
                    <span v-for="r in d" :key="r" class="orbit-ring" :style="{ '--r': r }"></span>
                    <span class="orbit-num">{{ d }}</span>
                  </template>
                </button>
              </div>
            </div>
            <div class="highlight-divider"></div>
            <!-- Family loops: soft loops around mothers / fathers / couples + their line -->
            <FamilyLoopsSection
              v-model:prefs="loopPrefs"
              :count="familyLoopList ? familyLoopList.length : 0"
              :has-selection="!!selectionSet"
              :female-color="store.graphSettings.femaleColor"
              :male-color="store.graphSettings.maleColor"
            />
            <div class="highlight-divider"></div>
            <!-- Anomalies: special statuses (souls, time, rebirth) drawn round their people -->
            <AnomaliesSection v-if="!spaceActive" />
          </div>
        </Transition>

        <!-- Relationships: types, weight meters & the solo lens -->
        <Transition name="pane">
          <div v-if="relTypesOpen" class="canvas-pane reltypes-pane">
            <div class="panel-title">{{ t('rail.relationships') }}</div>
            <!-- Dynamics lens: recolour bonds warm <-> cold by feeling -->
            <label v-if="!spaceActive" class="rtl-dyn" :title="t('sentiment.lensHint')">
              <UiIcon class="rtl-dyn-ic" name="thermometer" :size="14" />
              <span class="rtl-dyn-label">{{ t('sentiment.lens') }}</span>
              <span
                class="rtl-dyn-ramp"
                :style="{ background: `linear-gradient(90deg, ${dynamicsGradient})` }"
                aria-hidden="true"
              ></span>
              <input
                type="checkbox"
                class="switch"
                :checked="dynamicsOn"
                :aria-label="t('sentiment.lens')"
                @change="toggleDynamics"
              />
            </label>
            <!-- Certainty lens: solid facts stay crisp, shaky ones dissolve into dots -->
            <label v-if="!spaceActive" class="rtl-dyn" :title="t('sources.lens.hint')">
              <UiIcon class="rtl-dyn-ic" name="circle-dashed" :size="14" />
              <span class="rtl-dyn-label">{{ t('sources.lens.name') }}</span>
              <svg class="rtl-cert" viewBox="0 0 44 6" aria-hidden="true">
                <line x1="2" y1="3" x2="13" y2="3" />
                <line x1="17" y1="3" x2="42" y2="3" stroke-dasharray="0.1 4.2" />
              </svg>
              <input
                type="checkbox"
                class="switch"
                :checked="store.certaintyLens"
                :aria-label="t('sources.lens.name')"
                @change="store.setCertaintyLens(!store.certaintyLens)"
              />
            </label>
            <div class="rtl-scroll">
              <button
                v-for="(row, i) in relTypeRows"
                :key="row.key"
                class="rtl-row cp-stagger"
                :class="{ solo: soloType === row.key, faded: soloType && soloType !== row.key }"
                :aria-pressed="soloType === row.key"
                :style="{ '--i': i, '--rc': row.color }"
                :title="t('graph.rel.rowTitle', { count: row.count })"
                @click="toggleSolo(row.key)"
              >
                <UiIcon class="rtl-glyph" :name="iconOr(row.glyph, 'link')" :size="14" />
                <span class="rtl-name">{{ row.label }}</span>
                <span class="rtl-count">{{ row.count }}</span>
                <span class="rtl-meter" :title="t('graph.rel.weight')">
                  <span class="rtl-meter-axis"></span>
                  <span
                    class="rtl-meter-fill"
                    :class="{ neg: row.weight < 0 }"
                    :style="meterStyle(row.weight)"
                  ></span>
                </span>
              </button>
            </div>
            <!-- Romance intel: mutual sparks, longing, triangles & rivalries -->
            <div v-if="hasRomance" class="rtl-romance">
              <div class="rtl-romance-title">{{ t('graph.rel.romance') }}</div>
              <div
                v-for="(m, i) in romance.mutual"
                :key="'m' + i"
                class="rtl-rom-row cp-stagger"
                :style="{ '--i': i }"
              >
                <UiIcon class="rtl-rom-icon rom-beat" name="heart" :size="14" />
                <span class="rtl-rom-text">
                  <b>{{ personName(m.a) }}</b>
                  <UiIcon class="rtl-rom-mutual" name="arrow-left-right" :size="12" />
                  <b>{{ personName(m.b) }}</b>
                </span>
              </div>
              <div
                v-for="(u, i) in romance.unrequited"
                :key="'u' + i"
                class="rtl-rom-row cp-stagger"
                :style="{ '--i': romance.mutual.length + i }"
              >
                <UiIcon class="rtl-rom-icon rom-drift" name="heart-crack" :size="14" />
                <span class="rtl-rom-text">
                  <b>{{ personName(u.from) }}</b> {{ t('graph.rel.pinesFor') }}
                  <b>{{ personName(u.to) }}</b>
                </span>
              </div>
              <div
                v-for="(tri, i) in romance.triangles"
                :key="'t' + i"
                class="rtl-rom-row rtl-rom-triangle cp-stagger"
                :style="{ '--i': romance.mutual.length + romance.unrequited.length + i }"
              >
                <UiIcon class="rtl-rom-icon rom-spin" name="triangle" :size="14" />
                <span class="rtl-rom-text">
                  {{ tri.map((id) => personName(id)).join(' → ') }} → …
                </span>
              </div>
              <div
                v-for="(rv, i) in romance.rivals"
                :key="'r' + i"
                class="rtl-rom-row cp-stagger"
                :style="{
                  '--i':
                    romance.mutual.length + romance.unrequited.length + romance.triangles.length + i
                }"
              >
                <UiIcon class="rtl-rom-icon rom-clash" name="swords" :size="14" />
                <span class="rtl-rom-text">
                  {{ rv.admirers.map((id) => personName(id)).join(' & ') }}
                  {{ t('graph.rel.vieFor') }}
                  <b>{{ personName(rv.crush) }}</b>
                </span>
              </div>
            </div>

            <!-- Social gravity: pull friend/crush clusters together (organic layout) -->
            <div class="rtl-gravity" :title="t('graph.rel.gravityTitle')">
              <UiIcon
                class="rtl-gravity-icon"
                :class="{ pulling: socialPull > 1 }"
                name="orbit"
                :size="14"
              />
              <span class="rtl-gravity-label">{{ t('graph.rel.gravity') }}</span>
              <input
                v-model.number="socialPull"
                class="rtl-gravity-slider"
                type="range"
                :aria-label="t('graph.rel.gravity')"
                min="1"
                max="4"
                step="0.5"
              />
              <span class="rtl-gravity-val">×{{ socialPull.toFixed(1) }}</span>
            </div>

            <div class="rtl-hint">
              {{ soloType ? t('graph.rel.hintSolo') : t('graph.rel.hint') }}
            </div>
          </div>
        </Transition>

        <!-- Dynamics lens key (the cold <-> warm ramp + width = intensity) -->
        <Transition name="pane">
          <DynamicsLegend
            v-if="dynamicsActive"
            :counts="dynamicsCounts"
            @close="dynamicsOn = false"
          />
        </Transition>
        <!-- Certainty lens key (the four steps + how many bonds sit in each) -->
        <Transition name="pane">
          <CertaintyLegend
            v-if="certainty.active.value"
            :counts="certainty.counts.value"
            :light="store.isLightTheme"
            @close="store.setCertaintyLens(false)"
            @ripple="certainty.startRipple()"
          />
        </Transition>

        <!-- Legend -->
        <Transition name="pane">
          <div v-if="legendOpen" class="canvas-pane graph-legend">
            <div class="panel-title">{{ t('graph.legend.title') }}</div>
            <div class="leg-section">
              <div class="leg-section-label">{{ t('graph.legend.nodes') }}</div>
              <div class="leg-row cp-stagger" :style="{ '--i': 0 }">
                <div class="leg-dot" :style="{ background: legendColors.male }"></div>
                {{ t('data.gender.male') }}
              </div>
              <div class="leg-row cp-stagger" :style="{ '--i': 1 }">
                <div class="leg-dot" :style="{ background: legendColors.female }"></div>
                {{ t('data.gender.female') }}
              </div>
            </div>
            <div class="leg-section">
              <div class="leg-section-label">{{ t('graph.legend.lines') }}</div>
              <template v-if="legendColors.sides">
                <div class="leg-row cp-stagger" :style="{ '--i': 2 }">
                  <div
                    class="leg-line"
                    :style="{
                      background: `linear-gradient(90deg, ${legendColors.father}, ${legendColors.fatherEnd})`
                    }"
                  ></div>
                  {{ t('graphLooks.sides.fatherSide') }}
                </div>
                <div class="leg-row cp-stagger" :style="{ '--i': 2 }">
                  <div
                    class="leg-line"
                    :style="{
                      background: `linear-gradient(90deg, ${legendColors.mother}, ${legendColors.motherEnd})`
                    }"
                  ></div>
                  {{ t('graphLooks.sides.motherSide') }}
                </div>
              </template>
              <div v-else class="leg-row cp-stagger" :style="{ '--i': 2 }">
                <div class="leg-line" :style="{ background: legendColors.parentChild }"></div>
                {{ t('data.relTypes.parent_child') }}
              </div>
              <div class="leg-row cp-stagger" :style="{ '--i': 3 }">
                <div
                  class="leg-line leg-dashed"
                  :style="{ borderColor: legendColors.spouse }"
                ></div>
                {{ t('data.relTypes.spouse') }}
              </div>
              <div class="leg-row cp-stagger" :style="{ '--i': 4 }">
                <div
                  class="leg-line leg-dashed"
                  :style="{ borderColor: legendColors.adopted }"
                ></div>
                {{ t('data.relTypes.adopted') }}
              </div>
            </div>
          </div>
        </Transition>
      </div>
      <!-- Text alternative to the picture (WCAG 1.1.1): who is in the tree, with
         life spans and key relatives, capped; hidden until something in it has focus -->
      <CanvasAlt v-if="!spaceActive" id="graph-alt" :label="t('a11y.graph.altLabel')">
        <p id="graph-alt-summary">
          {{ t('a11y.graph.altSummary', { count: store.persons.length }) }}
        </p>
        <p>{{ altSelectionText }}</p>
        <p v-if="dynamicsOn && dynamicsCounts">
          {{ t('a11y.graph.altDynamics') }} {{ t('sentiment.counts', dynamicsCounts) }}
        </p>
        <button type="button" class="btn btn-sm btn-outline" @click="openDirectoryFromAlt">
          {{ t('a11y.graph.altOpenDirectory') }}
        </button>
        <p v-if="altModel.total > altModel.rows.length">
          {{ t('a11y.graph.altTruncated', { shown: altModel.rows.length, total: altModel.total }) }}
        </p>
        <ul class="graph-alt-list">
          <li
            v-for="r in altModel.rows"
            :key="r.id"
            :aria-current="store.selectedPersonIds.includes(r.id) ? 'true' : undefined"
          >
            {{ altRowText(r) }}
          </li>
        </ul>
      </CanvasAlt>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, watch, nextTick, onMounted, onUnmounted, toRaw } from 'vue'
import * as d3 from 'd3'
import { useMainStore } from '../store/index.js'
import { api } from '../api'
import {
  nodeColor,
  getLinkStroke,
  getLinkWidth,
  getLinkEmphOpacity,
  getLinkMarker,
  getDashArray,
  isPaternal,
  isMaternal,
  ENDED_STATUSES
} from './graph/linkHelpers.js'
import {
  parentOf,
  parentSideColors,
  parentSideStroke,
  sideEnds,
  sideForGround
} from './graph/parentSides'
import { lookFor, resolveCap, dashFor } from './graph/lineLooks'
import { computeAgeYPositions, yearAtAgeY } from './graph/layoutAge.js'
import {
  computeGenLayout,
  SPOUSE_GAP,
  NODE_GAP,
  FAMILY_GAP,
  BASE_NODE_RADIUS
} from './graph/familyTreeLayout'
import {
  familyIndex,
  scopeOf,
  siblingClusters,
  couplePairs,
  arrangeSiblingsXY,
  arrangeCouplesXY,
  scopedRefreshTargets
} from './graph/arrangeFamily'
import ArrangeMenu from './arrange/ArrangeMenu.vue'
import {
  shortestPath,
  egoDistances,
  mutualLikesKeys,
  romanceInsights
} from './graph/graphInsights.js'
import {
  drawYearGuides,
  updateAdaptiveYearGuides,
  drawGenGuides,
  removeGuides,
  updateGenPreview,
  removeGenPreview,
  resolveGenTarget,
  nearestGenRowY,
  getNewGenY,
  cleanupEmptyGenRows,
  reconcileGenRows,
  drawCurrentYearLine,
  removeCurrentYearLine,
  cancelGuideTimers,
  setGuideCalendar
} from './graph/guideLines.js'
import { useGraphAnimation } from './graph/useGraphAnimation.js'
import { useTimeTravel } from './time/useTimeTravel'
import { useAsOf } from './timeframes/useAsOf'
import { toOrdinal } from '../../../shared/calendarMath'
import { auraLineBetween } from '../../../shared/auras'
import { WebGLGraphRenderer } from './graph/webgl/WebGLGraphRenderer.js'
import { auraNodeVisual, auraUnderline } from './auras/auraVisual.js'
import { descendantCounts, starMagnitude, starSizeMul } from './graph/constellation'
import { inkLook, inkLinkColor, inkNodeFill, inkSideColor } from './graph/inkStyle.js'
import {
  stampFamilyContext,
  bezierControls,
  nearestCurveT,
  bendCurveAt,
  toCurveFrame
} from './graph/linkRouting.js'
import { createLinkShapeEditor } from './graph/linkShapeEditor.js'
import {
  screenToWorld,
  worldToScreen,
  nodesExtent,
  fitExtent,
  pickNodeOnScreen,
  translateToPin,
  TILT_MAX
} from './graph/webgl/coords.js'
import { shapeAnchor } from './graph/webgl/nodeShapes.js'
import { viewRectXYK } from './webgl/minimapMath'
import { withAlpha } from './webgl/overlayUtils.js'
import SceneTabs from './SceneTabs.vue'
import GraphActionPane from './graph/GraphActionPane.vue'
import WheelLayer from './wheel/WheelLayer.vue'
import WheelConfigModal from './wheel/WheelConfigModal.vue'
import { useActionWheel } from './wheel/useActionWheel'
import { railModes } from './wheel/wheelCore'
import { resolveWheelSlots, resolveWheelSlot } from './graph/wheelModes.js'
// Lazy-loaded through the paid-features gate (its chunk only downloads when
// the plan/caps switchboard allows the 3D view) — see src/renderer/src/paid/.
import { Graph3DView } from '../paid'
import MiniMap from './MiniMap.vue'
import ViewHeader from './ViewHeader.vue'
import CanvasToggles from './CanvasToggles.vue'
import UiIcon, { hasIcon } from './ui/UiIcon.js'
import SearchField from './ui/SearchField.vue'
import CanvasAlt from './ui/CanvasAlt.vue'
import { announce } from '../lib/a11y'
import { singleKeyAllowed } from '../lib/shortcuts'
import {
  readingOrder,
  cycleId,
  nearestInDirection,
  dirOfKey,
  panDelta,
  nudgeDelta,
  revealDelta
} from './graph/graphKeyNav'
import { buildAltRows, ALT_LIMIT } from './graph/graphAlt'
import { lineFxSpec, lineFxApplies } from './graph/webgl/lineFx.js'
import { computeSpotlightLayout, defaultMainCharacter } from './graph/spotlightLayout'
import { useFanMode } from './graph/useFanMode.js'
import FanHud from './graph/FanHud.vue'
import BackgroundPlacer from './graph/background/BackgroundPlacer.vue'
import BackgroundDropPrompt from './graph/background/BackgroundDropPrompt.vue'
import { useGraphBackground } from './graph/background/useGraphBackground.js'
import TracePicker from './kinship/TracePicker.vue'
import { traceRequest } from '../lib/traceRequest'
import { chronicleViewModel } from './chronicle/chronicleModel.js'
import ChroniclePane from './chronicle/ChroniclePane.vue'
import DynamicsLegend from './graph/DynamicsLegend.vue'
import CertaintyLegend from './sources/CertaintyLegend.vue'
import { useCertaintyLens } from './graph/useCertaintyLens.js'
import FamilyLoopsSection from './graph/FamilyLoopsSection.vue'
import TagClusterStrip from './graph/TagClusterStrip.vue'
import { useTagClusters } from './graph/useTagClusters.js'
import { useGraphLanes } from './graph/useGraphLanes.js'
import LanesMenu from './arrange/LanesMenu.vue'
import AnomaliesSection from './anomalies/AnomaliesSection.vue'
import { buildFamilyLoops, sanitizeLoopPrefs, loopHue } from './graph/familyLoops'
import {
  anomalyColor,
  anomalyKind,
  anomalyRole,
  jumpSegments,
  yearOf
} from '../../../shared/anomalies'
import { hexRgb as anomalyRgb } from './anomalies/anomalyDraw.js'
import { hashStr } from './anomalies/anomalyGeometry'
import { anomalyFormation } from './anomalies/anomalyFormation'
import {
  dynamicsWidth,
  effectiveIntensity,
  effectiveSentiment,
  nodeTemperatures,
  sentimentColor,
  sentimentGradient
} from '../../../shared/sentiment'
import PersonPicker from './personForm/PersonPicker.vue'
import KinshipPane from './kinship/KinshipPane.vue'
import KinshipCard from './kinship/KinshipCard.vue'
import KinshipQuiz from './kinship/KinshipQuiz.vue'
import { useKinship, kinClass, kinPalette } from './kinship/useKinship'
import { confirmDialog, toast } from '../lib/dialogs.js'
import { undoToast } from '../lib/undoToast.js'
import { shiftLivesUpdates } from './timeline/timelineEdit.js'
import { translate as tr, useI18n } from '../i18n'
import { relTypeLabel, relRoleLabel, nounLabel, defaultNameLabel } from '../lib/dataLabels'
import { openContextMenu } from '../lib/contextMenu'
import { personMenu, relationshipMenu, docsEntry } from '../lib/menus'
import { reliefFilter, resolveSurface } from '../lib/surfaces/backdropMath'
import { physicalAgeFor } from '../lib/physicalAges'

const store = useMainStore()
const { t, locale } = useI18n()
const tt = useTimeTravel()
// Trait timeframes: names as of the scrubbed year (the overlay cross-fades).
const asOf = useAsOf()
function asOfLabelOf() {
  const y = asOf.year.value
  if (y == null || spaceActive.value) return null
  const L = asOf.labeler.value
  return L.people.size ? (n) => L.labelAt(n.id, y) : null
}
const glCanvasEl = ref(null)
const inkBackdropEl = ref(null)
const medBackdropEl = ref(null)
const surfaceEl = ref(null)
const bgImageEl = ref(null)
const overlayEl = ref(null)
const containerEl = ref(null)
const searchQuery = ref('')
const fanQuery = computed(() => searchQuery.value.toLowerCase().trim()) // Fan's quiet labels
const activeEmphasis = ref('neutral')
const focusOpen = ref(false) // Highlights pane (from the header toggle cluster)
const legendOpen = ref(true) // Legend pane toggle
// Legend swatches follow what the canvas actually paints (水墨 tones in ink).
const legendColors = computed(() => {
  const gs = store.graphSettings
  const look = inkLook(gs, store.theme)
  const node = (hex) => (look.nodes ? inkNodeFill(hex, look.mode) : hex)
  const line = (hex, role) => (look.links ? inkLinkColor(hex, role, look.mode) : hex)
  return {
    male: node(gs.maleColor),
    female: node(gs.femaleColor),
    parentChild: line(gs.parentChildColor, 'vertical'),
    spouse: line(gs.spouseColor, 'horizontal'),
    adopted: line(gs.adoptedColor, 'vertical'),
    // Father / mother side colours (the Lineage lens + Palette → parent sides)
    ...sideLegend(gs, look)
  }
})
// The legend's father / mother swatches: the same ground-lifted colours and
// fade the canvas draws (parentSides.ts sideEnds), inked under the brush look.
function sideLegend(gs, look) {
  const c = parentSideColors(gs)
  const ground = store.isLightTheme ? 'light' : 'dark'
  const fade = gs.parentSideFade !== false
  const ink = (hex) => (look.links ? inkSideColor(hex, look.mode) : hex)
  const f = sideEnds(c.father, gs.parentChildColor, fade, ground)
  const m = sideEnds(c.mother, gs.parentChildColor, fade, ground)
  return {
    father: ink(f.color),
    mother: ink(m.color),
    fatherEnd: ink(f.colorEnd),
    motherEnd: ink(m.colorEnd),
    sides: !!gs.parentSides
  }
}
const relTypesOpen = ref(false) // Relationships pane toggle
const soloType = ref(null) // when set, only this relationship type stays lit
const dynamicsOn = ref(false) // Dynamics lens: bonds warm ↔ cold, width = intensity
const pathAnchor = ref(null) // first ctrl-clicked person (armed, waiting for the second)
const pathInfo = ref(null) // { ids, rels } | { none, fromId, toId } — the traced connection
const egoDepth = ref(0) // Orbit rings: 0 = off, 1..3 = hops kept lit around the selection
const socialPull = ref(1) // Social gravity ×1..×4 — boosts affinity-edge springs (organic)

/** The Orbit ring buttons' tooltip (0 = off, else N hops around the selection). */
function orbitTitle(d) {
  if (d === 0) return t('graph.focus.off')
  return t(d > 1 ? 'graph.focus.orbitOther' : 'graph.focus.orbitOne', { n: d })
}

// `key` names the layout type's copy (graph.modes.<key>.label / .title).
const modes = [
  { id: 'custom', key: 'free', icon: 'hand' },
  { id: 'auto', key: 'organic', icon: 'atom' },
  { id: 'age', key: 'birth', icon: 'calendar' },
  { id: 'generation', key: 'generations', icon: 'network' },
  { id: 'spotlight', key: 'spotlight', icon: 'star' },
  { id: 'fan', key: 'fan', icon: 'rainbow' },
  { id: 'space', key: 'space', icon: 'orbit' }
]

// Program-mode gating: Simple offers the Organic type only; the experimental
// Space type additionally needs Advanced mode + the Labs toggle (caps.space3d).
const visibleModes = computed(() => {
  if (!store.caps.typePicker) return modes.filter((m) => m.id === 'auto')
  return store.caps.space3d ? modes : modes.filter((m) => m.id !== 'space')
})

// ── Scenes ──────────────────────────────────────────────────────────────────
// The graph runs off view:'graph' Scenes: each carries a layout *type*
// (free/organic/birth/generations) plus its node positions and config. The
// interaction code below still thinks in the legacy internal mode ids, so map
// scene types onto them (labels get their user-facing rename in Phase 7).
const MODE_TO_TYPE = {
  custom: 'free',
  auto: 'organic',
  age: 'birth',
  generation: 'generations',
  spotlight: 'spotlight',
  fan: 'fan',
  space: 'space'
}
const TYPE_TO_MODE = {
  free: 'custom',
  organic: 'auto',
  birth: 'age',
  generations: 'generation',
  spotlight: 'spotlight',
  fan: 'fan',
  space: 'space'
}

const graphScenes = computed(() => store.graphScenes)
const activeSceneId = computed(() => store.activeSceneIds.graph)
const activeScene = computed(
  () => graphScenes.value.find((s) => s.id === activeSceneId.value) || null
)
const currentMode = computed(() => {
  const mode = TYPE_TO_MODE[activeScene.value?.type] || 'auto'
  // A 'space' scene degrades gracefully to Free when the experimental type is
  // gated off (Labs off / not Advanced): same positions, no 3D.
  if (mode === 'space' && !store.caps.space3d) return 'custom'
  return mode
})

// ── Experimental Space (3D) handoff ─────────────────────────────────────────
// While a space scene is active, Graph3DView owns the stage AND the working
// copy: the 2D snapshot machinery stands down (see snapshotActiveScene).
const spaceActive = computed(() => currentMode.value === 'space')
const graph3dRef = ref(null)
// Bumped by reloadScenes() (checkpoint revert) so the 3D view re-reads the
// recreated working copy — the working Map itself is not reactive.
const reloadTick = ref(0)
const spaceWorking = computed(() => {
  void reloadTick.value
  void activeScene.value?.type
  return workingOf(activeSceneId.value, 'space')
})

// Live working copies of each scene's arrangement, mutated as the user drags
// and autosaved. A scene holds ONE arrangement PER layout type, so switching
// type reveals that type's own layout without disturbing the others.
//   sceneId → { [layoutType]: { positions: {personId:{x,y}}, config: {...} } }
const working = new Map()
// The per-scene layouts bag, seeded from the stored scene (new `layouts` map,
// or the legacy flat positions/config folded into the scene's own type slot).
function layoutsOf(sceneId) {
  if (!sceneId) return null
  if (!working.has(sceneId)) {
    const s = store.scenes.find((sc) => sc.id === sceneId)
    const bag = s?.layouts ? JSON.parse(JSON.stringify(s.layouts)) : {}
    if (!s?.layouts && s) {
      bag[s.type || 'organic'] = {
        positions: JSON.parse(JSON.stringify(s.positions || {})),
        config: JSON.parse(JSON.stringify(s.config || {}))
      }
    }
    working.set(sceneId, bag)
  }
  return working.get(sceneId)
}
// ── Background picture (graph/background/useGraphBackground.js) ─────────────
const bgCtl = useGraphBackground({
  store,
  layoutsOf,
  activeSceneId,
  schedulePersist,
  switchScene,
  getBounds: () => nodesExtent(ctx.nodesData)
})
const bgState = bgCtl.state
const bgCamera = () => ctx.renderer?.bgImage?.camera() || { x: 0, y: 0, k: 1 }
const bgBounds = () => nodesExtent(ctx.nodesData)
// The Birth axis speaks the project's display calendar (custom calendars):
// re-label the year guides + the Now line; the layout itself never moves.
setGuideCalendar(store.axisCalendar)
watch(
  () => store.axisCalendar,
  (ac) => {
    if (!setGuideCalendar(ac) || currentMode.value !== 'age' || !ctx.yearGuideCtx) return
    updateAdaptiveYearGuides(ctx, true)
    refreshCurrentYearLine(false)
    ctx.renderer?.requestRedraw()
  }
)
watch(
  () => [store.backdropImages, store.theme],
  () => {
    bgCtl.sync()
    ctx.renderer?.requestRedraw()
  }
)
watch(
  () => [bgState.status, bgState.bg],
  () => ctx.renderer?.requestRedraw() // the night sky steps aside for a picture
)

// The arrangement for one layout type (defaults to the scene's active type),
// created empty on first touch so a fresh type computes its layout on entry.
function workingOf(sceneId, type) {
  const bag = layoutsOf(sceneId)
  if (!bag) return null
  const t = type || activeScene.value?.type || 'organic'
  if (!bag[t]) bag[t] = { positions: {}, config: {} }
  return bag[t]
}

// ── Shared mutable context ──────────────────────────────────────────────────
const ctx = {
  simulation: null,
  zoomBehavior: null,
  zoomSelection: null,
  renderer: null,
  nodesData: [],
  linksData: [],
  animTimer: null,
  resizeObserver: null,
  transform: { x: 0, y: 0, k: 1 },
  genRowYValues: [],
  genRowSpacing: 140,
  arrowSize: 9, // animated arrowhead size for lineage emphasis
  activeSnapshot: null, // the active scene's working positions ({id:{x,y}} | null)
  containerRef: null, // set in onMounted
  ticked: null, // set below
  requestRedraw: null
}
let hoverId = null // node currently hovered (for glow)
let hoverLinkId = null // bond currently hovered (halo preview + pointer cursor)
let couplesHiSet = null // ids highlighted by the Marriage filter, or null

const { cancelAnimation, finishAnimation, animateToPositionsWithReset } = useGraphAnimation(ctx)

// Each layout type gets a signature transition, so switching type reads as a
// deliberate rearrangement rather than a jump:
//   • Free    — a soft settle, nodes near the centre easing out first (bloom).
//   • Organic — a quick relax before the force sim takes over.
//   • Birth   — a top-down cascade down the year axis, like sediment falling.
//   • Gens    — a springy top-to-bottom snap into generation rows.
// Scene switches use the bloom so a whole new arrangement unfolds from the
// middle outward.
function centerOf(nodes) {
  // nodesExtent loops (Math.min(...xs) overflows the call stack on huge trees).
  const e = nodesExtent(nodes)
  if (!e) return { x: 0, y: 0 }
  return { x: (e.minX + e.maxX) / 2, y: (e.minY + e.maxY) / 2 }
}
function bloomStagger(spread = 260) {
  const c = centerOf(ctx.nodesData)
  return {
    stagger: spread,
    staggerBy: (n, t) => Math.hypot((t?.x ?? n.x) - c.x, (t?.y ?? n.y) - c.y)
  }
}
// Durations + stagger are kept so the whole transition (duration + stagger)
// always finishes in under 0.5s.
const MOTION = {
  auto: () => ({ ease: d3.easeCubicOut, duration: 340 }),
  custom: () => ({ ease: d3.easeCubicInOut, duration: 320, ...bloomStagger(140) }),
  age: () => ({
    ease: d3.easeCubicOut,
    duration: 300,
    stagger: 170,
    staggerBy: (n, t) => t?.y ?? n.y
  }),
  generation: () => ({
    ease: d3.easeBackOut.overshoot(1.4),
    duration: 320,
    stagger: 160,
    staggerBy: (n, t) => t?.y ?? n.y
  }),
  // Spotlight: the cast blooms outward ring by ring from the lead.
  spotlight: () => {
    const lead = ctx.motionTargets?.[spotlightMain.value]
    return {
      ease: d3.easeBackOut.overshoot(1.2),
      duration: 300,
      stagger: 190,
      staggerBy: (n, t) => {
        const c = lead || centerOf(ctx.nodesData)
        return Math.hypot((t?.x ?? n.x) - c.x, (t?.y ?? n.y) - c.y)
      }
    }
  }
}

// ── Minimap (top-left) ──────────────────────────────────────────────────────
// Reads the hot ctx directly and pans by driving the shared d3.zoom behaviour,
// so the camera transform stays the single source of truth.
const minimapRef = ref(null)
const minimapAdapter = {
  // The minimap works in render-space (logical × view stretch) so its dot cloud and
  // viewport box match the stretched on-screen layout; the uniform camera (x,y,k)
  // maps that space to the screen, so getView/panTo need no stretch awareness.
  getBounds: () => {
    const e = nodesExtent(ctx.nodesData)
    if (!e) return e
    const sx = ctx.transform.sx ?? 1,
      sy = ctx.transform.sy ?? 1
    return { minX: e.minX * sx, minY: e.minY * sy, maxX: e.maxX * sx, maxY: e.maxY * sy }
  },
  getView: () => {
    const el = ctx.containerRef
    return viewRectXYK(ctx.transform, el?.clientWidth || 0, el?.clientHeight || 0)
  },
  drawContent: (g, proj, colors) => {
    const sel = store.selectedPersonId
    const gsx = ctx.transform.sx ?? 1,
      gsy = ctx.transform.sy ?? 1
    let selNode = null
    if (store.isInk) {
      // 水墨: a tiny ink sketch — hairline bonds under soft ink dots.
      g.strokeStyle = withAlpha(colors.t1, 0.22)
      g.lineWidth = 0.7
      g.beginPath()
      for (const d of ctx.linksData) {
        const a = d.source,
          b = d.target
        if (typeof a !== 'object' || typeof b !== 'object') continue
        g.moveTo(a.x * gsx * proj.sx + proj.ox, a.y * gsy * proj.sy + proj.oy)
        g.lineTo(b.x * gsx * proj.sx + proj.ox, b.y * gsy * proj.sy + proj.oy)
      }
      g.stroke()
      g.fillStyle = withAlpha(colors.t1, 0.62)
      for (const n of ctx.nodesData) {
        if (n.id === sel) {
          selNode = n
          continue
        }
        g.beginPath()
        g.arc(n.x * gsx * proj.sx + proj.ox, n.y * gsy * proj.sy + proj.oy, 1.7, 0, Math.PI * 2)
        g.fill()
      }
    }
    if (!store.isInk) g.fillStyle = withAlpha(colors.t2, 0.55)
    for (const n of store.isInk ? [] : ctx.nodesData) {
      if (n.id === sel) {
        selNode = n
        continue
      }
      g.fillRect(n.x * gsx * proj.sx + proj.ox - 1, n.y * gsy * proj.sy + proj.oy - 1, 2, 2)
    }
    if (selNode) {
      g.fillStyle = colors.accent
      g.beginPath()
      g.arc(
        selNode.x * gsx * proj.sx + proj.ox,
        selNode.y * gsy * proj.sy + proj.oy,
        2.5,
        0,
        Math.PI * 2
      )
      g.fill()
    }
  },
  panTo: (wx, wy, opts) => {
    const el = ctx.containerRef
    if (!el || !ctx.zoomBehavior || !ctx.zoomSelection) return
    const k = ctx.transform.k
    const t = d3.zoomIdentity
      .translate(el.clientWidth / 2 - wx * k, el.clientHeight / 2 - wy * k)
      .scale(k)
    if (opts?.smooth) {
      ctx.zoomSelection.transition().duration(260).call(ctx.zoomBehavior.transform, t)
    } else {
      ctx.zoomSelection.interrupt().call(ctx.zoomBehavior.transform, t)
    }
  }
}

// ── Emphasis ────────────────────────────────────────────────────────────────
function emphVisual() {
  return activeEmphasis.value
}

const lineageOptions = [
  { id: 'neutral', labelKey: 'graph.focus.default' },
  { id: 'paternal', labelKey: 'graph.focus.paternal' },
  { id: 'maternal', labelKey: 'graph.focus.maternal' }
]
const lineageIndex = computed(() => {
  const idx = lineageOptions.findIndex((o) => o.id === activeEmphasis.value)
  return idx >= 0 ? idx : 0
})

const genderOptions = [
  { id: 'normal', labelKey: 'graph.focus.default' },
  { id: 'male', labelKey: 'data.gender.male' },
  { id: 'female', labelKey: 'data.gender.female' }
]
const activeGender = ref('normal')
const genderIndex = computed(() => {
  const idx = genderOptions.findIndex((o) => o.id === activeGender.value)
  return idx >= 0 ? idx : 0
})

function setGenderHighlight(which) {
  if (activeGender.value === which) return
  activeGender.value = which
  applyGenderHighlight()
}

// Highlights are now visual filters computed at draw time in nodeVisual()/linkVisual().
// Toggling one just flags the renderer to re-sync node/link styles and redraw.
function markNodeStyles() {
  ctx.renderer?.markNodeStylesDirty()
  ctx.requestRedraw?.()
}
function markLinkStyles() {
  ctx.renderer?.markLinkStylesDirty()
  ctx.requestRedraw?.()
}

// ── Relationships pane (types, weights & the solo lens) ─────────────────────
// The legacy trio still reads its colour from the Style panel; every other
// registry type carries its own swatch.
function relTypeColor(def) {
  const gs = store.graphSettings
  if (def.key === 'spouse') return gs.spouseColor
  if (def.key === 'adopted') return gs.adoptedColor
  if (def.key === 'parent_child') return gs.parentChildColor
  return def.color || gs.parentChildColor
}
const relTypeRows = computed(() => {
  const counts = new Map()
  for (const r of store.relationships) counts.set(r.type, (counts.get(r.type) || 0) + 1)
  return store.relTypes.map((d) => ({
    key: d.key,
    label: relTypeLabel(d),
    glyph: d.glyph,
    weight: d.weight,
    directed: d.directed,
    color: relTypeColor(d),
    count: counts.get(d.key) || 0
  }))
})
// Weight meter geometry: a centre-anchored bar. Positive (structural) fills to
// the right in the type colour; negative (repel) fills left in a warning red.
function meterStyle(weight) {
  const pct = Math.min(1, Math.abs(weight)) * 50
  return weight >= 0 ? { left: '50%', width: pct + '%' } : { right: '50%', width: pct + '%' }
}
// Click a type to "solo" it — every other edge fades back (an edge lens). The
// dimming happens in linkVisual; here we just flip state and restyle.
function toggleSolo(key) {
  soloType.value = soloType.value === key ? null : key
  markLinkStyles()
}
watch(soloType, () => markLinkStyles())

// ── Dynamics lens (relationship sentiment — src/shared/sentiment.ts) ────────
// Every bond recolours on the cold ↔ warm ramp and its width becomes its
// intensity; each person rings in their overall temperature. Colours are
// computed once per data / palette / toggle change (never per frame) and read
// by linkVisual / nodeVisual; toggling just restyles (the renderer tweens it).
const dynamicsActive = computed(() => dynamicsOn.value && !spaceActive.value)
const dynamicsLinks = computed(() => {
  if (!dynamicsActive.value) return null
  const pal = store.dynamicsPalette
  const defs = store.relTypeByKey
  const out = new Map()
  for (const r of store.relationships) {
    const s = effectiveSentiment(r, defs.get(r.type))
    const i = effectiveIntensity(r)
    out.set(r.id, { s, i, color: sentimentColor(s, pal), width: dynamicsWidth(i) })
  }
  return out
})
const dynamicsNodes = computed(() => {
  if (!dynamicsActive.value) return null
  const pal = store.dynamicsPalette
  const defs = store.relTypeByKey
  const temps = nodeTemperatures(store.relationships, (k) => defs.get(k))
  const out = new Map()
  for (const [id, T] of temps) if (T.heat > 0.02) out.set(id, sentimentColor(T.t, pal))
  return out
})
const dynamicsCounts = computed(() => {
  const L = dynamicsLinks.value
  if (!L) return null
  const c = { warm: 0, neutral: 0, cold: 0 }
  for (const v of L.values()) {
    if (v.s > 0.15) c.warm++
    else if (v.s < -0.15) c.cold++
    else c.neutral++
  }
  return c
})
const dynamicsGradient = computed(() => sentimentGradient(store.dynamicsPalette))
function toggleDynamics() {
  dynamicsOn.value = !dynamicsOn.value
}
watch([dynamicsLinks, dynamicsNodes], () => {
  markNodeStyles()
  markLinkStyles()
})

// ── Certainty lens + dotted uncertain bonds (graph/useCertaintyLens.js) ─────
const certainty = useCertaintyLens({ store, ctx, spaceActive, markNodeStyles, markLinkStyles })

// ── Connection trace (ctrl-click two people) ────────────────────────────────
// First ctrl-click arms an anchor; the second runs a BFS over EVERY edge type
// and lights the shortest chain — nodes stay lit, path links become flowing
// marching-ants, everything else recedes. Esc or ✕ clears.
const pathIdSet = computed(() => new Set(pathInfo.value?.ids || []))
const pathRelIdSet = computed(() => new Set((pathInfo.value?.rels || []).map((r) => r.id)))
const pathActive = computed(() => !!pathInfo.value && !pathInfo.value.none)

function handlePathClick(node) {
  store.relPopup = null
  if (!pathAnchor.value || pathInfo.value) {
    // (Re)arm on this person.
    pathInfo.value = null
    pathAnchor.value = node.id
  } else if (pathAnchor.value === node.id) {
    pathAnchor.value = null // disarm
  } else {
    const res = shortestPath(pathAnchor.value, node.id, store.relationships)
    pathInfo.value = res || { none: true, fromId: pathAnchor.value, toId: node.id }
    pathAnchor.value = null
  }
}

function clearPath() {
  pathInfo.value = null
  pathAnchor.value = null
}

function personName(id) {
  return store.persons.find((p) => p.id === id)?.name || tr('graph.unnamed')
}
function personColor(id) {
  const p = store.persons.find((x) => x.id === id)
  return p ? nodeColor(p.gender, store.graphSettings, p.gender_t) : 'var(--accent)'
}

/** The traced chain as displayable hops: person chips + the joining role label. */
const pathHops = computed(() => {
  const info = pathInfo.value
  if (!info || info.none) return []
  return info.ids.map((id, i) => {
    let via = null
    if (i > 0) {
      const r = info.rels[i - 1]
      const def = store.relTypeByKey.get(r.type)
      if (r.label) via = { text: r.label, glyph: def?.glyph || 'link' }
      else if (!def) via = { text: r.type, glyph: 'link' }
      else if (def.directed) {
        // rels[i-1] joins ids[i-1] → ids[i]; name the PREVIOUS person's role.
        const prevIsA = r.person_a_id === info.ids[i - 1]
        via = {
          text: tr('graph.path.roleOf', { role: relRoleLabel(def, prevIsA ? 'a' : 'b') }),
          glyph: def.glyph
        }
      } else via = { text: relTypeLabel(def), glyph: def.glyph }
    }
    return { id, name: personName(id), color: personColor(id), via }
  })
})

// Members vanished (person/relationship deleted) → the trace no longer holds,
// and a selected bond that no longer exists must leave the action pane.
watch(
  () => store.relationships.length + ':' + store.persons.length,
  () => {
    if (pathInfo.value || pathAnchor.value) clearPath()
    const selRel = store.relPopup?.rel
    if (selRel && !store.relationships.some((r) => r.id === selRel.id)) store.relPopup = null
    // Wheel-mode anchors must not outlive their targets either.
    if (linkAnchorId.value && !store.persons.some((p) => p.id === linkAnchorId.value)) {
      linkAnchorId.value = null
    }
    if (deleteArm.value) deleteArm.value = null
  }
)
watch([pathInfo, pathAnchor], () => {
  markNodeStyles()
  markLinkStyles()
})

// ── Orbit rings (ego view) ──────────────────────────────────────────────────
// With a person selected, everyone fades by hop distance beyond the chosen
// ring count. Recomputed only while active.
const egoMap = computed(() => {
  if (!egoDepth.value || !store.selectedPersonId) return null
  return egoDistances(store.selectedPersonId, store.relationships)
})
watch([egoDepth, egoMap], () => {
  markNodeStyles()
  markLinkStyles()
})

// ── Kinship lens (see the family through one person's eyes) ─────────────────
// With the lens on, every node rings in its kin colour and carries a floating
// label naming what it is to the viewpoint person ("second cousin", 表姐,
// farmor…); outsiders recede. Switching it on ripples outward from the
// viewpoint — closest kin first — like a stone dropped in water.
const kinship = useKinship()
// Tag strip clusters + the Physics chapter's extra forces (graph/useTagClusters.js)
const clusters = useTagClusters({
  store,
  ctx,
  mode: currentMode,
  sceneId: activeSceneId,
  workingOf: (id) => workingOf(id),
  persist: (id) => schedulePersist(id),
  glide: (moved) => {
    applyArrangement(moved, { record: false })
    keepInView(moved)
  },
  hidden: (n) => nodeTimeHidden(n),
  kinIndex: () => kinship.index.value,
  relink: () => applyLinkForceParams(),
  frame: () => keepInView()
})
const tagStripOpen = clusters.open
// Lanes: everyone stands in a column, drops push people aside (graph/useGraphLanes.js)
const lanes = useGraphLanes({
  store,
  ctx,
  mode: currentMode,
  sceneId: activeSceneId,
  workingOf: (id) => workingOf(id),
  persist: (id) => schedulePersist(id),
  capture: () => captureLayoutState(),
  glide: (moved) => applyArrangement(moved, { record: false }),
  finish: () => finishAnimation(),
  ticked: () => ticked(),
  snapshot: () => snapshotActiveScene(),
  reduced: () => prefersReducedMotion()
})
ctx.laneSnap = lanes.snapTargets
function toggleLanes() {
  if (!lanes.supported.value) return
  const done = lanes.toggle()
  if (!done) return
  const key = { on: 'flashOn', restored: 'flashRestored', kept: 'flashOff' }[done]
  showWheelFlash('columns-3', t(`graph.lanes.${key}`))
}
function pickLanes(id) {
  if (id === 'toggle') toggleLanes()
  else if (id === 'keep') lanes.setKeep(!lanes.keep.value)
  else if (id === 'insert') lanes.setInsertDrops(!lanes.insertDrops.value)
  else if (id === 'tidy') lanes.tidy()
  else lanes.setWidth(id)
}
// Opening the strip over live clusters: slide them out from under it.
watch(tagStripOpen, (v) => {
  if (v && clusters.activeIds.value.length) setTimeout(() => keepInView(), 360)
})
const kinOpen = ref(false) // Kinship pane (header toggle)
const kinAnchor = ref(null) // the viewpoint person
const kinLensOn = ref(false)
const kinFilter = ref('all') // all | blood | marriage | ancestors | descendants
const kinWalkSet = ref(null) // Kin walker matches (Set incl. the anchor) | null
const quizOpen = ref(false)

const kinLensMap = computed(() =>
  kinLensOn.value && kinAnchor.value && !spaceActive.value ? kinship.lensOf(kinAnchor.value) : null
)
const kinColors = computed(() => {
  void store.theme
  void store.accent
  return kinPalette()
})

function kinIncluded(k) {
  if (!k) return false
  if (k.kind === 'self') return true
  switch (kinFilter.value) {
    case 'blood':
      return k.kind === 'blood'
    case 'marriage':
      return ['spouse', 'inlaw', 'affine', 'coparent', 'step'].includes(k.kind)
    case 'ancestors':
      return k.kind === 'blood' && k.down === 0
    case 'descendants':
      return k.kind === 'blood' && k.up === 0
    default:
      return true
  }
}

// Reveal timing: a plain clock the rAF loop advances (outside reactivity, like
// the rest of the hot path). 0 = no reveal running → everything fully shown.
let kinRevealT0 = 0
let kinNow = 0
const KIN_STEP_MS = 115
// Read live (not once at load) so flipping the OS setting takes effect at once.
const kinReduced = () => prefersReducedMotion()
function kinRank(k) {
  if (!k) return 12
  switch (k.kind) {
    case 'self':
      return 0
    case 'blood':
      return k.up + k.down
    case 'spouse':
      return 1
    case 'social':
      return 3
    case 'distant':
      return 6 + Math.min(4, k.hops || 0)
    default:
      return k.up + k.down + 1
  }
}
function kinRevealP(k) {
  if (!kinRevealT0) return 1
  const t = (kinNow - kinRevealT0 - Math.min(kinRank(k), 10) * KIN_STEP_MS) / 380
  return t <= 0 ? 0 : t >= 1 ? 1 : 1 - Math.pow(1 - t, 3)
}
// The reveal itself runs in the renderer (setRankReveal): nodeVisual /
// linkVisual tag each lens member with its closeness rank and the renderer
// fades the ranks in per frame — no full restyle of every person and bond on
// every frame of the 2.6 s ripple. This loop only keeps the clock for the
// overlay (ripple ring + pills) and hands back to plain styling at the end.
function startKinReveal() {
  if (kinReduced()) return
  kinRevealT0 = performance.now()
  kinNow = kinRevealT0
  const total = 10 * KIN_STEP_MS + 1500
  ctx.renderer?.setRankReveal({
    t0: kinRevealT0,
    step: KIN_STEP_MS,
    dur: 380,
    nodeFloor: 0.08,
    linkFloor: 0.2
  })
  const loop = () => {
    kinNow = performance.now()
    ctx.renderer?.requestRedraw()
    if (kinNow - kinRevealT0 < total && kinLabelLens.value) requestAnimationFrame(loop)
    else {
      kinRevealT0 = 0
      ctx.renderer?.setRankReveal(null)
      markNodeStyles()
      markLinkStyles()
    }
  }
  requestAnimationFrame(loop)
}

// The floating labels, rebuilt only when the lens, filter or language changes
// (never per frame): id → { text, color, rank }.
// Titles come from the lens when it's on, else from the Spotlight lead.
const kinLabelLens = computed(
  () =>
    kinLensMap.value ||
    (spotlightActive.value && spotlightTitles.value && spotlightMain.value
      ? kinship.lensOf(spotlightMain.value)
      : null)
)
const kinLabelAnchor = computed(() => (kinLensMap.value ? kinAnchor.value : spotlightMain.value))
const kinLabels = computed(() => {
  const L = kinLabelLens.value
  if (!L) return null
  void kinship.kinLang.value
  const out = new Map()
  for (const [id, k] of L) {
    if (k.kind === 'self' || k.kind === 'distant') continue
    if (kinLensMap.value && !kinIncluded(k)) continue
    out.set(id, {
      text: kinship.nameOf(k, kinLabelAnchor.value, id),
      color: kinColors.value[kinClass(k)],
      rank: kinRank(k)
    })
  }
  return out
})

function kinOverlay() {
  const L = kinLabelLens.value
  // A connection trace / orbit owns the canvas while it's up.
  if (!L || pathActive.value || egoMap.value) return null
  let wave = null
  if (kinRevealT0) {
    const e = kinNow - kinRevealT0
    const a = ctx.nodesData.find((n) => n.id === kinLabelAnchor.value)
    if (a && e < 1500) {
      wave = { x: a.x, y: a.y, r: e * 0.7, alpha: 1 - e / 1500, color: kinColors.value.self }
    }
  }
  return {
    labels: kinLabels.value,
    reveal: (id) => kinRevealP(L.get(id)),
    hidden: (n) => nodeTimeHidden(n),
    wave,
    light: store.isLightTheme
  }
}

let kinPrevKey = ''
watch([kinLensMap, kinFilter], () => {
  const key = kinLensMap.value ? kinAnchor.value + ':' + kinFilter.value : ''
  if (key && key !== kinPrevKey) startKinReveal()
  kinPrevKey = key
  markNodeStyles()
  markLinkStyles()
})
watch([() => kinship.kinLang.value, kinWalkSet], () => {
  markNodeStyles()
  markLinkStyles()
})
watch(kinOpen, (open) => {
  // Default viewpoint: the selection, else the Spotlight lead.
  if (open && !kinAnchor.value) {
    kinAnchor.value = store.selectedPersonId || (spotlightActive.value ? spotlightMain.value : null)
  }
  if (!open) {
    kinLensOn.value = false
    kinWalkSet.value = null
  }
})
// The viewpoint person was deleted → the lens has nothing to look through.
watch(
  () => store.persons.length,
  () => {
    if (kinAnchor.value && !store.persons.some((p) => p.id === kinAnchor.value)) {
      kinAnchor.value = null
      kinLensOn.value = false
    }
  }
)

/** Action pane's 🧬 Kin: look through this person's eyes. */
function openKinLens(id) {
  kinAnchor.value = id
  kinOpen.value = true
  kinLensOn.value = true
}
/** Select + glide to a person named in a kinship surface. */
function kinFocus(id) {
  if (!id) return
  store.selectPerson(id, { modal: false })
  focusOnPerson(id)
}

// The set of currently-selected people (multi-select aware). linkVisual() reads
// this to light up the bonds touching the selection; null when nothing is picked.
const selectionSet = computed(() => {
  const ids = store.selectedPersonIds
  if (ids && ids.length) return new Set(ids)
  if (store.selectedPersonId) return new Set([store.selectedPersonId])
  return null
})
// Bonds selected directly — a single clicked line (relPopup) or a marquee's bond
// set. linkVisual() gives these the bright, flowing "selected" treatment.
const selectedRelIdSet = computed(() => {
  const set = new Set(store.selectedRelationshipIds || [])
  const one = store.relPopup?.rel?.id
  if (one) set.add(one)
  return set.size ? set : null
})

// ── Family loops (Focus pane) ───────────────────────────────────────────────
// Soft formless loops around a mother / father / couple and their line, drawn
// on the overlay (graph/webgl/familyLoopsDraw.js). Who goes in a loop is pure
// (graph/familyLoops.ts) over the shared kinship index; the choice is
// per viewer (localStorage), like the census.
const LOOP_PREFS_KEY = 'familytree.familyLoops'
function loadLoopPrefs() {
  try {
    return sanitizeLoopPrefs(JSON.parse(localStorage.getItem(LOOP_PREFS_KEY) || 'null'))
  } catch {
    return sanitizeLoopPrefs(null)
  }
}
const loopPrefs = ref(loadLoopPrefs())
watch(loopPrefs, (v) => {
  try {
    localStorage.setItem(LOOP_PREFS_KEY, JSON.stringify(v))
  } catch {
    /* storage full or blocked: the choice just will not persist */
  }
})
let loopHoverId = null // the family loop under the pointer (overlay hit test)

// Who is looped depends on these four choices only — a primitive key, so the
// Line / Room / Waist sliders and style changes never rebuild the list.
const loopQuery = computed(() => {
  const p = loopPrefs.value
  return p.on ? [p.anchor, p.kids, p.generations, p.scope].join('|') : ''
})
const loopColorMode = computed(() => loopPrefs.value.color)
const familyLoopList = computed(() => {
  const q = loopQuery.value
  if (!q || spaceActive.value) return null
  const [anchor, kids, generations, scope] = q.split('|')
  const sel = scope === 'selection' ? selectionSet.value || new Set() : null
  return buildFamilyLoops(kinship.index.value, {
    anchor,
    kids,
    generations: Number(generations),
    selection: sel
  })
})

/** '#rrggbb' -> [r, g, b] (null when it is not a plain hex colour). */
function loopRgb(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim())
  if (!m) return null
  const n = parseInt(m[1], 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}
function hslRgb(h, s, l) {
  const k = (n) => (n + h / 30) % 12
  const a = s * Math.min(l, 1 - l)
  const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))
  return [Math.round(f(0) * 255), Math.round(f(8) * 255), Math.round(f(4) * 255)]
}
/** Nudge a colour's lightness by d (-1..1) so neighbouring loops part a little. */
function shade(rgb, d) {
  return rgb.map((v) => Math.round(d > 0 ? v + (255 - v) * d : v * (1 + d)))
}

// Loops + their colour and hover label, rebuilt only when the data, the
// options, the palette or the language change (never per frame).
const familyLoopsDecorated = computed(() => {
  const list = familyLoopList.value
  if (!list) return null
  void locale.value
  const colorMode = loopColorMode.value
  const gs = store.graphSettings
  const light = store.isLightTheme
  void store.accent
  let accent = [168, 50, 33]
  try {
    const v = getComputedStyle(document.documentElement).getPropertyValue('--accent-rgb')
    const parts = v.split(',').map((x) => Number(x.trim()))
    if (parts.length === 3 && parts.every(Number.isFinite)) accent = parts
  } catch {
    /* tests / no DOM */
  }
  const fem = loopRgb(gs.femaleColor) || [217, 112, 159]
  const mal = loopRgb(gs.maleColor) || [91, 143, 224]
  const names = new Map(store.persons.map((x) => [x.id, x.name]))
  const nameOf = (id) => names.get(id) || tr('graph.unnamed')
  return list.map((l) => {
    const h = loopHue(l.id)
    let color
    if (colorMode === 'spectrum') color = hslRgb(h, 0.7, light ? 0.46 : 0.64)
    else {
      const base =
        colorMode === 'accent'
          ? accent
          : l.anchor === 'mother'
            ? fem
            : l.anchor === 'father'
              ? mal
              : fem.map((v, i) => Math.round((v + mal[i]) / 2))
      color = shade(base, ((h / 360) * 2 - 1) * 0.22)
    }
    const who = l.roots.map(nameOf).join(' & ')
    const label = t('graph.loops.label', {
      name: who,
      n: l.members.length,
      g: Math.max(1, l.depth)
    })
    return { ...l, color, label }
  })
})
const familyLoopsKey = computed(() => {
  const p = loopPrefs.value
  return [p.anchor, p.kids, p.generations, p.scope, p.style, p.shape].join('|')
})
// The overlay keeps no reactive deps: repaint when the loops or any look
// option (style, shape, the sliders) change.
watch([familyLoopsDecorated, loopPrefs], () => {
  loopHoverId = null
  ctx.renderer?.requestRedraw()
})

let loopNodeMap = null
let loopNodeSrc = null
let loopNodeLen = -1
function loopNodeById() {
  const nodes = ctx.nodesData
  if (nodes !== loopNodeSrc || nodes.length !== loopNodeLen) {
    loopNodeMap = new Map(nodes.map((n) => [n.id, n]))
    loopNodeSrc = nodes
    loopNodeLen = nodes.length
  }
  return loopNodeMap
}
function familyLoopsOverlay() {
  const loops = familyLoopsDecorated.value
  if (!loops || spaceActive.value) return null
  const light = store.isLightTheme
  return {
    loops,
    style: loopPrefs.value.style,
    shape: loopPrefs.value.shape,
    line: loopPrefs.value.line,
    room: loopPrefs.value.room,
    waist: loopPrefs.value.waist,
    key: familyLoopsKey.value,
    hoverLoopId: loopHoverId,
    hoverPersonId: hoverId,
    nodeById: loopNodeById(),
    radiusOf: (n) => ctx.renderer?.drawnRadius(n) ?? nodeVisual(n).radius,
    hidden: (n) => nodeTimeHidden(n),
    baseRadius: store.graphSettings.nodeRadius || 18,
    light,
    reduced: prefersReducedMotion(),
    labelBg: store.isInk
      ? 'rgba(245,239,224,0.95)'
      : light
        ? 'rgba(255,255,255,0.94)'
        : 'rgba(15,17,23,0.86)',
    labelFg: light ? '#1d2230' : '#eef0f8'
  }
}

// ── Anomalies (special statuses) ────────────────────────────────────────────
// Drawn on the overlay around their people (anomalies/anomalyDraw.js). The
// list is decorated (colour, seeds, translated role/title text) only when the
// data, prefs or language change — the per-frame spec just adds the camera.
let anomalyHoverId = null // the anomaly shape under the pointer (overlay hit test)
const anomaliesDecorated = computed(() => {
  const prefs = store.anomalyPrefs
  if (!prefs.on || spaceActive.value || !store.anomalies.length) return null
  void locale.value
  return store.anomalies.map((a) => {
    const kind = anomalyKind(a.kind)
    const seed = hashStr(a.id)
    const roleText = a.person_ids.map((_, i) => {
      const role = anomalyRole(a, i)
      return t(`anomalies.roles.${role}`, { n: i + 1 })
    })
    const when = yearOf(a.when)
    return {
      id: a.id,
      kind: kind.id,
      col: anomalyRgb(anomalyColor(a)),
      members: a.person_ids,
      jumps: jumpSegments(a),
      seed,
      seed01: seed / 4294967296,
      roleText,
      title: a.name || t(`anomalies.kinds.${kind.id}.name`),
      spanText:
        kind.id === 'revenant' && when != null ? t('anomalies.canvas.returned', { year: when }) : ''
    }
  })
})
watch(
  [
    anomaliesDecorated,
    () => store.anomalyPrefs,
    () => store.anomalyFocusId,
    () => store.anomalyIgnite
  ],
  () => ctx.renderer?.requestRedraw()
)

/** Where a person sits on screen for the anomaly painters: the body's centre
 *  (standing shapes rise above their foot) and its drawn radius. */
function anomalyProject(n) {
  const T = ctx.transform
  const s = worldToScreen(n.x, n.y, T)
  const ps = s.s ?? 1
  const r = (ctx.renderer?.drawnRadius(n) ?? nodeVisual(n).radius) * T.k * ps
  const lift = shapeAnchor(store.graphSettings.nodeShape).hitLift || 0
  return { id: n.id, n, x: s.x, y: s.y - lift * r, r }
}

function anomaliesOverlay() {
  const items = anomaliesDecorated.value
  if (!items) return null
  const prefs = store.anomalyPrefs
  const info = currentMode.value === 'age' ? ctx.yearGuideCtx : null
  const span = info ? info.maxYear - info.minYear || 1 : 1
  return {
    items,
    key: `${store.activeProjectId}|${items.length ? 1 : 0}`,
    nodeById: loopNodeById(),
    project: anomalyProject,
    hidden: (n) => nodeTimeHidden(n),
    light: store.isLightTheme,
    ink: store.isInk,
    reduced: prefersReducedMotion(),
    calm: prefs.motion === 'calm',
    labels: prefs.labels,
    hoverPersonId: hoverId,
    focusId: store.anomalyFocusId ?? anomalyHoverId,
    ignite: store.anomalyIgnite,
    // The Birth layout's y axis is the year: time travellers open wormholes on it.
    yToScreen: info
      ? (p, year, dx) => {
          const wy = info.padding + ((year - info.minYear) / span) * info.usableHeight
          const s = worldToScreen(p.n.x, wy, ctx.transform)
          return { x: s.x + dx * (s.s ?? 1), y: s.y }
        }
      : null,
    jumpText: (j) =>
      t('anomalies.canvas.jump', {
        from: j.from ?? t('anomalies.canvas.unknown'),
        to: j.to ?? t('anomalies.canvas.unknown')
      })
  }
}

/** The anomaly under a client point (its people, or null). */
function anomalyUnder(clientX, clientY) {
  if (!anomaliesDecorated.value || !overlayEl.value) return null
  const rect = overlayEl.value.getBoundingClientRect()
  const id = ctx.renderer?.overlay.anomalyAt(clientX - rect.left, clientY - rect.top)
  return id ? store.anomalies.find((a) => a.id === id) || null : null
}

// Gather (the Anomalies list's button): glide the people into their kind's
// formation as one undoable arrangement step.
watch(
  () => store.anomalyGatherReq,
  (req) => {
    if (!req || spaceActive.value || !ctx.nodesData.length) return
    const a = store.anomalies.find((x) => x.id === req.id)
    if (!a) return
    const byId = loopNodeById()
    const members = a.person_ids
      .map((id) => byId.get(id))
      .filter((n) => n && Number.isFinite(n.x))
      .map((n) => ({ id: n.id, x: n.x, y: n.y }))
    const moved = anomalyFormation(a.kind, members, {
      radius: store.graphSettings.nodeRadius || 18,
      keepY: currentMode.value === 'age'
    })
    if (!moved.size) return
    if (!canArrange.value) {
      toast(t('anomalies.gatherUnavailable'))
      return
    }
    applyArrangement(moved, { pin: true })
  }
)

// ── Romance intel (likes edges) ─────────────────────────────────────────────
const mutualLikes = computed(() => mutualLikesKeys(store.relationships))
const romance = computed(() => romanceInsights(store.relationships))
const hasRomance = computed(() => {
  const r = romance.value
  return r.mutual.length + r.unrequited.length + r.triangles.length + r.rivals.length > 0
})

// Social gravity: re-parameterize the springs live as the slider moves.
watch(socialPull, () => {
  applyLinkForceParams()
  if (currentMode.value === 'auto') ctx.simulation?.alpha(0.4).restart()
})

function applyGenderHighlight() {
  markNodeStyles()
}

// ── Couples highlight ────────────────────────────────────────────────────────
const couplesOptions = [
  { id: 'normal', labelKey: 'graph.focus.default' },
  { id: 'married', labelKey: 'graph.focus.married' },
  { id: 'divorced', labelKey: 'data.relStatus.divorced' },
  { id: 'single', labelKey: 'graph.focus.single' }
]
const activeCouples = ref('normal')
const couplesIndex = computed(() => {
  const idx = couplesOptions.findIndex((o) => o.id === activeCouples.value)
  return idx >= 0 ? idx : 0
})

function setCouplesHighlight(which) {
  if (activeCouples.value === which) return
  activeCouples.value = which
  applyCouplesHighlight()
}

// Precompute the id set highlighted by the Marriage filter (read by nodeVisual/linkVisual).
function recomputeCouplesSet() {
  const c = activeCouples.value
  if (c === 'normal') {
    couplesHiSet = null
    return
  }
  const rels = store.relationships
  const allSpouseIds = new Set(),
    marriedIds = new Set(),
    divorcedIds = new Set()
  rels.forEach((r) => {
    if (r.type !== 'spouse') return
    allSpouseIds.add(r.person_a_id)
    allSpouseIds.add(r.person_b_id)
    if (r.status === 'divorced') {
      divorcedIds.add(r.person_a_id)
      divorcedIds.add(r.person_b_id)
    } else {
      marriedIds.add(r.person_a_id)
      marriedIds.add(r.person_b_id)
    }
  })
  const set = new Set()
  if (c === 'married') marriedIds.forEach((id) => set.add(id))
  else if (c === 'divorced') divorcedIds.forEach((id) => set.add(id))
  else if (c === 'single')
    ctx.nodesData.forEach((n) => {
      if (!allSpouseIds.has(n.id)) set.add(n.id)
    })
  couplesHiSet = set
}

function applyCouplesHighlight() {
  recomputeCouplesSet()
  markNodeStyles()
  markLinkStyles()
}

// ── Date & Deceased highlight ───────────────────────────────────────────────
const deceasedOptions = [
  { id: 'normal', labelKey: 'graph.focus.default' },
  { id: 'deceased', labelKey: 'graph.focus.deceased' },
  { id: 'living', labelKey: 'graph.focus.living' }
]
const activeDeceased = ref('normal')
const deceasedIndex = computed(() => {
  const idx = deceasedOptions.findIndex((o) => o.id === activeDeceased.value)
  return idx >= 0 ? idx : 0
})

function isDeceased(person) {
  if (!store.currentDate) return false
  return person.death?.year && person.death.year <= store.currentDate.year
}

function isLiving(person) {
  if (!store.currentDate) return true
  return !person.death?.year || person.death.year > store.currentDate.year
}

function setDeceasedHighlight(which) {
  if (!store.currentDate) return
  if (activeDeceased.value === which) return
  activeDeceased.value = which
  applyDeceasedHighlight()
}

function applyDeceasedHighlight() {
  markNodeStyles()
}

// ── Action pane support (selection verbs + per-node style overrides) ────────
// Per-node visual overrides ({ size?, color? } by person id) live in the active
// scene's layouts bag under a `styles` key, so they persist through the normal
// scenes:save autosave and follow duplicates/checkpoints like positions do.
// `activeStyles` is the live (non-reactive) object nodeVisual() reads; `uiTick`
// lets the pane's computeds see mutations to it (and to node pins).
let activeStyles = {}
const uiTick = ref(0)

function refreshActiveStyles() {
  const bag = layoutsOf(activeSceneId.value)
  if (bag) {
    if (!bag.styles) bag.styles = {}
    activeStyles = bag.styles
    if (!bag.curves) bag.curves = {}
    activeCurves = bag.curves
  } else {
    activeStyles = {}
    activeCurves = {}
  }
  bgCtl.sync() // the scene's background picture
  applyCurves()
  uiTick.value++
}

// ── Bezier line style: hand-shaped curves ───────────────────────────────────
// Under the `bezier` route each link is a cubic curve. Reshaped links store
// their two control points in the scene bag's `curves` map (by relationship
// id) in the link's own chord frame — { a:[u,v], b:[u,v], s: person_a_id } —
// so a curve follows its people as they move. applyCurves() stamps them onto
// the live link objects as d._curve, which routePoints() reads at draw time.
let activeCurves = {}

// Break points (Shape mode): the same `curves` map holds { p: [[u, v, kind]…], s }
// for hand-shaped lines — graph/linkShapeEditor.js, math in graph/linkPath.ts.
const shapeEditor = createLinkShapeEditor({
  store,
  t: tr,
  getLinks: () => ctx.linksData,
  getNodes: () => ctx.nodesData,
  getCurves: () => activeCurves,
  getTransform: () => ctx.transform,
  overlayEl: () => overlayEl.value,
  clientToWorld,
  pickLink: (w) => {
    const l = ctx.renderer?.pickLink(w.x, w.y, store.graphSettings, linkPickTol())
    return l && !linkTimeHidden(l) ? l : null
  },
  pickNode: (w) => pickVisibleNode(w.x, w.y),
  nodeRadius: (n) => ctx.renderer?.drawnRadius(n),
  capture: () => captureLayoutState(),
  record: (before) => store.recordLayoutStep(before, 'curve'),
  persist: () => schedulePersist(activeSceneId.value),
  reshape: () => ticked(),
  redraw: () => ctx.renderer?.requestRedraw(),
  modeOn: () => editMode.value?.kind === 'shape' && !spaceActive.value && !store.readOnly,
  enabled: () => !spaceActive.value && !store.readOnly && store.activeView === 'graph',
  onEnterMode: () => {
    if (editMode.value?.kind !== 'shape')
      activateEditMode(resolveWheelSlot({ kind: 'shape' }, wheelEnv.value))
  },
  flash: (icon, text) => showWheelFlash(icon, text)
})

function applyCurves() {
  for (const d of ctx.linksData) {
    const rec = activeCurves[d.id]
    if (shapeEditor.stamp(d, rec)) {
      d._curve = null // break points win over the bezier handles
      continue
    }
    if (!rec?.a || !rec?.b) {
      d._curve = null
      continue
    }
    // Endpoints swapped since it was shaped (swap mode): mirror the frame so
    // the curve keeps its on-screen shape.
    d._curve =
      rec.s && rec.s !== d.person_a_id
        ? { a: [1 - rec.b[0], -rec.b[1]], b: [1 - rec.a[0], -rec.a[1]] }
        : { a: rec.a, b: rec.b }
  }
  ctx.renderer?.markGeometryDirty()
  ctx.renderer?.requestRedraw()
}

// The one link whose curve is editable right now: the selected bond, while
// the bezier route is on, lines aren't locked and no edit mode owns clicks.
function curveEditLink() {
  if (store.graphSettings.linkRoute !== 'bezier') return null
  if (store.lockLines || editMode.value || spaceActive.value) return null
  const id = store.relPopup?.rel?.id
  if (!id) return null
  const d = ctx.linksData.find((l) => l.id === id)
  if (!d || d._shape || typeof d.source !== 'object' || linkTimeHidden(d)) return null
  return d
}

let curveDrag = null // { d, kind:'a'|'b'|'body', t, from, downW, downX, downY, moved }
let curveHot = null // 'a' | 'b' — handle under the cursor (drawn larger)

/** Which handle of the editable curve sits under this client point (≤ 11px). */
function pickCurveHandle(d, clientX, clientY) {
  const rect = overlayEl.value.getBoundingClientRect()
  const px = clientX - rect.left,
    py = clientY - rect.top
  const { c1, c2 } = bezierControls(d)
  let best = null,
    bestD = 11
  for (const [c, key] of [
    [c1, 'a'],
    [c2, 'b']
  ]) {
    const s = worldToScreen(c.x, c.y, ctx.transform)
    const dist = Math.hypot(s.x - px, s.y - py)
    if (dist < bestD) {
      bestD = dist
      best = key
    }
  }
  return best
}

/** Is this world point on the editable curve's line (within pick tolerance)? */
function onCurveBody(d, w) {
  return ctx.renderer?.pickLink(w.x, w.y, store.graphSettings, linkPickTol())?.id === d.id
}

/** Press on a handle or on the selected curve → start reshaping it. */
function beginCurveDrag(e, w) {
  const d = curveEditLink()
  if (!d) return false
  const handle = pickCurveHandle(d, e.clientX, e.clientY)
  let kind = handle
  if (!kind) {
    if (pickVisibleNode(w.x, w.y) || !onCurveBody(d, w)) return false
    kind = 'body'
  }
  curveDrag = {
    d,
    kind,
    before: captureLayoutState(), // undo memento, recorded if it actually moves
    t: kind === 'body' ? nearestCurveT(d, w) : 0,
    from: bezierControls(d),
    downW: w,
    downX: e.clientX,
    downY: e.clientY,
    moved: false
  }
  curveHot = handle
  try {
    overlayEl.value.setPointerCapture(e.pointerId)
  } catch {}
  return true
}

function moveCurveDrag(e) {
  const cd = curveDrag
  if (!cd.moved && Math.hypot(e.clientX - cd.downX, e.clientY - cd.downY) > 2) cd.moved = true
  if (!cd.moved) return
  const w = clientToWorld(e.clientX, e.clientY)
  const S = cd.d.source,
    T = cd.d.target
  let next
  if (cd.kind === 'body') {
    next = bendCurveAt(cd.d, cd.t, { x: w.x - cd.downW.x, y: w.y - cd.downW.y }, cd.from)
  } else {
    // Handles follow the cursor, keeping the grab offset from the press.
    const base = cd.kind === 'a' ? cd.from.c1 : cd.from.c2
    const p = { x: base.x + w.x - cd.downW.x, y: base.y + w.y - cd.downW.y }
    const other = cd.kind === 'a' ? cd.from.c2 : cd.from.c1
    const uvP = toCurveFrame(S, T, p),
      uvO = toCurveFrame(S, T, other)
    next = cd.kind === 'a' ? { a: uvP, b: uvO } : { a: uvO, b: uvP }
  }
  activeCurves[cd.d.id] = { a: next.a, b: next.b, s: cd.d.person_a_id }
  cd.d._curve = { a: next.a, b: next.b }
  ticked()
}

function endCurveDrag() {
  const cd = curveDrag
  curveDrag = null
  if (cd?.moved) {
    store.recordLayoutStep(cd.before, 'curve')
    schedulePersist(activeSceneId.value)
  }
  ctx.renderer?.requestRedraw()
}

/** Double-click on the editable curve (or a handle) → back to the default. */
function resetCurveAt(e, w) {
  const d = curveEditLink()
  if (!d) return false
  if (!pickCurveHandle(d, e.clientX, e.clientY) && !onCurveBody(d, w)) return false
  if (activeCurves[d.id]) {
    store.recordLayoutStep(captureLayoutState(), 'curve')
    delete activeCurves[d.id]
    d._curve = null
    schedulePersist(activeSceneId.value)
    ticked()
    showWheelFlash('rotate-ccw', tr('graph.flash.curveReset'))
  }
  return true
}

// What the overlay draws for the editable curve: tangent arms + two handles.
function curveHandlesOpts() {
  const d = curveEditLink()
  if (!d) return null
  const { c1, c2 } = bezierControls(d)
  return {
    s: { x: d.source.x, y: d.source.y },
    t: { x: d.target.x, y: d.target.y },
    c1,
    c2,
    hot: curveDrag && curveDrag.kind !== 'body' ? curveDrag.kind : curveHot
  }
}

/** Apply a style patch ({size} and/or {color}; 1 / null clear back to default)
 *  to every selected person, restyle, and autosave the scene. */
function setSelectedStyle(patch) {
  const bag = layoutsOf(activeSceneId.value)
  if (!bag || !store.selectedPersonIds.length) return
  store.recordLayoutStep(captureLayoutState(), 'style')
  if (!bag.styles) bag.styles = {}
  activeStyles = bag.styles
  for (const id of store.selectedPersonIds) {
    const next = { ...(activeStyles[id] || {}) }
    if ('size' in patch) {
      if (!patch.size || patch.size === 1) delete next.size
      else next.size = patch.size
    }
    if ('color' in patch) {
      if (!patch.color) delete next.color
      else next.color = patch.color
    }
    if (Object.keys(next).length) activeStyles[id] = next
    else delete activeStyles[id]
  }
  uiTick.value++
  markNodeStyles()
  schedulePersist(activeSceneId.value)
}

// The pane's chips reflect the primary (last-touched) selected person.
const selStyle = computed(() => {
  void uiTick.value
  const ids = store.selectedPersonIds
  const ov = ids.length ? activeStyles[ids[ids.length - 1]] : null
  return { size: ov?.size ?? 1, color: ov?.color ?? null }
})

const selPinned = computed(() => {
  void uiTick.value
  const id = store.selectedPersonId
  if (!id) return false
  const n = ctx.nodesData.find((x) => x.id === id)
  return !!n && n.fx != null
})

function togglePinSelected() {
  const id = store.selectedPersonId
  const n = id && ctx.nodesData.find((x) => x.id === id)
  if (!n) return
  if (n.fx != null) {
    n.fx = null
    n.fy = null
    if (currentMode.value === 'auto') ctx.simulation?.alpha(0.15).restart()
  } else {
    n.fx = n.x
    n.fy = n.y
  }
  uiTick.value++
}

/** Glide the camera to a person (kept at ≥1.1× so the arrival feels close). */
function focusOnPerson(id) {
  cameraTouched = true // the camera is the user's now: no auto-fit
  const n = ctx.nodesData.find((x) => x.id === id)
  const el = ctx.containerRef
  if (!n || !el || !ctx.zoomBehavior) return
  const k = Math.max(ctx.transform.k, 1.1)
  const sx = ctx.transform.sx ?? 1,
    sy = ctx.transform.sy ?? 1
  const t = d3.zoomIdentity
    .translate(el.clientWidth / 2 - n.x * sx * k, el.clientHeight / 2 - n.y * sy * k)
    .scale(k)
  ctx.zoomSelection
    ?.transition()
    .duration(520)
    .ease(d3.easeCubicInOut)
    .call(ctx.zoomBehavior.transform, t)
}

/** Arm the connection trace from this person (pane's Trace button). */
function traceFrom(id) {
  pathInfo.value = null
  pathAnchor.value = id
}

/** Trace the chain between the two selected people directly. */
function tracePair([a, b]) {
  pathAnchor.value = null
  pathInfo.value = shortestPath(a, b, store.relationships) || { none: true, fromId: a, toId: b }
}

/** The trace picker's choice: trace from the armed person, then glide the
 *  camera to frame the whole chain (both ends at least). */
function traceTo(id) {
  const from = pathAnchor.value
  if (!from || from === id) return
  tracePair([from, id])
  frameIds(pathActive.value ? pathInfo.value.ids : [from, id])
}
function frameIds(ids) {
  const el = ctx.containerRef
  if (!el || !ctx.zoomBehavior || spaceActive.value) return
  cameraTouched = true
  const want = new Set(ids)
  const e = nodesExtent(ctx.nodesData.filter((n) => want.has(n.id)))
  if (!e) return
  const sx = ctx.transform.sx ?? 1,
    sy = ctx.transform.sy ?? 1
  const { width, height } = areaSize(el)
  // Frame the pair in the band between the headers and the trace card.
  const top = Math.min(150, height * 0.16)
  const band = height - top - Math.min(390, height * 0.42)
  const ok = band > 180
  const fit = fitExtent(
    e.minX * sx,
    e.minY * sy,
    e.maxX * sx,
    e.maxY * sy,
    width,
    ok ? band : height * 0.72,
    60,
    1.4
  )
  if (ok) fit.y += top
  allowZoomOutTo(fit.k)
  ctx.zoomSelection
    ?.transition()
    .duration(620)
    .ease(d3.easeCubicInOut)
    .call(ctx.zoomBehavior.transform, d3.zoomIdentity.translate(fit.x, fit.y).scale(fit.k))
}

// "Trace connection to…" from another view's menu: arm here, picker open.
watch(traceRequest, (req) => {
  if (!req || !store.persons.some((p) => p.id === req.id)) return
  traceFrom(req.id)
})

// ── Right-click menus ───────────────────────────────────────────────────────
// A person, a bond and the empty canvas (2D and the 3D Space) each open a
// context menu: lib/menus.ts builds the shared person / bond verbs, the graph
// adds the action pane's. Built only when a menu opens — nothing here runs per
// pointer move. The right button never starts a drag / pan / marquee (every
// pointerdown handler returns for button !== 0; the 3D view's right-DRAG pans,
// so a contextmenu that ends a real drag opens nothing).
const MENU_SIZES = [
  // GraphActionPane's presets (labels: graphActions.sizes.<id>.*)
  { id: 's', v: 0.7 },
  { id: 'm', v: 1 },
  { id: 'l', v: 1.4 },
  { id: 'xl', v: 1.9 }
]
const MENU_COLORS = [
  // GraphActionPane's swatches, named for the menu (ctx.graph.colours.<id>)
  { id: 'blue', c: '#6c8ef5' },
  { id: 'pink', c: '#f06292' },
  { id: 'amber', c: '#f5a623' },
  { id: 'green', c: '#4caf72' },
  { id: 'violet', c: '#a06cf5' },
  { id: 'cyan', c: '#26c6da' },
  { id: 'red', c: '#ef5350' },
  { id: 'slate', c: '#8a93a6' }
]
let rightDown = null // { x, y } of the last right-button press
let menuKeyAt = 0 // when Shift+F10 / the Menu key was last pressed on the stage

function onRightDown(e) {
  if (e.button === 2) rightDown = { x: e.clientX, y: e.clientY }
}
function onMenuKey(e) {
  if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) menuKeyAt = Date.now()
}

/** Size ▸ / Colour ▸ — the pane's node styling, for whoever is selected. */
function styleMenuItems() {
  if (spaceActive.value) return []
  const cur = selStyle.value
  return [
    {
      id: 'size',
      label: t('ctx.person.size'),
      icon: 'maximize-2',
      items: MENU_SIZES.map((s) => ({
        label: t(`graphActions.sizes.${s.id}.title`),
        hint: t(`graphActions.sizes.${s.id}.label`),
        checked: cur.size === s.v,
        run: () => setSelectedStyle({ size: s.v })
      }))
    },
    {
      id: 'colour',
      label: t('ctx.person.colour'),
      icon: 'palette',
      items: [
        {
          label: t('ctx.person.defaultColour'),
          icon: 'rotate-ccw',
          checked: !cur.color,
          run: () => setSelectedStyle({ color: null })
        },
        { separator: true },
        ...MENU_COLORS.map((c) => ({
          label: t(`ctx.graph.colours.${c.id}`),
          swatch: c.c,
          checked: cur.color === c.c,
          run: () => setSelectedStyle({ color: c.c })
        }))
      ]
    }
  ]
}

/** The action pane's single-person verbs (same visibility rules). */
function personMenuVerbs(id) {
  if (spaceActive.value) return []
  const n = ctx.nodesData.find((x) => x.id === id)
  const anchor = pathAnchor.value && pathAnchor.value !== id ? pathAnchor.value : null
  const pinned = !!n && n.fx != null
  return [
    {
      id: 'focus',
      label: t('ctx.person.focus'),
      icon: 'locate-fixed',
      run: () => focusOnPerson(id)
    },
    anchor && {
      id: 'trace-to',
      label: t('ctx.person.traceTo', { name: personName(anchor) }),
      icon: 'route',
      run: () => tracePair([anchor, id])
    },
    { id: 'trace', label: t('ctx.person.traceConn'), icon: 'route', run: () => traceFrom(id) },
    { id: 'kinship', label: t('ctx.person.kinship'), icon: 'dna', run: () => openKinLens(id) },
    store.caps.typePicker &&
      !(spotlightActive.value && spotlightMain.value === id) && {
        id: 'spotlight',
        label: t('ctx.person.spotlight'),
        icon: 'star',
        run: () => setMainCharacter(id)
      },
    store.caps.typePicker &&
      !(fanActive.value && fanMain.value === id) && {
        id: 'fan',
        label: t('ctx.person.fan'),
        icon: 'rainbow',
        run: () => setFanCentre(id)
      },
    currentMode.value === 'auto' &&
      n && {
        id: 'pin',
        label: pinned ? t('ctx.person.unpin') : t('ctx.person.pin'),
        icon: pinned ? 'pin-off' : 'pin',
        checked: pinned,
        run: togglePinSelected
      },
    { separator: true },
    ...styleMenuItems()
  ]
}

/** Several selected people: the pane's bulk verbs. */
function selectionMenuVerbs(ids) {
  const flat = !spaceActive.value
  return [
    flat &&
      ids.length === 2 && {
        id: 'trace-pair',
        label: t('graphActions.traceConnection'),
        icon: 'route',
        run: () => tracePair([ids[0], ids[1]])
      },
    flat && {
      id: 'frame',
      label: t('graph.ctrl.frameSelection'),
      icon: 'scan',
      run: frameSelection
    },
    ...styleMenuItems(),
    { separator: true },
    {
      id: 'clear-selection',
      label: t('ctx.person.clearSelection'),
      icon: 'x',
      run: () => store.clearGraphSelection()
    }
  ]
}

function openPersonMenu(e, id) {
  const sel = store.selectedPersonIds
  const multi = sel.length > 1 && sel.includes(id)
  if (!multi) {
    // Like a click (without the profile card), so the menu clearly applies to them.
    store.relPopup = null
    store.selectPerson(id, { modal: false })
  }
  const m = multi
    ? personMenu(id, { selection: [...sel], extra: selectionMenuVerbs(sel) })
    : personMenu(id, { extra: personMenuVerbs(id), topic: 'graph', noTrace: spaceActive.value })
  openContextMenu(e, m.items, m.header)
}

function openBondMenu(e, link, at = null) {
  const id = link.id
  const r = store.relationships.find((x) => x.id === id)
  if (!r) return
  const solo = soloType.value === r.type
  const m = relationshipMenu(id, {
    // The same bond pane a left-click on the line opens.
    onEdit: () => {
      store.selectPerson(null, { modal: false })
      store.relPopup = at ? { rel: link, ...at } : { rel: link }
    },
    extra: [
      !spaceActive.value && {
        id: 'solo',
        label: solo ? t('ctx.rel.showAll') : t('ctx.rel.solo'),
        icon: solo ? 'eye' : 'filter',
        run: () => toggleSolo(r.type)
      },
      ...shapeEditor.bondMenuItems(link)
    ]
  })
  openContextMenu(e, m.items, m.header)
}

/** Empty canvas: add, camera, layout, selection, view toggles, style, docs.
 *  `w` = the world point under the cursor (null in 3D / from the keyboard). */
function openCanvasMenu(e, w) {
  const ro = store.readOnly
  const flat = !spaceActive.value
  const mode = modes.find((m) => m.id === currentMode.value)
  const layouts = visibleModes.value
  const visibleIds = flat ? ctx.nodesData.filter((n) => !nodeTimeHidden(n)).map((n) => n.id) : []
  const anySelected = hasSelection.value || !!store.relPopup || store.marqueeActive
  const arrangeItem = (kind, order, icon) => ({
    label: t(`arrange.${order}`),
    icon,
    run: () => (kind === 'siblings' ? arrangeSiblings(order) : arrangeCouples(order))
  })
  const items = [
    !ro && {
      id: 'add-here',
      label: t('ctx.canvas.addHere'),
      icon: 'user-plus',
      run: () => (flat && w ? addPersonAt(w) : store.openForm())
    },
    {
      id: 'fit',
      label: t('ctx.canvas.fit'),
      icon: 'maximize',
      run: () => (flat ? fitAll() : graph3dRef.value?.fitAll())
    },
    { separator: true },
    layouts.length > 1 && {
      id: 'layout',
      label: t('ctx.canvas.layout'),
      icon: 'layout-grid',
      hint: mode ? t(`graph.modes.${mode.key}.label`) : undefined,
      items: layouts.map((m) => ({
        label: t(`graph.modes.${m.key}.label`),
        icon: m.icon,
        checked: currentMode.value === m.id,
        run: () => {
          if (currentMode.value !== m.id) switchMode(m.id)
        }
      }))
    },
    {
      id: 'refresh',
      label: t('ctx.canvas.refresh'),
      icon: 'refresh-cw',
      run: () => (flat ? refreshLayout() : graph3dRef.value?.refreshLayout())
    },
    canArrange.value && {
      id: 'arrange',
      label: t('ctx.canvas.arrange'),
      icon: 'list-ordered',
      items: [
        { heading: t('arrange.siblings') },
        arrangeItem('siblings', 'ltr', 'arrow-right'),
        arrangeItem('siblings', 'rtl', 'arrow-left'),
        { heading: t('arrange.couples') },
        arrangeItem('couples', 'maleLeft', 'mars'),
        arrangeItem('couples', 'maleRight', 'venus'),
        arrangeItem('couples', 'random', 'shuffle')
      ]
    },
    { separator: true },
    flat &&
      visibleIds.length > 0 && {
        id: 'select-all',
        label: t('ctx.canvas.selectAll'),
        icon: 'square-dashed',
        run: () => store.setMarqueeSelection({ personIds: visibleIds, relIds: [] })
      },
    anySelected && {
      id: 'clear-selection',
      label: t('ctx.person.clearSelection'),
      icon: 'x',
      run: () => store.clearGraphSelection()
    },
    editMode.value && {
      id: 'exit-mode',
      label: t('graph.hud.exitAria'),
      icon: 'circle-x',
      kbd: 'Esc',
      run: exitEditMode
    },
    { separator: true },
    {
      id: 'lock',
      label: t('ctx.canvas.lockNodes'),
      icon: 'lock',
      checked: !!store.lockNodes,
      run: () => (store.lockNodes = !store.lockNodes)
    },
    {
      id: 'clean',
      label: t('ctx.canvas.cleanView'),
      icon: 'eye-off',
      checked: !!store.cleanView,
      run: () => (store.cleanView = !store.cleanView)
    },
    flat &&
      lanes.supported.value && {
        id: 'lanes',
        label: t('graph.lanes.toggle'),
        icon: 'columns-3',
        checked: lanes.active.value,
        run: toggleLanes
      },
    flat && {
      id: 'tilt',
      label: t('ctx.canvas.tilt'),
      icon: 'rotate-3d',
      checked: tiltOn.value,
      run: toggleTilt
    },
    { separator: true },
    {
      id: 'style',
      label: t('ctx.styleView'),
      icon: 'palette',
      run: () => store.toggleSettings(true, { layer: 'view' })
    },
    { separator: true },
    docsEntry('graph'),
    docsEntry('graph-edit')
  ]
  openContextMenu(e, items, {
    title: t('rail.graph'),
    subtitle: mode ? t(`graph.modes.${mode.key}.label`) : undefined,
    icon: 'graph'
  })
}

function onStageContextMenu(e) {
  const tgt = e.target
  const on2d = !spaceActive.value && tgt === overlayEl.value
  // (OrbitControls already prevented the 3D canvas' native menu — that's fine.)
  const on3d =
    spaceActive.value && tgt instanceof Element && tgt.classList.contains('space3d-overlay')
  if (!on2d && !on3d) return // the search box, panes, bars… keep their own menus
  if (on2d && e.defaultPrevented) return
  const down = rightDown
  rightDown = null
  const viaKeyboard = Date.now() - menuKeyAt < 600
  menuKeyAt = 0
  // A right-drag (the 3D view pans with it) ends in a contextmenu too: no menu.
  if (!viaKeyboard && down && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5) {
    e.preventDefault()
    return
  }
  if (nameBubble.value) commitNameBubble(true)
  if (viaKeyboard) {
    // Shift+F10 / Menu key: the person the keyboard is on, else the canvas.
    const id = on2d ? kbCursorId || store.selectedPersonId : store.selectedPersonId
    if (id && store.persons.some((p) => p.id === id)) openPersonMenu(e, id)
    else {
      // "Add person here" lands mid-view.
      const r = overlayEl.value.getBoundingClientRect()
      openCanvasMenu(e, on2d ? clientToWorld(r.left + r.width / 2, r.top + r.height / 2) : null)
    }
    return
  }
  if (on3d) {
    const hit = graph3dRef.value?.pickAt?.(e.clientX, e.clientY)
    if (hit?.node) openPersonMenu(e, hit.node.id)
    else if (hit?.link) openBondMenu(e, hit.link, { x: hit.x, y: hit.y - 10 })
    else openCanvasMenu(e, null)
    return
  }
  if (shapeEditor.contextMenu(e)) return // a break point's own menu
  const w = clientToWorld(e.clientX, e.clientY)
  const node = pickVisibleNode(w.x, w.y)
  if (node) return openPersonMenu(e, node.id)
  let link = store.lockLines
    ? null
    : ctx.renderer?.pickLink(w.x, w.y, store.graphSettings, linkPickTol())
  if (link && linkTimeHidden(link)) link = null
  if (link) return openBondMenu(e, link)
  openCanvasMenu(e, w)
}

// ── Action wheel (hold W) ─────────────────────────────────────────────────
// Holding W (or Tab, with the canvas focused by mouse) blooms a radial menu of edit modes under the cursor; flick
// toward one and release to enter it. An active mode routes plain clicks to
// its verb (delete, link, paint…) until Esc / a quick tap of the key exits. Slots are
// user-configurable (WheelConfigModal → store.wheelSlots, per project). The
// hold-key protocol, wheel state, flash and burst are shared with the timeline
// and groups wheels (wheel/useActionWheel.ts); the graph keeps its modes here.
const editMode = ref(null) // the active resolved slot, or null
const linkAnchorId = ref(null) // link mode: first of the two consecutive clicks
const deleteArm = ref(null) // delete mode: { id, isRel } awaiting the confirm click
const ghostMouse = ref(null) // link mode: cursor (container px) for the ghost line
const nameBubble = ref(null) // add mode: { id, x, y, value } inline christening input
const nameInputEl = ref(null)
let deleteArmTimer = null
let lastMouse = null // last hover point in container px — where the wheel opens

const wheelEnv = computed(() => ({
  relTypeByKey: store.relTypeByKey,
  tagById: new Map(store.tags.map((t) => [t.id, t])),
  graphSettings: store.graphSettings,
  caps: store.caps,
  noun: store.noun
}))
const wheelSlots = computed(() => resolveWheelSlots(store.wheelSlots, wheelEnv.value))

const wheel = useActionWheel({
  view: 'graph',
  slots: () => wheelSlots.value,
  containerEl,
  tabTarget: () => overlayEl.value,
  pointer: () => lastMouse,
  isActive: () => store.activeView === 'graph',
  // the add-mode name bubble owns the keys; the 3D stage owns its own controls (for now)
  blocked: () => !!nameBubble.value || spaceActive.value,
  activeId: () => editMode.value?.id || null,
  activate: (s) => activateEditMode(s),
  exit: () => exitEditMode(),
  size: areaSize
})
const {
  wheelOpen,
  wheelConfigOpen,
  wheelConfigSlot,
  onKeyDown: onWheelKeyDown,
  onKeyUp: onWheelKeyUp,
  cancelWheel,
  openConfig: openWheelConfig,
  showFlash: showWheelFlash
} = wheel

// The header's Edit pill mirrors the wheel: the same resolved slots, minus
// empty ones and duplicates, each one click away.
const pillModes = computed(() => {
  const list = railModes(wheelSlots.value)
  // The Birth layout's y axis IS time: Retime is always one click away there
  // (wherever else it's only on the wheel, if the user put it there).
  if (currentMode.value === 'age' && !list.some((s) => s.id === 'retime'))
    list.push(resolveWheelSlot({ kind: 'retime' }, wheelEnv.value))
  // Shaping lines (break points) is always one click away, like Retime in Birth.
  if (store.caps.style !== 'none' && !list.some((s) => s.id === 'shape'))
    list.push(resolveWheelSlot({ kind: 'shape' }, wheelEnv.value))
  return list
})

const pickPillMode = wheel.pickMode

// The HUD reads the live resolved slot, so its label/hint follow a language
// switch while the mode stays on (editMode itself is a snapshot).
const liveEditMode = computed(() => {
  const m = editMode.value
  return (m && wheelSlots.value.find((s) => s.id === m.id)) || m
})

const hudHint = computed(() => {
  const m = liveEditMode.value
  if (!m) return ''
  if (m.kind === 'link' && linkAnchorId.value)
    return tr('graph.hud.linkNext', { name: personName(linkAnchorId.value) })
  if (m.kind === 'delete' && deleteArm.value) return tr('graph.hud.deleteConfirm')
  if (m.kind === 'pin' && currentMode.value !== 'auto') return tr('graph.hud.pinOrganic')
  return m.hint
})

function activateEditMode(s) {
  if (editMode.value?.id === s.id) {
    exitEditMode() // picking the running mode again turns it off
    return
  }
  // Retime drags along the Birth layout's year axis — go there first.
  if (s.kind === 'retime' && currentMode.value !== 'age') switchMode('age')
  editMode.value = s
  linkAnchorId.value = null
  deleteArm.value = null
  ghostMouse.value = null
  markNodeStyles()
  markLinkStyles()
}

watch(editMode, () => {
  shapeEditor.reset()
  ctx.renderer?.requestRedraw()
})

function exitEditMode() {
  editMode.value = null
  linkAnchorId.value = null
  deleteArm.value = null
  ghostMouse.value = null
  markNodeStyles()
  markLinkStyles()
}

// The ghost bond: anchor node → cursor, while link mode waits for click two.
const ghostLink = computed(() => {
  const m = editMode.value
  if (!m || m.kind !== 'link' || !linkAnchorId.value || !ghostMouse.value) return null
  const n = ctx.nodesData.find((x) => x.id === linkAnchorId.value)
  if (!n) return null
  const s = worldToScreen(n.x, n.y, ctx.transform)
  return { x1: s.x, y1: s.y, x2: ghostMouse.value.x, y2: ghostMouse.value.y, color: m.color }
})

/** Route a plain click to the active edit mode's verb. `w` is world coords. */
function handleModeClick(w, node) {
  const m = editMode.value
  if (!m) return
  if (m.kind === 'add') {
    if (node) showWheelFlash('plus', tr('graph.flash.emptySpot'))
    else addPersonAt(w)
    return
  }
  if (node) {
    if (m.kind === 'delete') armOrDelete({ id: node.id, isRel: false })
    else if (m.kind === 'link') linkClick(node)
    else if (m.kind === 'pin') pinClick(node)
    else if (m.kind === 'paint') paintClick(node, m)
    else if (m.kind === 'tag') tagClick(node, m)
    else showWheelFlash(m.icon, tr('graph.flash.bondNotNode'))
    return
  }
  // Empty canvas: the bond-targeting modes pick the line under the cursor.
  let link = ctx.renderer?.pickLink(w.x, w.y, store.graphSettings, linkPickTol())
  if (link && linkTimeHidden(link)) link = null
  if (link && m.kind === 'delete') return armOrDelete({ id: link.id, isRel: true })
  if (link && m.kind === 'end') return endBondClick(link)
  if (link && m.kind === 'swap') return swapBondClick(link)
  // Clicked nothing: release any half-done gesture.
  if (linkAnchorId.value || deleteArm.value) {
    linkAnchorId.value = null
    deleteArm.value = null
    markNodeStyles()
    markLinkStyles()
  }
}

// Delete mode: first click arms (red pulse), the second within a beat commits.
function armOrDelete(target) {
  const cur = deleteArm.value
  if (deleteArmTimer) clearTimeout(deleteArmTimer)
  if (cur && cur.id === target.id) {
    deleteArm.value = null
    doWheelDelete(target)
    return
  }
  deleteArm.value = target
  deleteArmTimer = setTimeout(() => {
    deleteArm.value = null
    markNodeStyles()
    markLinkStyles()
  }, 2600)
  markNodeStyles()
  markLinkStyles()
}

async function doWheelDelete(target) {
  if (target.isRel) {
    const res = await store.deleteRelationship(target.id)
    if (res?.success) showWheelFlash('trash-2', tr('toasts.deletedBond'))
  } else {
    const name = personName(target.id)
    const res = await store.deletePerson(target.id)
    if (res?.success) showWheelFlash('trash-2', tr('toasts.deletedPerson', { name }))
  }
  markNodeStyles()
  markLinkStyles()
}

// Link mode: consecutive clicks bond people; the second click becomes the next
// anchor so chains (parent → child → grandchild) flow without re-arming.
async function linkClick(node) {
  const m = editMode.value
  if (!store.relTypeByKey.has(m.slot.type)) {
    showWheelFlash('triangle-alert', tr('graph.flash.typeGone'))
    exitEditMode()
    return
  }
  if (!linkAnchorId.value) {
    linkAnchorId.value = node.id
    markNodeStyles()
    return
  }
  if (linkAnchorId.value === node.id) {
    linkAnchorId.value = null
    markNodeStyles()
    return
  }
  const a = linkAnchorId.value
  const b = node.id
  const dup = store.relationships.some(
    (r) =>
      r.type === m.slot.type &&
      ((r.person_a_id === a && r.person_b_id === b) || (r.person_a_id === b && r.person_b_id === a))
  )
  if (dup) {
    showWheelFlash(m.icon, tr('graph.flash.alreadyLinked'))
  } else {
    const res = await store.createRelationship({
      person_a_id: a,
      person_b_id: b,
      type: m.slot.type
    })
    if (res?.success) {
      const def = store.relTypeByKey.get(m.slot.type)
      showWheelFlash('check', tr('graph.flash.linked', { type: relTypeLabel(def) || m.label }))
    }
  }
  linkAnchorId.value = b
  markNodeStyles()
  markLinkStyles()
}

function pinClick(node) {
  if (node.fx != null) {
    node.fx = null
    node.fy = null
    if (currentMode.value === 'auto') ctx.simulation?.alpha(0.15).restart()
    showWheelFlash(
      'pin-off',
      tr('graph.flash.released', { name: node.name || tr('graph.flash.node') })
    )
  } else {
    node.fx = node.x
    node.fy = node.y
    showWheelFlash('pin', tr('graph.flash.pinned', { name: node.name || tr('graph.flash.node') }))
  }
  uiTick.value++
}

// Paint mode: tint the node (same color again wipes it back to auto).
function paintClick(node, m) {
  const bag = layoutsOf(activeSceneId.value)
  if (!bag) return
  store.recordLayoutStep(captureLayoutState(), 'style')
  if (!bag.styles) bag.styles = {}
  activeStyles = bag.styles
  const next = { ...(activeStyles[node.id] || {}) }
  if (next.color === m.slot.color) delete next.color
  else next.color = m.slot.color
  if (Object.keys(next).length) activeStyles[node.id] = next
  else delete activeStyles[node.id]
  uiTick.value++
  markNodeStyles()
  schedulePersist(activeSceneId.value)
}

async function tagClick(node, m) {
  const tagId = m.slot.tagId
  const has = (store.tagsOf.get(node.id) || []).some((t) => t.id === tagId)
  const res = has
    ? await store.removeEntityTag(node.id, tagId)
    : await store.addEntityTag(node.id, tagId)
  if (res?.success) {
    const tag = defaultNameLabel(store.tags.find((x) => x.id === tagId)?.label) || m.label
    showWheelFlash(m.icon, tr(has ? 'graph.flash.tagRemoved' : 'graph.flash.tagAdded', { tag }))
  }
}

async function endBondClick(link) {
  if (link.ended?.year) {
    showWheelFlash('hourglass', tr('graph.flash.alreadyEnded'))
    return
  }
  const year = store.currentDate?.year
  if (!year) {
    showWheelFlash('hourglass', tr('graph.flash.needYear'))
    return
  }
  const res = await store.updateRelationship({ id: link.id, ended: { year } })
  if (res?.success) showWheelFlash('hourglass', tr('graph.flash.ended', { year }))
}

async function swapBondClick(link) {
  const def = store.relTypeByKey.get(link.type)
  if (!def?.directed) {
    showWheelFlash('arrow-right-left', tr('graph.flash.noDirection'))
    return
  }
  const res = await store.updateRelationship({
    id: link.id,
    person_a_id: link.person_b_id,
    person_b_id: link.person_a_id
  })
  if (res?.success) showWheelFlash('arrow-right-left', tr('graph.flash.flipped'))
}

// Add mode: drop a new person where the click landed, then christen them via
// the inline bubble (Enter saves, Esc keeps the placeholder name).
async function addPersonAt(w) {
  // Birth layout: the clicked height IS a year — the newcomer is born then.
  const year = currentMode.value === 'age' ? yearAtAgeY(ctx.yearGuideCtx, w.y) : null
  const res = await store.createPerson({
    name: tr('graph.newNoun', { noun: nounLabel(store.noun) }),
    ...(year != null && {
      birth: { year, month: null, day: null, precision: 'year', calendar: 'gregorian' }
    })
  })
  if (!res?.success) return
  await nextTick() // let the persons watcher run updateGraph() first
  const node = ctx.nodesData.find((n) => n.id === res.data.id)
  const m = currentMode.value
  if (node) {
    node.x = w.x
    node.fx = w.x
    if (m !== 'age') node.y = w.y
    if (m === 'auto') {
      // Organic: seed the position and let the simulation settle around it
      node.fx = null
      node.fy = null
      node.vx = 0
      node.vy = 0
      ctx.simulation.alpha(0.1).restart()
    } else if (m !== 'age') {
      node.fy = w.y
    }
    ctx.renderer?.invalidatePicker()
    if (m === 'generation') settleOntoGenRow(node)
    else {
      ticked()
      saveCurrentState()
    }
  }
  const s = worldToScreen(node ? node.x : w.x, node ? node.y : w.y, ctx.transform)
  // A standing shape rises above its foot: open the name box above its crown.
  const crown =
    shapeAnchor(store.graphSettings.nodeShape).top *
    store.graphSettings.nodeRadius *
    ctx.transform.k *
    s.s
  const rise = shapeAnchor(store.graphSettings.nodeShape).lift > 0 ? crown : 0
  nameBubble.value = { id: res.data.id, x: s.x, y: s.y - rise, value: '' }
  await nextTick()
  nameInputEl.value?.focus()
}

async function commitNameBubble(save) {
  const nb = nameBubble.value
  if (!nb) return
  nameBubble.value = null
  const name = (nb.value || '').trim()
  if (save && name) await store.updatePerson({ id: nb.id, name })
}

// ── Snapshot helpers ────────────────────────────────────────────────────────
// Snapshot the live node positions (and generation rows / emphasis) into the
// active scene's working copy. All the legacy per-mode snapshot entry points
// funnel here — a scene has exactly one arrangement.
function snapshotActiveScene() {
  // In the Space (3D) type the 3D view owns the arrangement and writes the
  // working copy itself — snapshotting the (stale) 2D nodes would clobber it.
  if (currentMode.value === 'space') return
  const w = workingOf(activeSceneId.value)
  if (!w) return
  // Save where each node is HEADING: mid-animation (a layout transition, a
  // generation-row glide) the live x/y are an in-between frame, and saving
  // those would restore people off their rows / out of their arrangement.
  const motion = ctx.motionTargets,
    rowY = ctx.rowTargets
  const snap = {}
  ctx.nodesData.forEach((n) => {
    const m = motion?.[n.id]
    snap[n.id] = { x: m ? m.x : n.x, y: rowY?.[n.id] ?? (m ? m.y : n.y) }
  })
  w.positions = snap
  if (currentMode.value === 'generation') {
    w.config.genRowYValues = [...ctx.genRowYValues]
    w.config.genRowSpacing = ctx.genRowSpacing
  }
  w.config.emphasis = activeEmphasis.value
  ctx.activeSnapshot = snap
  schedulePersist(activeSceneId.value)
}
const snapshotMode = snapshotActiveScene

// ── Arrangement undo (moves, curves, node styles, layout refreshes) ─────────
// Arrangement lives in the scene working copies, outside the data history.
// Every user-driven change captures a memento of the active scene's layout
// BEFORE it happens and records it on the store's unified undo timeline, so
// Ctrl+Z reverts a drag exactly like it reverts a data edit. Restoring a
// memento hands back the inverse one (what it replaced) for redo.
const cloneJSON = (v) => JSON.parse(JSON.stringify(v ?? {}))

function captureLayoutState() {
  const scene = activeScene.value
  if (!scene || currentMode.value === 'space' || !ctx.nodesData.length) return null
  // Where each node is HEADING (mid-transition the live x/y are a passing frame).
  const motion = ctx.motionTargets,
    rowY = ctx.rowTargets
  const positions = {}
  for (const n of ctx.nodesData) {
    const m = motion?.[n.id]
    positions[n.id] = { x: m ? m.x : n.x, y: rowY?.[n.id] ?? (m ? m.y : n.y) }
  }
  return {
    sceneId: scene.id,
    type: scene.type || 'organic',
    positions,
    genRows: currentMode.value === 'generation' ? [...ctx.genRowYValues] : null,
    genSpacing: ctx.genRowSpacing,
    curves: cloneJSON(activeCurves),
    styles: cloneJSON(activeStyles),
    mainId:
      currentMode.value === 'spotlight'
        ? spotlightMain.value
        : currentMode.value === 'fan'
          ? fanMain.value
          : null,
    fanCfg: currentMode.value === 'fan' ? { ...fanCfg.value } : null,
    lanes: lanesOfSlot(layoutsOf(scene.id)?.[scene.type || 'organic'])
  }
}
/** A layout slot's lanes config, copied (null = off). */
function lanesOfSlot(slot) {
  const l = slot?.config?.lanes
  return l ? { ...l } : null
}

/** Put a memento back (switching to its scene / the graph view if needed);
 *  returns the inverse memento, or null when its scene no longer exists. */
function restoreLayoutState(state) {
  if (!state) return null
  const scene = store.scenes.find((sc) => sc.id === state.sceneId)
  if (!scene) return null
  if (store.activeView !== 'graph') store.activeView = 'graph'
  const live =
    state.sceneId === activeSceneId.value &&
    (scene.type || 'organic') === state.type &&
    currentMode.value !== 'space'
  // Fold the live arrangement into the working copy so the inverse is exact.
  if (live) {
    finishAnimation()
    snapshotActiveScene()
  }
  const bag = layoutsOf(state.sceneId)
  if (!bag) return null
  const slot = bag[state.type] || (bag[state.type] = { positions: {}, config: {} })
  const inverse = {
    sceneId: state.sceneId,
    type: state.type,
    positions: cloneJSON(slot.positions),
    genRows: slot.config?.genRowYValues ? [...slot.config.genRowYValues] : null,
    genSpacing: slot.config?.genRowSpacing ?? state.genSpacing,
    curves: cloneJSON(bag.curves),
    styles: cloneJSON(bag.styles),
    mainId: slot.config?.mainId ?? null,
    fanCfg:
      state.type === 'fan'
        ? {
            span: slot.config?.span,
            descendants: slot.config?.descendants ?? null,
            compact: slot.config?.compact
          }
        : null,
    lanes: lanesOfSlot(slot)
  }
  slot.positions = cloneJSON(state.positions)
  // (Mementos from before lanes existed carry no `lanes` key: leave it be.)
  if ('lanes' in state) {
    slot.config = { ...(slot.config || {}) }
    if (state.lanes) slot.config.lanes = { ...state.lanes }
    else delete slot.config.lanes
  }
  if (state.mainId) slot.config = { ...(slot.config || {}), mainId: state.mainId }
  if (state.fanCfg) slot.config = { ...(slot.config || {}), ...state.fanCfg }
  if (state.genRows) {
    slot.config = {
      ...(slot.config || {}),
      genRowYValues: [...state.genRows],
      genRowSpacing: state.genSpacing
    }
  }
  bag.curves = cloneJSON(state.curves)
  bag.styles = cloneJSON(state.styles)

  if (state.sceneId !== activeSceneId.value) {
    // Another scene: switching enters it with the restored arrangement.
    switchScene(state.sceneId)
  } else if (live) {
    cancelAnimation()
    ctx.historyRestore = true // a quick glide back, camera stays put
    enterActiveScene()
    ctx.historyRestore = false
    markLinkStyles()
  } else {
    // Same scene, but it shows another layout type now: the restore lands in
    // that type's own arrangement (visible when the user switches back).
    refreshActiveStyles()
    markNodeStyles()
    const key = TYPE_TO_MODE[state.type] ? state.type : 'organic' // type ids = copy keys
    showWheelFlash(
      'rotate-ccw',
      tr('graph.flash.restored', { type: tr(`graph.modes.${key}.label`) })
    )
  }
  lanes.read() // the memento may have switched lanes on / off
  schedulePersist(state.sceneId)
  return inverse
}
const snapshotGenMode = snapshotActiveScene
const saveCurrentState = snapshotActiveScene

// Autosave: every snapshot persists its scene through the data-access chain,
// lightly debounced so bursts (drags, row cleanups) coalesce into one write.
let persistTimer = null
let pendingPersistId = null
function schedulePersist(sceneId) {
  if (!sceneId) return
  if (persistTimer && pendingPersistId !== sceneId) {
    // switching scenes mid-debounce: flush the previous scene's write now
    clearTimeout(persistTimer)
    persistScene(pendingPersistId)
  }
  pendingPersistId = sceneId
  if (persistTimer) clearTimeout(persistTimer)
  persistTimer = setTimeout(() => {
    persistTimer = null
    pendingPersistId = null
    persistScene(sceneId)
  }, 400)
}

function hasSnapshot() {
  return ctx.activeSnapshot && Object.keys(ctx.activeSnapshot).length > 0
}

// Point ctx at the active scene's working arrangement and run its layout
// type's entry (same snapshot-then-animate transition as always).
function enterActiveScene() {
  const w = workingOf(activeSceneId.value)
  ctx.activeSnapshot = w && Object.keys(w.positions).length ? w.positions : null
  activeEmphasis.value = w?.config?.emphasis || 'neutral'
  refreshActiveStyles() // point nodeVisual at this scene's per-node overrides
  removeGuides(ctx)
  const mode = currentMode.value
  if (mode === 'space') {
    // Graph3DView (mounted by spaceActive) enters the scene itself; just make
    // sure the hidden 2D stage is quiet.
    ctx.simulation.stop()
    removeCurrentYearLine(ctx)
    return
  }
  if (mode === 'auto') enterAutoMode()
  else if (mode === 'custom') enterCustomMode()
  else if (mode === 'age') enterAgeMode()
  else if (mode === 'generation') enterGenerationMode()
  else if (mode === 'spotlight') enterSpotlightMode()
  else if (mode === 'fan') enterFanMode()
  applyEmphasis()
}

// ── Scene tab operations ────────────────────────────────────────────────────
function switchScene(id) {
  if (id === activeSceneId.value) return
  graph3dRef.value?.writeBack?.() // fold in a live 3D arrangement first
  // Save BEFORE cancelling: the snapshot reads any in-flight animation's
  // destination, which cancelling would forget.
  if (ctx.nodesData.length) saveCurrentState()
  cancelAnimation()
  store.setActiveScene('graph', id)
  enterActiveScene()
}

// New scene: a clean slate. Starts on Organic with empty layouts, so every
// layout type computes fresh on first entry — a genuinely new arrangement of
// the same people. (Duplicate is the "copy what I have" path.)
async function addScene() {
  graph3dRef.value?.writeBack?.()
  if (ctx.nodesData.length) saveCurrentState()
  const name = tr('graph.scenes.nameN', { n: graphScenes.value.length + 1 })
  const res = await store.createScene('graph', name, {
    type: 'organic',
    layouts: {},
    positions: {},
    config: {}
  })
  if (res?.success) {
    store.setActiveScene('graph', res.data.id)
    enterActiveScene()
  }
}

async function duplicateActiveScene() {
  const id = activeSceneId.value
  if (!id) return
  graph3dRef.value?.writeBack?.()
  saveCurrentState()
  await persistScene(id) // the copy must include unsaved working changes
  const res = await store.duplicateScene(id)
  if (res?.success) {
    store.setActiveScene('graph', res.data.scene.id)
    enterActiveScene()
  }
}

async function removeScene(scene) {
  if (graphScenes.value.length <= 1) return
  const ok = await confirmDialog({
    title: tr('confirm.deleteScene', { name: defaultNameLabel(scene.name) }),
    message: tr('confirm.deleteSceneBody'),
    tone: 'danger'
  })
  if (!ok) return
  const wasActive = scene.id === activeSceneId.value
  working.delete(scene.id)
  await store.deleteScene(scene.id) // re-activates the view's first scene
  if (wasActive) enterActiveScene()
}

/** Persist one scene's working arrangement (every layout type) through the
 *  data-access chain. The active type is also mirrored into the flat
 *  positions/config so legacy readers, checkpoints and duplicates still see
 *  the visible arrangement. */
async function persistScene(sceneId) {
  const bag = working.get(sceneId)
  const scene = store.scenes.find((s) => s.id === sceneId)
  if (!bag || !scene) return
  const type = scene.type || 'organic'
  const active = bag[type] || { positions: {}, config: {} }
  await store.saveScene({
    id: sceneId,
    layouts: JSON.parse(JSON.stringify(bag)),
    positions: JSON.parse(JSON.stringify(active.positions || {})),
    config: JSON.parse(JSON.stringify(active.config || {}))
  })
}

// ── Ticked ──────────────────────────────────────────────────────────────────
// The single render sink. Under WebGL it just marks the picker stale and requests a redraw;
// the renderer's on-demand loop reads node positions and repaints (nodes + links + overlay).
function ticked() {
  if (!ctx.renderer) return
  ctx.renderer.invalidatePicker()
  // Moved nodes are detected by the renderer itself; this covers link shapes
  // that change with the nodes standing still (a reshaped bezier curve).
  ctx.renderer.markGeometryDirty()
  ctx.renderer.requestRedraw()
  if (graphShown.value) minimapRef.value?.redraw()
}

// ── Paused while hidden ─────────────────────────────────────────────────────
// The graph stays mounted under the other views (its arrangement survives a
// view switch), but it must cost nothing there: no simulation ticks, no WebGL
// frames, no minimap. The renderer drops frames while hidden (setHidden) and
// the d3 simulation is parked: anything that restarts it meanwhile (a data
// edit, a project load, a scene entry) only marks it pending, and it resumes
// with its alpha intact when the graph comes back on screen.
const graphShown = computed(() => store.activeView === 'graph' && !store.fullPageOpen)
let simLive = false // the d3 timer is running
let simParked = false // it should be running, but the graph is hidden
function parkWhileHidden(sim) {
  const rawRestart = sim.restart.bind(sim)
  const rawStop = sim.stop.bind(sim)
  sim.restart = () => {
    if (!graphShown.value) {
      simParked = true
      return sim
    }
    simLive = true
    return rawRestart()
  }
  sim.stop = () => {
    simLive = false
    simParked = false
    return rawStop()
  }
  sim.on('end.park', () => {
    simLive = false
    if (autoFitPending) runAutoFit()
  })
  // d3.forceSimulation() starts its timer on creation.
  simLive = true
  if (!graphShown.value) {
    rawStop()
    simLive = false
    simParked = true
  }
  ctx.parkSim = () => {
    if (!simLive) return
    rawStop()
    simLive = false
    simParked = true
  }
  ctx.resumeSim = () => {
    if (!simParked) return
    simParked = false
    if (sim.alpha() > sim.alphaMin() || sim.alphaTarget() > 0) sim.restart()
  }
}
watch(graphShown, (on) => {
  ctx.renderer?.setHidden(!on)
  if (on) {
    ctx.resumeSim?.()
    if (autoFitPending) scheduleAutoFit(450)
    nextTick(() => minimapRef.value?.redraw())
  } else ctx.parkSim?.()
})
ctx.ticked = ticked
ctx.requestRedraw = () => ctx.renderer?.requestRedraw()

function getImageUrl(filePath) {
  return api.getImageUrl(filePath)
}

// Age in years: counted to the current date (or today if none set), capped at death year.
function ageOf(d) {
  if (!d.birth?.year) return null
  const refYear = store.currentDate?.year ?? new Date().getFullYear()
  const phys = physicalAgeFor(d.id, refYear) // a body on its own clock
  if (phys !== undefined) return phys
  const endYear = d.death?.year ? Math.min(d.death.year, refYear) : refYear
  const age = endYear - d.birth.year
  return age >= 0 ? age : null
}

// ── Time travel ─────────────────────────────────────────────────────────────
// While the Time slider is active (tt.gateYear < Infinity) people outside the
// framed window — not yet born, or born before the start nub — collapse to
// opacity 0 (the renderer's style tweens animate the pop-in/out); the freshly-
// appeared get a glow/width flash. Nodes stay in the simulation either way so
// positions never reshuffle while scrubbing. `_tBirth` / `_tAppear` are stamped
// in updateGraph().
const FRESH_YEARS = 1.6

function nodeTimeHidden(n) {
  if (n._tBirth == null) return false
  return n._tBirth > tt.gateYear.value || n._tBirth < tt.gateStartYear.value
}

function linkTimeHidden(d) {
  if (tt.gateYear.value === Infinity) return false
  // After the simulation wires links, source/target are the node objects.
  if (typeof d.source === 'object' && nodeTimeHidden(d.source)) return true
  if (typeof d.target === 'object' && nodeTimeHidden(d.target)) return true
  if (d._tAppear == null) return false
  return d._tAppear > tt.gateYear.value || d._tAppear < tt.gateStartYear.value
}

// ── Constellation skin (nodeShape 'star') ────────────────────────────────────
// A star's magnitude grows with the person's descendant count (log scale,
// computed once per data change from the kinship index — only while the star
// shape is on); the departed twinkle. nodeVisual() hands both to the shader.
const starMagnitudes = computed(() => {
  if (store.graphSettings.nodeShape !== 'star') return null
  const idx = kinship.index.value
  const counts = descendantCounts(idx.ids, idx.children)
  const out = new Map()
  for (const [id, c] of counts) out.set(id, starMagnitude(c))
  return out
})
function starOf(n, gs) {
  const mags = starMagnitudes.value
  if (!mags) return null
  const departed =
    n.death?.year != null && (!store.currentDate || n.death.year <= store.currentDate.year)
  return { k: mags.get(n.id) ?? 0, twinkle: departed && gs.starTwinkle !== false }
}

// ── Per-node / per-link visual descriptors (single source of truth for styling) ──────
// These reproduce the old SVG renderNodes/renderLinks styling, including the Highlights
// panel filters, but as plain values consumed by the WebGL layers each redraw.
function nodeVisual(n) {
  const gs = store.graphSettings
  const selected = store.selectedPersonId === n.id || store.selectedPersonIds.includes(n.id)
  // Per-node overrides from the action pane (scene-scoped): custom fill + size.
  const ov = activeStyles[n.id]
  // 水墨: on rice paper the fill becomes a pale tinted wash (inkStyle).
  const look = inkLook(gs, store.theme)
  const rawFill = ov?.color || nodeColor(n.gender, gs, n.gender_t)
  const baseFill = look.nodes ? inkNodeFill(rawFill, look.mode) : rawFill
  // A gentle lift, not a wash-out — the accent halo now carries the emphasis.
  const fill =
    selected && !look.nodes ? d3.color(baseFill)?.brighter(0.18)?.toString() || baseFill : baseFill

  let opacityMul = 1,
    radiusMul = 1
  const g = activeGender.value
  if (g === 'male') {
    if (n.gender === 'male') radiusMul = 1.15
    else opacityMul *= 0.25
  } else if (g === 'female') {
    if (n.gender === 'female') radiusMul = 1.15
    else opacityMul *= 0.25
  }
  if (couplesHiSet) {
    if (couplesHiSet.has(n.id)) radiusMul = Math.max(radiusMul, 1.15)
    else opacityMul *= 0.2
  }
  const dc = activeDeceased.value
  if (dc === 'deceased') {
    if (isDeceased(n)) radiusMul = Math.max(radiusMul, 1.15)
    else opacityMul *= 0.2
  } else if (dc === 'living') {
    if (isLiving(n)) radiusMul = Math.max(radiusMul, 1.15)
    else opacityMul *= 0.2
  }
  const q = searchQuery.value.toLowerCase().trim()
  if (q && !(n.name || '').toLowerCase().includes(q)) opacityMul *= 0.2

  // Connection trace: the chain stays lit (endpoints swell), the rest recede.
  let pathGlow = false
  if (pathActive.value) {
    if (pathIdSet.value.has(n.id)) {
      const ids = pathInfo.value.ids
      if (n.id === ids[0] || n.id === ids[ids.length - 1]) {
        radiusMul = Math.max(radiusMul, 1.2)
        pathGlow = true
      }
    } else {
      opacityMul *= 0.1
    }
  } else if (egoMap.value) {
    // Orbit rings: fade with hop distance beyond the chosen ring count.
    const dist = egoMap.value.get(n.id)
    if (dist === 0) {
      radiusMul = Math.max(radiusMul, 1.18)
      pathGlow = true
    } else if (dist == null || dist > egoDepth.value) {
      opacityMul *= 0.07
    } else {
      opacityMul *= Math.max(0.45, 1 - dist * 0.16)
    }
  }
  // Kinship lens: kin ring in their class colour and ripple in; outsiders
  // recede. The Kin walker's matches glow instead while its tab is up.
  let kinRing = null
  let revealRank = null // kin reveal: the renderer fades this rank in (setRankReveal)
  if (!pathActive.value && !egoMap.value && kinLensMap.value) {
    const k = kinLensMap.value.get(n.id)
    if (k?.kind === 'self') {
      radiusMul = Math.max(radiusMul, 1.3)
      pathGlow = true
      kinRing = kinColors.value.self
    } else if (k && kinIncluded(k)) {
      const cls = kinClass(k)
      kinRing = kinColors.value[cls]
      opacityMul *= cls === 'distant' ? 0.35 : 1
      if (kinRevealT0) revealRank = Math.min(kinRank(k), 10)
      if (cls === 'blood' && k.up + k.down <= 2) radiusMul = Math.max(radiusMul, 1.08)
    } else {
      opacityMul *= 0.07
    }
  } else if (!pathActive.value && kinWalkSet.value) {
    if (kinWalkSet.value.has(n.id)) {
      pathGlow = true
      radiusMul = Math.max(radiusMul, n.id === kinAnchor.value ? 1.25 : 1.15)
      kinRing = n.id === kinAnchor.value ? kinColors.value.self : kinColors.value.blood
    } else opacityMul *= 0.1
  }

  // Spotlight: the lead swells under a golden rim; the unconnected wait in
  // the wings, dimmer.
  if (spotlightActive.value && !pathActive.value && !kinLensMap.value) {
    if (n.id === spotlightMain.value) {
      radiusMul = Math.max(radiusMul, 1.5)
      pathGlow = true
      kinRing = '#f5c542'
    } else if (spotlightRingOf[n.id] === -1) opacityMul *= 0.42
  }
  // Fan: the hub swells; the gallery waits in the wings, dimmer.
  const fanSt = !pathActive.value && !kinLensMap.value ? fanNodeStyle(n) : null
  if (fanSt) {
    radiusMul =
      fanSt.radiusMul >= 1 ? Math.max(radiusMul, fanSt.radiusMul) : radiusMul * fanSt.radiusMul
    opacityMul *= fanSt.opacityMul
  }

  // Dynamics lens: each person rings in their temperature (the weighted mean
  // feeling of their bonds); a trace / orbit / kin lens keeps its own rings.
  if (dynamicsNodes.value && !kinRing && !pathActive.value && !egoMap.value) {
    kinRing = dynamicsNodes.value.get(n.id) || null
  }
  // Certainty lens: people with shaky facts ring in the step colour and
  // recede a little; the reveal ripples out from the selection.
  const cert = !pathActive.value && !kinLensMap.value ? certainty.nodePatch(n) : null
  if (cert) {
    if (cert.ring && !kinRing) kinRing = cert.ring
    opacityMul *= cert.opacityMul
    if (revealRank == null && cert.revealRank != null) revealRank = cert.revealRank
  }

  // Armed trace anchor: a beacon while waiting for the second ctrl-click.
  if (pathAnchor.value === n.id && !pathInfo.value) {
    pathGlow = true
    radiusMul = Math.max(radiusMul, 1.2)
  }

  const tY = tt.gateYear.value
  const tStart = tt.gateStartYear.value
  let timeGlow = false
  if (tY !== Infinity) {
    if (n._tBirth == null) {
      opacityMul *= 0.45 // undated people can't "appear" — keep them as faint context
    } else if (n._tBirth > tY || n._tBirth < tStart) {
      opacityMul = 0
      radiusMul *= 0.2 // scale-in pop when the tween brings them back into the window
    } else if (tY - n._tBirth < FRESH_YEARS) {
      timeGlow = true // birth flash while time flows past them
    }
  }

  // Action-wheel arming: the delete-confirm pulse / the link-mode anchor beacon.
  let wheelRing = null
  if (deleteArm.value && !deleteArm.value.isRel && deleteArm.value.id === n.id) {
    wheelRing = '#ef5350'
    pathGlow = true
    radiusMul = Math.max(radiusMul, 1.18)
  } else if (linkAnchorId.value === n.id && editMode.value?.kind === 'link') {
    wheelRing = editMode.value.color
    pathGlow = true
    radiusMul = Math.max(radiusMul, 1.12)
  }

  // Highlight-slot ring: a colored border (selection still wins).
  const hl = n.highlight ? n.highlight.color || '#f5a623' : null
  // Aura (a tag's / trait's special effect): the ornament rides in the shader;
  // a tint is the weakest ring, so every lens and highlight still reads over it.
  const au = store.auraOf.get(n.id)
  const auraNode = auraNodeVisual(au)
  const tint = !selected && !wheelRing && !kinRing && !hl ? au?.tint || null : null
  const star = starOf(n, gs)
  return {
    radius: gs.nodeRadius * radiusMul * (ov?.size ?? 1) * (star ? starSizeMul(star.k) : 1),
    fill,
    // A crisp white rim for selection; the accent halo/ring rides just outside it
    // (drawn in the shader) so the blue reads as focus without a doubled rim.
    border: selected ? '#ffffff' : wheelRing || kinRing || hl || tint || '#ffffff',
    borderPx: selected ? 2.4 : wheelRing || kinRing ? 2.8 : hl ? 2.6 : tint ? 2.4 : 1.5,
    borderA: selected ? 1 : wheelRing || kinRing ? 1 : hl ? 0.92 : tint ? 0.9 : 0.18,
    // The highlight ring breathes (NodeMaterial, on the decor clock) while it
    // is the ring on show — selection and lens rings stay still.
    breathe: !!hl && !selected && !wheelRing && !kinRing && gs.highlightBreath !== false,
    opacity: gs.nodeOpacity * opacityMul,
    selected,
    glow: selected || timeGlow || pathGlow || (hoverId === n.id && gs.glowOnHover) ? 1 : 0,
    imageUrl: n.primary_image ? getImageUrl(n.primary_image) : null,
    aura: auraNode,
    underline: auraUnderline(au),
    revealRank,
    star
  }
}

function linkVisual(d) {
  const gs = store.graphSettings,
    emph = emphVisual(),
    persons = store.persons
  const def = store.relTypeByKey.get(d.type)
  let colorHex = getLinkStroke(d, emph, gs, persons, def)
  let width = getLinkWidth(d, emph, gs, persons)
  // Parent sides (Palette → Colour parent lines by side; parentSides.ts): a
  // parent → child bond takes its parent's father / mother colour, fading
  // toward the normal line colour at the child (colorEndHex). The Lineage lens
  // already paints its own side; while it is on, the other side stays plain.
  let sideTint =
    emph === 'paternal' ? isPaternal(d, persons) : emph === 'maternal' && isMaternal(d, persons)
  let colorEndHex = null
  // Side colours are lifted / deepened to read as lines on the ground.
  const sideGround = store.isLightTheme ? 'light' : 'dark'
  let sideLift = false
  if (sideTint) colorHex = sideForGround(colorHex, sideGround)
  else if (gs.parentSides && emph !== 'paternal' && emph !== 'maternal') {
    const ps = parentSideStroke(d, store.relTypeRoles.get(d.type), parentOf(d), gs, colorHex, {
      ground: sideGround
    })
    if (ps) {
      colorHex = ps.color
      if (ps.colorEnd !== ps.color) colorEndHex = ps.colorEnd
      sideTint = sideLift = true
    }
  }
  // 水墨 brush strokes: ink-toned colours (couples become the cinnabar red
  // thread 红线), bolder strokes so the bristle texture reads.
  const look = inkLook(gs, store.theme)
  const inkRole = look.links ? store.relTypeRoles.get(d.type) || 'none' : null
  const inkEnded = ENDED_STATUSES.has(d.status)
  if (look.links) {
    // Side colours become mineral pigments on paper (inkSideColor).
    colorHex = sideTint
      ? inkSideColor(colorHex, look.mode)
      : inkLinkColor(colorHex, inkRole, look.mode, inkEnded)
    if (colorEndHex) colorEndHex = inkSideColor(colorEndHex, look.mode)
    width *= inkRole === 'horizontal' ? 1.9 : inkRole === 'vertical' ? 3 : 2.3
  }
  let opacity = getLinkEmphOpacity(d, emph, gs, persons)
  if (sideLift) opacity = Math.min(1, opacity * 1.25) // a side colour must carry

  // Marriage highlight overrides opacity/width for spouse vs non-spouse (mirrors SVG).
  const c = activeCouples.value
  if (c !== 'normal') {
    const base =
      d.type === 'spouse'
        ? gs.spouseWidth
        : d.type === 'adopted'
          ? gs.adoptedWidth
          : gs.parentChildWidth
    if (c === 'single') {
      opacity = d.type === 'spouse' ? gs.linkOpacity * 0.15 : gs.linkOpacity * 0.3
      width = base
    } else if (d.type !== 'spouse') {
      opacity = gs.linkOpacity * 0.2
      width = base
    } else if (c === 'married' && d.status !== 'divorced') {
      opacity = Math.min(1, gs.linkOpacity * 1.5)
      width = base * 2
    } else if (c === 'divorced' && d.status === 'divorced') {
      opacity = Math.min(1, gs.linkOpacity * 1.5)
      width = base * 2
    } else {
      opacity = gs.linkOpacity * 0.2
      width = base
    }
  }
  opacity *= fanLinkDim(d) // Fan: bonds into the gallery recede with it

  const tY = tt.gateYear.value
  let timeHidden = false
  let timeDissolved = false
  let arrowHide = false // a lens faded this bond out: drop its arrowhead too
  let lensDash = false // a lens drew its own dash flow on this bond (no line effect)
  if (tY !== Infinity) {
    if (linkTimeHidden(d)) {
      opacity = 0
      timeHidden = true // arrowheads don't fade with opacity — shrink them away too
    } else if (d._tEnd != null && tY > d._tEnd) {
      // The bond ended before the scrubbed year: a faint dashed ghost of it.
      opacity *= 0.16
      timeDissolved = true
    } else if (d._tAppear != null && tY - d._tAppear < FRESH_YEARS) {
      // Just formed/born: a brief width + opacity surge as time flows past
      width *= 1.6
      opacity = Math.min(1, opacity * 1.6)
    }
  }

  // ── Line look (Style → Lines → Line style; lineLooks.ts) ────────────────────
  // The main line: 'auto' keeps the type's natural dashes (couples, adoption,
  // affinity overlays); an ended bond keeps its short dash on plain/dashed lines.
  const lineLook = lookFor(gs.lineLooks, d.type)
  let body = lineLook.body
  let dashLen = 0,
    dashGap = 0
  if (body === 'auto' || body === 'solid' || body === 'dashed') {
    const dashStr = body === 'auto' || inkEnded ? getDashArray(d, def) : null
    if (dashStr) {
      const p = dashStr.split(',').map(Number)
      dashLen = p[0]
      dashGap = p[1]
    } else if (body === 'dashed') {
      ;[dashLen, dashGap] = dashFor(width / 2)
    }
  }
  if (timeDissolved) {
    dashLen = 3
    dashGap = 4
  }
  if (look.links) {
    // The red thread runs unbroken; other dashed bonds become runs of brush
    // dabs (点), which need longer marks to read as strokes.
    if (inkRole === 'horizontal' && !inkEnded && !timeDissolved) dashLen = dashGap = 0
    dashLen *= 2.4
    dashGap *= 2.2
  }

  // Solo lens (Relationships pane): the chosen type stays lit, the rest fade.
  if (soloType.value && d.type !== soloType.value) {
    opacity *= 0.07
  }

  // Orbit rings: links out past the lit rings recede with their people.
  if (!pathActive.value && egoMap.value) {
    const da = egoMap.value.get(d.person_a_id)
    const db = egoMap.value.get(d.person_b_id)
    const dmax = da == null || db == null ? Infinity : Math.max(da, db)
    if (dmax > egoDepth.value) opacity *= 0.05
  }

  // ── Ambient life ──────────────────────────────────────────────────────────
  // flow drifts the dash pattern along the curve (LinkMaterial's uTime);
  // fadeTo ramps opacity toward the target — the "longing gradient".
  let flow = 0
  let fadeTo = 1
  if (d.type === 'likes') {
    const mutual = mutualLikes.value.has([d.person_a_id, d.person_b_id].sort().join('~'))
    if (mutual) {
      flow = 16 // requited: both arcs shimmer toward each other
      opacity = Math.min(1, opacity * 1.25)
    } else {
      fadeTo = 0.15 // dissolves as it reaches the crush
      flow = 26 // dashes drift toward them — animated longing
    }
  } else if (def && def.weight < 0) {
    flow = -22 // rivalry: tension marching back toward the aggressor
  }
  // The solo lens brings its isolated type to life.
  if (soloType.value === d.type && dashLen > 0 && !flow) flow = 24

  // Dynamics lens: the bond's feeling owns its colour and its intensity its
  // width (opacity scales with it too, on top of any time / focus fading).
  // Cold bonds break into a tense, backward-marching dash; warm ones run solid.
  // Line effects stand down (lensDash) so the ramp reads true.
  const dyn = dynamicsLinks.value?.get(d.id)
  if (dyn) {
    colorHex = dyn.color
    colorEndHex = null // the lens owns the colour
    width = dyn.width * (look.links ? 1.8 : 1)
    opacity = Math.min(1, opacity * (0.8 + 0.8 * dyn.i))
    if (!timeDissolved) {
      if (dyn.s < -0.25) {
        dashLen = look.links ? 9 : 5
        dashGap = look.links ? 6 : 3.5
        flow = -18
      } else {
        dashLen = dashGap = 0
        flow = 0
      }
    }
    fadeTo = 1
    lensDash = true
  }

  let revealRank = null
  // Uncertain bonds run DOTTED (never the ended dash) and fainter; with the
  // Certainty lens on they take the step colour while solid facts stay crisp.
  const cert = timeHidden ? null : certainty.linkPatch(d)
  const dotted = !!cert && !cert.certain
  if (cert) {
    if (cert.certain) opacity = Math.min(1, opacity * 1.2)
    else {
      body = 'dotted'
      dashLen = cert.dashLen
      dashGap = cert.dashGap
      opacity *= cert.opacity
      if (cert.color) {
        colorHex = cert.color
        colorEndHex = null
      }
      flow = 0
      fadeTo = 1
      lensDash = true // beads, not a line effect
    }
    if (cert.revealRank != null) revealRank = cert.revealRank
  }
  // Kinship lens: bonds between two people in view stay (fading in with the
  // ripple); the rest recede. On Ancestors / Descendants the direct line
  // streams like ink down the generations.
  if (!pathActive.value && !egoMap.value && kinLensMap.value) {
    const ka = kinLensMap.value.get(d.person_a_id)
    const kb = kinLensMap.value.get(d.person_b_id)
    if (!kinIncluded(ka) || !kinIncluded(kb)) {
      opacity *= 0.06
      arrowHide = true // arrowheads don't fade with opacity — shrink them away
    } else {
      // Fades in with its later end (the renderer runs the reveal per frame).
      if (kinRevealT0) revealRank = Math.min(Math.max(kinRank(ka), kinRank(kb)), 10)
      const f = kinFilter.value
      if (
        (f === 'ancestors' || f === 'descendants') &&
        store.relTypeRoles.get(d.type) === 'vertical'
      ) {
        dashLen = 8
        dashGap = 5
        flow = 26
        width = Math.max(width * 1.3, 2.6)
        fadeTo = 1
        lensDash = true
      }
    }
  } else if (!pathActive.value && kinWalkSet.value) {
    if (!(kinWalkSet.value.has(d.person_a_id) && kinWalkSet.value.has(d.person_b_id))) {
      opacity *= 0.08
      arrowHide = true
    }
  }

  // ── Selection emphasis ──────────────────────────────────────────────────────
  // Selected bonds — and bonds touching a selected person — get a soft halo
  // underlay (`halo`, drawn by the renderer beneath the links: white on dark,
  // slate on light) plus a gentle lift. Selection adds light, it never dims the
  // rest: every other line keeps its normal style. Skipped when a trace / orbit /
  // solo / couples lens is active (those own the link styling).
  let halo = 0
  const selRels = selectedRelIdSet.value
  const selNodes = selectionSet.value
  if (
    (selRels || selNodes) &&
    !pathActive.value &&
    !egoMap.value &&
    !kinLensMap.value &&
    !soloType.value &&
    activeCouples.value === 'normal'
  ) {
    if (selRels?.has(d.id) && !timeHidden) {
      // The picked line itself: a bright core inside its glow.
      halo = 1
      opacity = Math.min(1, Math.max(opacity, gs.linkOpacity * 1.4))
      width = Math.max(width * 1.35, 3)
      fadeTo = 1
    } else if (
      selNodes &&
      (selNodes.has(d.person_a_id) || selNodes.has(d.person_b_id)) &&
      !timeHidden &&
      !timeDissolved
    ) {
      halo = 0.55
      opacity = Math.min(1, gs.linkOpacity * 1.5)
      width = Math.max(width * 1.2, 2.4)
      if (!flow && dashLen > 0) flow = 18 // dashed bonds drift gently while lit
      fadeTo = 1
    }
  }

  // Bond hover: a soft halo + lift on the line under the cursor — the click
  // target is unambiguous before you commit to it.
  if (hoverLinkId === d.id && !timeHidden) {
    halo = Math.max(halo, 0.5)
    width = Math.max(width * 1.25, 2.6)
    opacity = Math.min(1, Math.max(opacity, gs.linkOpacity * 1.3))
  }

  // A dotted (uncertain) bond is ALL beads: no soft halo ribbon under it — the
  // highlight becomes bigger, brighter beads instead.
  if (dotted && halo > 0) {
    width *= 1 + 0.3 * halo
    opacity = Math.min(1, opacity * (1 + 0.5 * halo))
    halo = 0
  }

  // Connection trace: the chain becomes flowing marching-ants; everything
  // off-path recedes. Applied last — the trace always wins.
  if (pathActive.value) {
    if (pathRelIdSet.value.has(d.id)) {
      opacity = Math.min(1, gs.linkOpacity * 1.9)
      width = Math.max(width * 1.6, 3.2)
      dashLen = 7
      dashGap = 5
      flow = 34
      fadeTo = 1
    } else {
      opacity *= 0.05
      flow = 0
      arrowHide = true
    }
  }

  // Delete mode's armed bond: a red marching warning until the confirming click.
  if (deleteArm.value?.isRel && deleteArm.value.id === d.id) {
    colorHex = '#ef5350'
    colorEndHex = null
    opacity = 1
    width = Math.max(width, 3.2)
    dashLen = 5
    dashGap = 4
    flow = 30
    fadeTo = 1
    halo = 1
  }

  // ── Line effects (Style panel → Line Effects) ───────────────────────────────
  // In-scope bonds render as an animated shader effect (bloodstream, river,
  // neon…). Lenses that draw the line themselves (the trace chain, the kin
  // bloodline flow, the delete arm) and time-travel ghosts keep their plain
  // dashed look; the 水墨 brush look owns the links when it's on. A bond
  // between two bearers of the same aura line wears that line whatever the
  // global choice and scope say (a flaming bloodline runs between flame-bearers).
  let fx = 0
  let fxPad = 1
  const auraLine = auraLineBetween(store.auraOf.get(d.person_a_id), store.auraOf.get(d.person_b_id))
  // A relationship given its own line style keeps it: the global effect only
  // dresses natural ('auto') lines. Aura lines still win.
  const fxId =
    auraLine ||
    (body === 'auto' && lineFxApplies(gs.lineFxScope, store.relTypeRoles.get(d.type) || 'none')
      ? gs.lineFx
      : null)
  const fxSpec = lineFxSpec(fxId)
  if (
    fxSpec.n &&
    !look.links &&
    !timeHidden &&
    !timeDissolved &&
    !lensDash &&
    !(pathActive.value && pathRelIdSet.value.has(d.id)) &&
    !(deleteArm.value?.isRel && deleteArm.value.id === d.id)
  ) {
    fx = fxSpec.n
    fxPad = fxSpec.pad
    // Effects need body to read (cells, strands, ripples): at least the
    // effect's own width, and still a touch wider than the plain line.
    width = Math.max(width * 1.35, fxSpec.body)
  }

  const marker = getLinkMarker(d, emph, persons, def)
  const isPatMat = marker && (marker.includes('pat') || marker.includes('mat'))
  // 'auto' ends: an arrow at the end of a directed bond. A brush stroke already
  // says which way it runs (pressed at the parent, trailing off into the child)
  // and an effect already flows parent → child, so lineage gets no natural arrow
  // there. Ends the user picked always show. Both ends wear the line's colour.
  const inkNoArrow = look.links && inkRole === 'vertical' && !isPatMat
  const directed = !!marker && !inkNoArrow && !(fx && !isPatMat)
  if (body === 'auto' || body === 'dashed') body = 'solid'
  return {
    colorHex,
    colorEndHex,
    width,
    opacity,
    revealRank,
    dashLen,
    dashGap,
    flow,
    fadeTo,
    halo,
    body,
    bodyReverse: lineLook.reverse, // the main line's style runs end → start
    startCap: resolveCap(lineLook.start, false, directed),
    endCap: resolveCap(lineLook.end, true, directed),
    // Size of the line's ends (0 = hidden: lenses fade a bond's ends away with it).
    capSize: timeHidden || arrowHide ? 0 : isPatMat ? 14 : look.links ? 8 : 9,
    fx,
    fxPad
  }
}

// ── Init graph ──────────────────────────────────────────────────────────────
function initGraph() {
  const container = containerEl.value
  if (!container) return
  ctx.containerRef = container
  const { width, height } = areaSize(container)

  const hooks = {
    getSettings: () => store.graphSettings,
    getTheme: () => store.theme,
    getNodes: () => ctx.nodesData,
    getLinks: () => ctx.linksData,
    getPersons: () => store.persons,
    getEmphasis: () => emphVisual(),
    nodeVisual,
    linkVisual,
    overlayOpts: () => ({
      gs: store.graphSettings,
      nodes: ctx.nodesData,
      showLabels: store.graphSettings.showLabels,
      showAge: store.graphSettings.showAge,
      selectedId: store.selectedPersonId,
      // The renderer's tweened values (cheap per frame; names fade with their
      // node) — nodeVisual() only before a node's first style sync.
      labelOpacityOf: (n) =>
        fanQuietLabel(n, hoverId, fanQuery.value)
          ? 0
          : Math.min(1, ctx.renderer?.drawnOpacity(n) ?? nodeVisual(n).opacity),
      radiusOf: (n) => ctx.renderer?.drawnRadius(n) ?? nodeVisual(n).radius,
      ageOf,
      // Aura name underlines (the renderer adds the decor clock as auraTime).
      underlineOf: (n) => auraUnderline(store.auraOf.get(n.id)),
      labelOf: asOfLabelOf(),
      curveHandles: curveHandlesOpts(),
      linkShape: shapeEditor.overlayOpts(),
      ...peekOpts(),
      kinLens: kinOverlay(),
      spotlight: spotlightOverlay(),
      fan: fanOverlay(),
      chronicle: birthChronicle(),
      familyLoops: familyLoopsOverlay(),
      tagClusters: spaceActive.value
        ? null
        : clusters.overlay(
            (n) => ctx.renderer?.drawnRadius(n) ?? nodeVisual(n).radius,
            stripRect()
          ),
      anomalies: anomaliesOverlay(),
      lanes: spaceActive.value ? null : lanes.overlay()
    })
  }
  ctx.renderer = new WebGLGraphRenderer({
    glCanvas: glCanvasEl.value,
    overlayCanvas: overlayEl.value,
    backdropEl: inkBackdropEl.value,
    medBackdropEl: medBackdropEl.value,
    surfaceEl: surfaceEl.value,
    bgImageEl: bgImageEl.value,
    hooks
  })
  bgCtl.attach(ctx.renderer.bgImage)
  ctx.renderer.setHidden(!graphShown.value) // mounted under another view: stay idle
  ctx.renderer.resize(width, height)
  ctx.renderer.setTheme(store.isLightTheme, store.theme)

  // d3.zoom on the (topmost) overlay canvas drives the shared camera transform.
  ctx.zoomBehavior = d3
    .zoom()
    .scaleExtent([0.1, 4])
    .filter(zoomFilter)
    .on('zoom', (e) => {
      if (e.sourceEvent) cameraTouched = true // a real gesture: stop auto-fitting
      // d3 owns pan/uniform-zoom (x,y,k); the per-axis stretch (sx,sy) is layered
      // on outside d3 by onStretchWheel — carry it across so it isn't wiped here.
      ctx.transform = {
        x: e.transform.x,
        y: e.transform.y,
        k: e.transform.k,
        sx: ctx.transform.sx ?? 1,
        sy: ctx.transform.sy ?? 1,
        // perspective tilt (see setViewTilt) rides along with the camera
        tl: ctx.transform.tl ?? 0,
        yw: ctx.transform.yw ?? 0,
        vw: ctx.transform.vw,
        vh: ctx.transform.vh
      }
      ctx.renderer.setCamera(ctx.transform)
      // Birth mode: the year guides re-derive their interval from the zoom, so
      // zooming in reveals finer subdivisions (no-op while it's unchanged).
      if (currentMode.value === 'age') updateAdaptiveYearGuides(ctx)
      minimapRef.value?.redraw()
    })
  ctx.zoomSelection = d3.select(overlayEl.value)
  ctx.zoomSelection.call(ctx.zoomBehavior)
  // Double-click opens the profile card (see onDblClick) — not a d3 zoom step.
  ctx.zoomSelection.on('dblclick.zoom', null)
  overlayEl.value.addEventListener('wheel', onStretchWheel, { passive: false })
  overlayEl.value.addEventListener('wheel', onTiltWheel, { passive: false })
  installPointerHandlers()

  ctx.simulation = d3
    .forceSimulation()
    .force(
      'link',
      d3
        .forceLink()
        .id((d) => d.id)
        .distance(160)
        .strength(0.4)
    )
    .force('repelLinks', repelLinksForce())
    .force('charge', d3.forceManyBody().strength(-380))
    .force('center', d3.forceCenter(width / 2, height / 2))
    .force('collide', d3.forceCollide(52))
    .force('tagCluster', clusters.force)
    .force('physics', clusters.physics)
    .on('tick', ticked)
  parkWhileHidden(ctx.simulation)
  applyLinkForceParams()
  // Record the force knobs as they are now, so the first cosmetic settings
  // change after mount doesn't read as a force change and re-heat the layout.
  {
    const g = store.graphSettings
    ctx.simulation.force('charge').strength(g.chargeStrength ?? -380)
    ctx.simulation.force('collide').radius((g.nodeRadius || 22) + (g.collidePad ?? 30))
    clusters.applyPhysics()
    lastForceKey = physicsKey(g)
    lastShapeKey = physicsKey(g, true)
    lastLinkDist = `${g.linkDistance}|${g.linkStrength}`
  }

  let lastAreaW = width,
    lastAreaH = height
  let centerAimed = width > 0 && height > 0
  ctx.resizeObserver = new ResizeObserver(() => {
    if (!container) return
    const r = areaSize(container)
    // Hidden under another view the area collapses to 0×0: ignore that, or the
    // centring force would chase the origin and reheat the layout on every
    // view switch (the organic arrangement visibly drifted).
    if (!r.width || !r.height) return
    if (r.width === lastAreaW && r.height === lastAreaH) return
    lastAreaW = r.width
    lastAreaH = r.height
    ctx.renderer.resize(r.width, r.height)
    if (ctx.transform.tl || ctx.transform.yw) setViewTilt(ctx.transform.tl, ctx.transform.yw)
    // The centring force is aimed once, at the first real size (a graph
    // mounted under another view starts at 0×0). Re-aiming + re-heating on
    // every resize restarted the whole simulation whenever a pane opened
    // beside the graph — 2 000 people re-settling for seconds, the layout
    // jumping by half the pane's width; the camera already handles framing.
    if (!centerAimed) {
      centerAimed = true
      ctx.simulation.force('center', d3.forceCenter(r.width / 2, r.height / 2))
    }
  })
  ctx.resizeObserver.observe(container)
}

// ── Structural-weight force wiring ──────────────────────────────────────────
// Every link's spring reads its type's structural weight from the registry:
// +1 = family skeleton (full spring), 0 = decorative overlay (no force),
// negative = rivals (no spring; the repelLinks force pushes them apart).
function linkWeightOf(d) {
  return store.relTypeByKey.get(d.type)?.weight ?? 0
}

/** (Re)apply the per-link distance/strength functions. d3 caches per-link
 *  values at initialize time, so this must be recalled whenever
 *  gs.linkDistance or a type's weight changes. */
function applyLinkForceParams() {
  if (!ctx.simulation) return
  ctx.simulation.force('repelLinks')?.refresh?.()
  const link = ctx.simulation.force('link')
  if (!link) return
  // Social gravity (Relationships pane): boosts affinity-band springs so
  // friend/crush clusters visibly pull together, capped below family bonds.
  const effWeight = (d) => {
    const w = linkWeightOf(d)
    if (w <= 0 || w >= 0.5) return w
    return Math.min(0.85, w * socialPull.value)
  }
  link
    .distance((d) => {
      // Weaker bonds sit a little longer, up to 1.6× for pure-affinity edges.
      const w = Math.max(0, Math.min(1, effWeight(d)))
      return store.graphSettings.linkDistance * (1 + (1 - w) * 0.6)
    })
    // Style → Physics → Link strength scales every spring (stretchier ↔ stiffer)
    // (clusters.linkFactor slackens bonds between tag clusters while clustering)
    .strength(
      (d) =>
        0.4 *
        (store.graphSettings.linkStrength ?? 1) *
        Math.max(0, effWeight(d)) *
        clusters.linkFactor(d)
    )
}

/** Soft pairwise repulsion for negative-weight edges: pushes the two endpoints
 *  apart inside an influence radius, scaled by |weight| and alpha (a spring
 *  with a negative strength is unstable in d3, so rivals get this instead). */
function repelLinksForce() {
  let links = []
  // The negative-weight links + their weights, resolved once (not per link per
  // tick through the store): rebuilt when the links or the type weights change.
  let neg = null
  const R = 420 // influence radius (world px)
  const force = (alpha) => {
    if (!neg) {
      neg = []
      for (const l of links) {
        const w = linkWeightOf(l)
        if (w < 0) neg.push([l, w])
      }
    }
    for (const [l, w] of neg) {
      const s = l.source
      const t = l.target
      if (typeof s !== 'object' || typeof t !== 'object') continue
      let dx = t.x - s.x
      let dy = t.y - s.y
      let dist = Math.hypot(dx, dy)
      if (dist < 1) {
        dx = 1
        dy = 0
        dist = 1
      }
      if (dist >= R) continue
      const k = -w * alpha * 30 * (1 - dist / R)
      const fx = (dx / dist) * k
      const fy = (dy / dist) * k
      t.vx += fx
      t.vy += fy
      s.vx -= fx
      s.vy -= fy
    }
  }
  force.links = (l) => {
    links = l
    neg = null
    return force
  }
  force.refresh = () => {
    neg = null
  }
  return force
}

// ── Data sync ───────────────────────────────────────────────────────────────
function updateGraph() {
  if (!ctx.simulation || !ctx.renderer) return
  const existingById = {}
  ctx.nodesData.forEach((n) => {
    existingById[n.id] = n
  })

  // Each newcomer starts beside its first relative. That used to be a
  // relationships.find() per new person through the reactive proxies — O(n·e),
  // ~1 s of a 2 400-person project switch. One raw pass builds the same
  // "first bond in list order" lookup, only when someone is new.
  let firstRelOf = null
  const firstRel = (id) => {
    if (!firstRelOf) {
      firstRelOf = new Map()
      for (const r of toRaw(store.relationships)) {
        if (!firstRelOf.has(r.person_a_id)) firstRelOf.set(r.person_a_id, r)
        if (!firstRelOf.has(r.person_b_id)) firstRelOf.set(r.person_b_id, r)
      }
    }
    return firstRelOf.get(id)
  }
  let cx0 = null
  let cy0 = null
  let loose = 0
  const newNodes = store.persons.map((p) => {
    if (existingById[p.id]) return Object.assign(existingById[p.id], p)
    const rel = firstRel(p.id)
    if (cx0 == null) {
      cx0 = (ctx.containerRef?.offsetWidth || 800) / 2
      cy0 = (ctx.containerRef?.offsetHeight || 600) / 2
    }
    // Unanchored newcomers (everyone, on a first load) spread on a sunflower
    // spiral around the centre, spaced about a node apart. Stacking them all
    // on ONE point made the many-body force fling a big tree apart: 2 000
    // people landed ±200 000 units out, links ~15 000 long, and the view
    // opened on empty canvas.
    const i = loose++
    const rr = 34 * Math.sqrt(i + 0.5),
      ang = i * 2.399963229728653 // golden angle
    let sx = cx0 + rr * Math.cos(ang),
      sy = cy0 + rr * Math.sin(ang)
    if (rel) {
      const cid = rel.person_a_id === p.id ? rel.person_b_id : rel.person_a_id
      const cn = existingById[cid]
      if (cn) {
        sx = cn.x + (Math.random() - 0.5) * 40
        sy = cn.y + (Math.random() - 0.5) * 40
      }
    }
    return { ...p, x: sx, y: sy, vx: 0, vy: 0 }
  })

  const hadNew = newNodes.length > ctx.nodesData.length
  const hadNodes = ctx.nodesData.length > 0
  // Incremental additions only (not the first load — entering a scene lays out).
  const freshIds = ctx.nodesData.length
    ? newNodes.filter((n) => !existingById[n.id]).map((n) => n.id)
    : []
  // …and loose newcomers whose first relationship just arrived re-anchor.
  const prevLinkIds = new Set((ctx.linksData || []).map((l) => l.id))
  for (const r of store.relationships) {
    if (prevLinkIds.has(r.id)) continue
    for (const id of [r.person_a_id, r.person_b_id])
      if (looseNewcomers.has(id) && !freshIds.includes(id)) freshIds.push(id)
  }
  ctx.nodesData = newNodes
  // Stamp the Time-travel ordinals: a person appears at their birth; a spouse
  // link at its formed date (else when both partners exist); a parent/child or
  // adopted link when the child (person_b) is born.
  let birthMoved = false
  newNodes.forEach((n) => {
    const t = toOrdinal(n.birth)
    if (existingById[n.id] && n._tBirth !== t) birthMoved = true
    n._tBirth = t
  })
  const birthOrdById = new Map(newNodes.map((n) => [n.id, n._tBirth]))
  ctx.linksData = store.relationships.map((r) => {
    let appear = toOrdinal(r.formed)
    const ba = birthOrdById.get(r.person_a_id) ?? null
    const bb = birthOrdById.get(r.person_b_id) ?? null
    if (r.type === 'spouse') {
      if (appear == null) appear = ba != null && bb != null ? Math.max(ba, bb) : null
    } else {
      appear = bb ?? appear
    }
    return {
      ...r,
      source: r.person_a_id,
      target: r.person_b_id,
      _tAppear: appear,
      // When the bond ended (divorce, falling-out): time travel past this year
      // fades the edge to a dashed ghost instead of hiding it.
      _tEnd: toOrdinal(r.ended)
    }
  })
  // Drop stale interaction refs to nodes that no longer exist.
  if (hoverId && !newNodes.some((n) => n.id === hoverId)) hoverId = null
  if (hoverLinkId && !ctx.linksData.some((l) => l.id === hoverLinkId)) hoverLinkId = null
  if (drag && !newNodes.includes(drag.node)) {
    drag = null
    lanes.cancelDrag()
  }
  ctx.simulation.nodes(ctx.nodesData)
  ctx.simulation.force('link').links(ctx.linksData)
  ctx.simulation.force('repelLinks')?.links(ctx.linksData)
  // The link force just resolved source/target to node objects — stamp the
  // family context (couple junctions + sibling groups) the routed line styles
  // (trident/elbow) read at draw time.
  stampFamilyContext(ctx.linksData, store.relTypeRoles)
  applyCurves() // hand-shaped bezier curves ride on the fresh link objects
  if (curveDrag && !ctx.linksData.includes(curveDrag.d)) curveDrag = null
  if (currentMode.value === 'auto') ctx.simulation.alpha(hadNew ? 0.3 : 0.1).restart()
  recomputeCouplesSet()
  ctx.renderer.setData(ctx.nodesData, ctx.linksData)
  minimapRef.value?.redraw()
  if (freshIds.length) placeNewcomersOnRows(freshIds)
  // Birth layout keeps Y on the year axis: newcomers land straight on their
  // birth year's line, and a changed birth (Time drag / Retime, a form edit,
  // undo/redo) re-seats everyone on it.
  if (currentMode.value === 'age' && !drag) {
    if (freshIds.length) placeNewcomersOnBirthAxis(freshIds)
    else if (birthMoved) realignAgeAxis()
  }
  if (freshIds.length) lanes.seatNewcomers(freshIds) // into free cells (lanes on)
  // (Arrivals into an empty graph are a load, not newcomers — unless the graph
  // is already set up and this project simply had nobody yet.)
  if (hadNodes || scenesInitialized) popNewcomers(newNodes.filter((n) => !existingById[n.id]))
  else popProjectId = store.activeProjectId
}

// People who just joined the graph pop in (renderer: springy scale + ripple
// ring + name fade). Not on a first load or a project switch — a whole cast
// arriving at once isn't "someone new" — nor for people the Time slider hides.
let popProjectId = null
const POP_BATCH_MAX = 24
function popNewcomers(born) {
  const project = store.activeProjectId
  const sameProject = popProjectId === project
  popProjectId = project
  if (!sameProject || !born.length || born.length > POP_BATCH_MAX || !ctx.renderer) return
  const ids = born.filter((n) => !nodeTimeHidden(n)).map((n) => n.id)
  if (!ids.length) return
  const accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim()
  ctx.renderer.popNodes(ids, accent || null)
}

// ── Interaction: zoom + node drag + hover + click ────────────────────────────
// Zoom/pan is handled by d3.zoom on the overlay canvas; node dragging is our own pointer
// logic (there are no per-node DOM elements to attach d3.drag to). The zoom filter blocks
// panning when the press lands on a draggable node so the two gestures never conflict.
let drag = null // { node, moved, downX, downY }
let grab = { dx: 0, dy: 0 } // grab offset so the node doesn't jump to the cursor
let pending = null // potential click (press that didn't grab a node)

// The graph area's LAYOUT size in CSS px. getBoundingClientRect() includes CSS
// transforms — the view-switch fade-in (`.people-view-enter-from`) scales the
// whole layer by 1.02, and the ResizeObserver fires right then (display:none →
// shown). Sizing the renderer from that rect left the WebGL picture ~2% smaller
// than the overlay canvas (guides, labels) and the pointer mapping until the
// next window resize: nodes drifted off the guides when zooming, and link hover
// missed by an error that grew toward the bottom-right. Keep the fractional rect
// size when untransformed; otherwise fall back to the untransformed offset size.
function areaSize(el) {
  if (!el) return { width: 0, height: 0 }
  const r = el.getBoundingClientRect()
  const w = el.offsetWidth,
    h = el.offsetHeight
  return {
    width: Math.abs(r.width - w) < 1 ? r.width : w,
    height: Math.abs(r.height - h) < 1 ? r.height : h
  }
}

function clientToWorld(clientX, clientY) {
  const rect = overlayEl.value.getBoundingClientRect()
  return screenToWorld(clientX - rect.left, clientY - rect.top, ctx.transform)
}
function hitRadius() {
  return store.graphSettings.nodeRadius
}

// Bond hit-testing tolerance in WORLD units, sized so a line is always pickable
// within ~10 SCREEN px whatever the zoom / per-axis stretch — the old fixed
// world tolerance made lines nearly unclickable when zoomed out.
function linkPickTol() {
  const t = ctx.transform
  const s = (t.k || 1) * (((t.sx ?? 1) + (t.sy ?? 1)) / 2)
  return Math.max(6, 10 / Math.max(0.01, s))
}

// Picker that ignores nodes hidden by the Time slider (they're invisible but
// still live in the quadtree, since they never leave the simulation).
function pickVisibleNode(wx, wy) {
  const t = ctx.transform
  const lift = shapeAnchor(store.graphSettings.nodeShape).hitLift
  let n
  if (t.tl || t.yw || lift) {
    // Billboards shrink with depth and gravestones stand above their point, so
    // hit-test in screen space against what is actually drawn.
    const s = worldToScreen(wx, wy, t)
    n = pickNodeOnScreen(s.x, s.y, ctx.nodesData, t, hitRadius, lift)
  } else n = ctx.renderer?.pickNode(wx, wy, hitRadius())
  return n && nodeTimeHidden(n) ? null : n
}

function zoomFilter(event) {
  // Plain wheel → d3 uniform zoom. Holding X / Z arms directional stretch,
  // handled by onStretchWheel instead, so keep d3 out of it.
  // Tilted / turned view: wheel-zoom and drag-pan are ours (onTiltWheel, the
  // pending pan in onPointerMove) so the point under the cursor stays put.
  if (event.type === 'wheel') return !stretchArmed() && !tiltActive()
  if (event.button != null && event.button !== 0) return false
  // Alt-drag tilts the board (onPointerDown) — never pan with it.
  if (event.altKey) return false
  if (tiltActive() && (event.type === 'mousedown' || event.type === 'touchstart')) return false
  // Shift-drag is reserved for marquee select — never let d3 pan with it.
  if (event.shiftKey) return false
  const w = clientToWorld(event.clientX, event.clientY)
  if (shapeEditor.wantsPress(event)) return false // a break point / Shape mode line
  // Pressing a bezier handle or the selected curve reshapes it — no pan.
  const cd = curveEditLink()
  if (cd && (pickCurveHandle(cd, event.clientX, event.clientY) || onCurveBody(cd, w))) return false
  const hit = pickVisibleNode(w.x, w.y)
  if (hit && !store.lockNodes) return false // grabbing a node -> no pan
  return true
}

// ── Directional (per-axis) stretch-zoom ──────────────────────────────────────
// Hold X and scroll to stretch the layout horizontally, Z to stretch it
// vertically. The stretch lives on the camera transform as sx/sy and is baked
// into positions by the renderer, so nodes stay perfectly round and link strokes
// keep a uniform width. The point under the cursor is held fixed on the stretched
// axis; we push the anchored pan back through d3 so its internal transform stays
// in sync with ours. The keys are ignored while a text field is focused, so
// typing "x"/"z" never arms a zoom.
const stretchKeys = new Set() // 'x' (horizontal) and/or 'z' (vertical) held
const stretchArmed = () => stretchKeys.size > 0

function isTypingTarget(el) {
  if (!el) return false
  const tag = el.tagName
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable === true
}
function onStretchKeyDown(e) {
  if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
  if (!singleKeyAllowed(e)) return // bare-letter shortcut (WCAG 2.1.4)
  if (isTypingTarget(e.target) || isTypingTarget(document.activeElement)) return
  const k = e.key.toLowerCase()
  if (k === 'x' || k === 'z') stretchKeys.add(k)
}
function onStretchKeyUp(e) {
  const k = e.key.toLowerCase()
  if (k === 'x' || k === 'z') stretchKeys.delete(k)
}
function clearStretchKeys() {
  stretchKeys.clear()
}

const STRETCH_MIN = 0.25
const STRETCH_MAX = 4
function onStretchWheel(e) {
  // A focused text field disables directional zoom entirely.
  if (isTypingTarget(document.activeElement)) return
  const horiz = stretchKeys.has('x')
  const vert = stretchKeys.has('z')
  if (!horiz && !vert) return // plain wheel → let d3 do uniform zoom
  if (spaceActive.value) return // 3D space owns its own camera
  e.preventDefault()
  const rect = overlayEl.value.getBoundingClientRect()
  const mx = e.clientX - rect.left
  const my = e.clientY - rect.top
  const delta = e.deltaY !== 0 ? e.deltaY : e.deltaX
  const factor = Math.exp(-delta * 0.0022)
  const t = ctx.transform
  let sx = t.sx ?? 1,
    sy = t.sy ?? 1
  let tx = t.x,
    ty = t.y
  if (horiz) {
    const ns = Math.min(STRETCH_MAX, Math.max(STRETCH_MIN, sx * factor))
    tx = mx - (mx - tx) * (ns / sx)
    sx = ns
  }
  if (vert) {
    const ns = Math.min(STRETCH_MAX, Math.max(STRETCH_MIN, sy * factor))
    ty = my - (my - ty) * (ns / sy)
    sy = ns
  }
  ctx.transform.sx = sx
  ctx.transform.sy = sy
  // Re-emit through d3 with the anchored pan; the zoom handler rebuilds
  // ctx.transform and preserves the sx/sy we just set.
  ctx.zoomSelection
    ?.interrupt()
    .call(ctx.zoomBehavior.transform, d3.zoomIdentity.translate(tx, ty).scale(t.k))
}

// ── Marquee select (box / lasso) ─────────────────────────────────────────────
// Shift-drag on empty canvas sweeps a region and selects the nodes and/or bonds
// inside it (per store.selectionFilter). The shape follows the toolbar's box/
// lasso toggle. Region + hit-testing are done in screen space, so the same math
// works under pan, zoom and the per-axis stretch. `marquee` (screen px, relative
// to the container) drives the SVG overlay; `marqueeRaw` is the working state.
const marquee = ref(null)
let marqueeRaw = null

const marqueeRect = computed(() => {
  const m = marquee.value
  if (!m || m.shape !== 'box') return null
  return {
    x: Math.min(m.x0, m.x1),
    y: Math.min(m.y0, m.y1),
    w: Math.abs(m.x1 - m.x0),
    h: Math.abs(m.y1 - m.y0)
  }
})
const marqueePoints = computed(() => {
  const m = marquee.value
  if (!m || m.shape !== 'lasso') return ''
  return m.points.map((p) => `${p.x},${p.y}`).join(' ')
})

function containerXY(e) {
  const rect = containerEl.value.getBoundingClientRect()
  return { x: e.clientX - rect.left, y: e.clientY - rect.top }
}

function startMarquee(e) {
  const { x, y } = containerXY(e)
  const shape = store.marqueeTool === 'lasso' ? 'lasso' : 'box'
  marqueeRaw = { shape, x0: x, y0: y, x1: x, y1: y, points: [{ x, y }], moved: false }
  marquee.value = { shape, x0: x, y0: y, x1: x, y1: y, points: [{ x, y }] }
  try {
    overlayEl.value.setPointerCapture(e.pointerId)
  } catch {}
}

function moveMarquee(e) {
  const { x, y } = containerXY(e)
  marqueeRaw.x1 = x
  marqueeRaw.y1 = y
  if (Math.hypot(x - marqueeRaw.x0, y - marqueeRaw.y0) > 3) marqueeRaw.moved = true
  if (marqueeRaw.shape === 'lasso') {
    const pts = marqueeRaw.points
    const last = pts[pts.length - 1]
    if (!last || Math.hypot(x - last.x, y - last.y) > 4) pts.push({ x, y })
  }
  marquee.value = {
    shape: marqueeRaw.shape,
    x0: marqueeRaw.x0,
    y0: marqueeRaw.y0,
    x1: x,
    y1: y,
    points: marqueeRaw.shape === 'lasso' ? marqueeRaw.points.slice() : []
  }
}

// Ray-cast point-in-polygon (screen space).
function pointInPolygon(px, py, poly) {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x,
      yi = poly[i].y,
      xj = poly[j].x,
      yj = poly[j].y
    const hit = yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi
    if (hit) inside = !inside
  }
  return inside
}

function commitMarquee(mr) {
  const t = ctx.transform
  let contains
  if (mr.shape === 'lasso') {
    if (mr.points.length < 3) return
    contains = (sx, sy) => pointInPolygon(sx, sy, mr.points)
  } else {
    const minX = Math.min(mr.x0, mr.x1),
      maxX = Math.max(mr.x0, mr.x1)
    const minY = Math.min(mr.y0, mr.y1),
      maxY = Math.max(mr.y0, mr.y1)
    contains = (sx, sy) => sx >= minX && sx <= maxX && sy >= minY && sy <= maxY
  }

  const byId = new Map(ctx.nodesData.map((n) => [n.id, n]))
  const nodeIn = new Map()
  const personIds = []
  for (const n of ctx.nodesData) {
    if (nodeTimeHidden(n)) continue
    const s = worldToScreen(n.x, n.y, t)
    const hit = contains(s.x, s.y)
    nodeIn.set(n.id, hit)
    if (hit) personIds.push(n.id)
  }

  const relIds = []
  for (const d of ctx.linksData) {
    if (linkTimeHidden(d)) continue
    const a = byId.get(d.person_a_id),
      b = byId.get(d.person_b_id)
    if (!a || !b) continue
    const sa = worldToScreen(a.x, a.y, t),
      sb = worldToScreen(b.x, b.y, t)
    const mid = contains((sa.x + sb.x) / 2, (sa.y + sb.y) / 2)
    if (mid || (nodeIn.get(a.id) && nodeIn.get(b.id))) relIds.push(d.id)
  }

  store.setMarqueeSelection({ personIds, relIds })
}

function installPointerHandlers() {
  const el = overlayEl.value
  el.addEventListener('pointerdown', onPointerDown)
  el.addEventListener('pointermove', onHoverMove)
  el.addEventListener('pointerleave', onHoverLeave)
  el.addEventListener('dblclick', onDblClick)
  window.addEventListener('pointermove', onPointerMove)
  window.addEventListener('pointerup', onPointerUp)
  // Right-click menus — on the stage, so the 3D Space's canvas is covered too.
  const stage = containerEl.value
  stage?.addEventListener('contextmenu', onStageContextMenu)
  stage?.addEventListener('pointerdown', onRightDown, true)
  stage?.addEventListener('keydown', onMenuKey, true)
}
function removePointerHandlers() {
  const el = overlayEl.value
  if (el) {
    el.removeEventListener('pointerdown', onPointerDown)
    el.removeEventListener('pointermove', onHoverMove)
    el.removeEventListener('pointerleave', onHoverLeave)
    el.removeEventListener('dblclick', onDblClick)
    el.removeEventListener('wheel', onStretchWheel)
    el.removeEventListener('wheel', onTiltWheel)
  }
  const stage = containerEl.value
  if (stage) {
    stage.removeEventListener('contextmenu', onStageContextMenu)
    stage.removeEventListener('pointerdown', onRightDown, true)
    stage.removeEventListener('keydown', onMenuKey, true)
  }
  window.removeEventListener('pointermove', onPointerMove)
  window.removeEventListener('pointerup', onPointerUp)
}

function onPointerDown(e) {
  if (e.button !== 0) return
  // Break points first: handles win over people, Alt-click on one removes it.
  if (shapeEditor.pointerDown(e)) return
  if (e.altKey && !spaceActive.value) {
    beginTiltDrag(e)
    return
  }
  // A pending christening commits with whatever was typed — the click moves on.
  if (nameBubble.value) commitNameBubble(true)
  // Modifier-clicks are graph gestures, never text-selection gestures — without
  // this a shift-click extends whatever DOM selection exists and floods the
  // whole app with highlighted text.
  if (e.shiftKey || e.ctrlKey || e.metaKey) {
    e.preventDefault()
    window.getSelection?.()?.removeAllRanges?.()
  }
  const w = clientToWorld(e.clientX, e.clientY)
  // Bezier route: grabbing a handle / the selected curve reshapes it (handles
  // win over nodes so one sitting on a person stays reachable).
  if (!e.shiftKey && !e.ctrlKey && !e.metaKey && beginCurveDrag(e, w)) return
  const node = pickVisibleNode(w.x, w.y)
  // Ctrl/Cmd-click = connection trace (arm an anchor / trace to the second person)
  // — intercepted before dragging so the node never budges.
  if ((e.ctrlKey || e.metaKey) && node) {
    handlePathClick(node)
    return
  }
  // Shift-click = toggle this person in the multi-selection (no drag, no modal).
  if (e.shiftKey && node) {
    store.relPopup = null
    store.toggleSelectPerson(node.id)
    return
  }
  // Shift-drag on empty canvas = marquee select (box or lasso, per the toolbar).
  if (e.shiftKey && !node && !spaceActive.value) {
    startMarquee(e)
    return
  }
  // An active action-wheel mode routes plain clicks to its verb — no drag,
  // no selection. Modifier gestures (trace, multi-select) keep working above.
  // (Retime is a drag, not a click verb — it falls through to the node drag.)
  if (editMode.value && !spaceActive.value && !retimeOn.value && editMode.value.kind !== 'shape') {
    handleModeClick(w, node)
    return
  }
  if (node && !store.lockNodes) {
    // A layout transition still animating would keep dragging the node back
    // (and its end-of-drag save would catch everyone mid-flight): land it.
    finishAnimation()
    // Grabbing a node that's part of the multi-selection moves the whole
    // selection together (bonds follow their endpoints automatically).
    let group = null
    const selIds = store.selectedPersonIds
    if (selIds.length > 1 && selIds.includes(node.id)) {
      const sel = new Set(selIds)
      group = ctx.nodesData
        .filter((n) => n !== node && sel.has(n.id))
        .map((n) => ({ n, dx: n.x - node.x, dy: n.y - node.y }))
    }
    drag = {
      node,
      group,
      moved: false,
      downX: e.clientX,
      downY: e.clientY,
      before: captureLayoutState(), // undo memento, recorded on a real move
      time:
        retimeOn.value || timeDragOn.value
          ? beginTimeDrag(node, group, { birthOnly: retimeOn.value })
          : null
    }
    grab = { dx: w.x - node.x, dy: w.y - node.y }
    try {
      overlayEl.value.setPointerCapture(e.pointerId)
    } catch {}
    const m = currentMode.value
    if (m === 'auto') ctx.simulation.alphaTarget(0.3).restart()
    if (m === 'generation') removeGenPreview(ctx)
    holdNode(node, m)
    if (group) for (const g of group) holdNode(g.n, m)
    if (!drag.time) lanes.beginDrag(node, [node, ...(group || []).map((g) => g.n)])
  } else {
    pending = { downX: e.clientX, downY: e.clientY, moved: false }
    // Under the tilt the background drag pans here (d3 is filtered out): the
    // ground point grabbed stays under the cursor, whatever the angle/turn.
    if (tiltActive() && !e.shiftKey) pending.pan = clientToWorld(e.clientX, e.clientY)
  }
}

// ── Time drag (Birth layout) ─────────────────────────────────────────────────
// With the header's Time drag toggle on, Birth-layout drags are vertical only:
// the node (or the whole selection) snaps year by year along the axis, a badge
// shows the birth year it will land on, and dropping writes the shifted lives
// (birth + death move together) as ONE batch — one undo step. The data change
// then re-seats everyone through realignAgeAxis (also what undo/redo trigger).
const timeDragOn = computed(() => store.timeDrag && currentMode.value === 'age')
// The Retime edit mode (Edit rail, Birth layout): the same drag, but only the
// birth year moves — clamped at the death so a life never inverts.
const retimeOn = computed(() => editMode.value?.kind === 'retime' && currentMode.value === 'age')
watch(currentMode, (m) => {
  if (m !== 'age' && editMode.value?.kind === 'retime') exitEditMode()
})
const timeBadge = ref(null) // { x, y, text } in container px | null

function setTimeDrag(on) {
  store.timeDrag = on
  if (!on) return
  if (currentMode.value !== 'age') switchMode('age')
  showWheelFlash('calendar-clock', tr('graph.flash.timeDrag'))
}

function beginTimeDrag(node, group, { birthOnly = false } = {}) {
  const info = ctx.yearGuideCtx
  if (!info) return null
  const members = [node, ...(group || []).map((g) => g.n)]
  // People with no birth sit at the axis' latest year (computeAgeYPositions).
  const undatedYear = Math.floor(info.maxYear)
  return {
    node,
    members,
    birthOnly,
    y0: new Map(members.map((n) => [n, n.y])),
    x0: new Map(members.map((n) => [n, n.x])),
    // Birth-only: where each starts and the death it may not pass.
    born: new Map(members.map((n) => [n, n.birth?.year ?? undatedYear])),
    died: new Map(members.map((n) => [n, n.death?.year ?? null])),
    ppy: info.usableHeight / (info.maxYear - info.minYear || 1),
    undatedYear,
    delta: 0
  }
}

/** Years member `n` actually moves (birth-only drags stop at the death). */
function timeDragShift(td, n, delta) {
  if (!td.birthOnly) return delta
  const b = td.born.get(n),
    d = td.died.get(n)
  return d != null && b + delta > d ? Math.max(0, d - b) : delta
}

function moveTimeDrag(ty, e) {
  const td = drag.time
  const delta = Math.round((ty - td.y0.get(td.node)) / td.ppy)
  if (delta !== td.delta) {
    td.delta = delta
    for (const n of td.members) {
      n.x = n.fx = td.x0.get(n)
      n.y = n.fy = td.y0.get(n) + timeDragShift(td, n, delta) * td.ppy
    }
    ticked()
  }
  const rect = containerEl.value?.getBoundingClientRect()
  if (!rect) return
  const shown = td.members.length > 1 ? delta : timeDragShift(td, td.node, delta)
  const sign = shown > 0 ? `+${shown}` : String(shown)
  const text =
    td.members.length > 1
      ? tr(td.birthOnly ? 'graph.timeDrag.badgeBirths' : 'graph.timeDrag.badgeMany', {
          n: td.members.length,
          delta: sign
        })
      : tr('graph.timeDrag.badge', { year: td.born.get(td.node) + shown, delta: sign })
  timeBadge.value = { x: e.clientX - rect.left + 16, y: e.clientY - rect.top + 12, text }
}

async function commitTimeDrag(td) {
  const ids = td.members.map((n) => n.id)
  const valueOf = (id, fid) => store.fieldValuesOf.get(id)?.get(fid)?.value
  const { updates, unsupported } = shiftLivesUpdates(
    store.fieldDefs,
    valueOf,
    ids,
    td.delta,
    () => td.undatedYear,
    { birthOnly: td.birthOnly }
  )
  if (unsupported) toast(tr('timeline.toasts.calendarUnsupported'), { tone: 'warning' })
  const res = updates.length ? await store.setFieldValuesBatch(updates) : null
  if (!res?.success) {
    realignAgeAxis() // nothing changed — glide everyone back onto their years
    return
  }
  const n = Math.abs(td.delta)
  const later = td.delta > 0
  const name = td.node.name || nounLabel(store.noun)
  let msg
  if (td.birthOnly) {
    // (Some of a selection may have been held back at their death year.)
    const one = td.members.find((m) => m.id === updates[0].personId) || td.node
    msg =
      updates.length > 1
        ? tr(later ? 'graph.timeDrag.birthsLater' : 'graph.timeDrag.birthsEarlier', {
            count: updates.length,
            n
          })
        : tr('timeline.toasts.bornIn', {
            name: personName(one.id),
            year: td.born.get(one) + timeDragShift(td, one, td.delta)
          })
  } else {
    msg =
      ids.length > 1
        ? tr(later ? 'graph.timeDrag.movedManyLater' : 'graph.timeDrag.movedManyEarlier', {
            count: ids.length,
            n
          })
        : tr(later ? 'timeline.toasts.movedLater' : 'timeline.toasts.movedEarlier', { name, n })
  }
  undoToast(msg, 'fields:setValuesBatch')
}

/** Birth layout: people just created appear ON their birth year's line (no
 *  glide in from wherever they spawned); everyone else re-seats in case the
 *  newcomer stretched the axis. Undated people sit at the latest year, as on
 *  entering the layout. */
function placeNewcomersOnBirthAxis(ids) {
  const prev = ctx.yearGuideCtx
  const height = prev ? prev.usableHeight + prev.padding * 2 : areaSize(ctx.containerRef).height
  if (!height) return
  finishAnimation()
  const info = computeAgeYPositions(ctx.nodesData, height)
  const fresh = new Set(ids)
  for (const n of ctx.nodesData) {
    if (!fresh.has(n.id)) continue
    n.fx = n.x
    n.y = n.fy = info.yMap[n.id]
  }
  ctx.renderer?.invalidatePicker()
  ticked()
  realignAgeAxis()
}

/** Birth layout: put every node back on its birth year's line (the axis may
 *  have stretched if the earliest/latest birth moved), keeping x and camera. */
function realignAgeAxis() {
  if (currentMode.value !== 'age' || !ctx.nodesData.length) return
  const prev = ctx.yearGuideCtx
  // Same height the axis was built with (the view may be hidden right now).
  const height = prev ? prev.usableHeight + prev.padding * 2 : areaSize(ctx.containerRef).height
  if (!height) return
  finishAnimation()
  const info = computeAgeYPositions(ctx.nodesData, height)
  if (!prev || prev.minYear !== info.minYear || prev.maxYear !== info.maxYear) {
    // Re-derive the guides in place (interval 0 forces it, kept labels keep
    // their opacity — no fade-in flash of the whole axis).
    const { minYear, maxYear, padding, usableHeight } = info
    ctx.yearGuideCtx = { minYear, maxYear, padding, usableHeight, interval: 0 }
    updateAdaptiveYearGuides(ctx)
  }
  drawCurrentYearLine(ctx, info, store.currentDate?.year ?? null, true)
  const targets = {}
  let off = false
  for (const n of ctx.nodesData) {
    targets[n.id] = { x: n.x, y: info.yMap[n.id] }
    if (Math.abs(n.y - info.yMap[n.id]) > 0.5) off = true
  }
  if (!off) return
  animateToPositionsWithReset(
    targets,
    () => {
      ctx.nodesData.forEach((n) => {
        n.fx = n.x
        n.fy = n.y
      })
      reapplyDrag()
    },
    { keepCamera: true, duration: 420, ease: d3.easeCubicInOut }
  )
}

// Per-node drag primitives shared by single- and group-drag. `hold` pins a node
// where it stands at grab time; `moveTo` carries it while the pointer moves —
// both follow the active layout type's rules (Birth keeps Y on the year axis).
function holdNode(d, m) {
  d.fx = d.x
  if (m !== 'age') d.fy = d.y
}
function moveNodeTo(d, tx, ty, m) {
  if (m === 'auto') {
    d.fx = tx
    d.fy = ty
    return
  }
  d.x = tx
  d.fx = tx
  if (m !== 'age') {
    d.y = ty
    d.fy = ty
  }
}

function onPointerMove(e) {
  if (tiltDrag) {
    moveTiltDrag(e)
    return
  }
  if (marqueeRaw) {
    moveMarquee(e)
    return
  }
  if (shapeEditor.pointerMove(e)) return
  if (curveDrag) {
    moveCurveDrag(e)
    return
  }
  if (drag) {
    if (!drag.moved && Math.hypot(e.clientX - drag.downX, e.clientY - drag.downY) > 3)
      drag.moved = true
    const w = clientToWorld(e.clientX, e.clientY)
    if (drag.time) {
      if (drag.moved) moveTimeDrag(w.y - grab.dy, e)
      return
    }
    const tx = w.x - grab.dx,
      ty = w.y - grab.dy
    const d = drag.node,
      m = currentMode.value
    moveNodeTo(d, tx, ty, m)
    if (drag.group) for (const g of drag.group) moveNodeTo(g.n, tx + g.dx, ty + g.dy, m)
    if (m !== 'auto') ticked()
    if (m === 'generation') updateGenPreview(d.y, ctx)
    if (drag.moved && lanes.dragging()) lanes.moveDrag(e.shiftKey)
  } else if (pending) {
    if (Math.hypot(e.clientX - pending.downX, e.clientY - pending.downY) > 3) pending.moved = true
    if (pending.pan && pending.moved) panTiltedTo(pending.pan, e.clientX, e.clientY)
  }
}

function onPointerUp(e) {
  if (tiltDrag) {
    endTiltDrag()
    return
  }
  if (marqueeRaw) {
    const mr = marqueeRaw
    marqueeRaw = null
    marquee.value = null
    if (mr.moved) commitMarquee(mr)
    return
  }
  if (shapeEditor.pointerUp(e)) return
  if (curveDrag) {
    endCurveDrag()
    return
  }
  if (drag?.time) {
    const d = drag.node,
      td = drag.time,
      moved = drag.moved
    drag = null
    timeBadge.value = null
    ctx.renderer.invalidatePicker()
    if (!moved) {
      store.relPopup = null
      store.selectPerson(d.id, { modal: false })
    } else if (td.delta) commitTimeDrag(td)
    return
  }
  if (drag) {
    const d = drag.node,
      m = currentMode.value
    const members = drag.group ? [d, ...drag.group.map((g) => g.n)] : [d]
    // Lanes: a real move glides everyone onto their lanes (pushed people
    // included); a plain click lets anyone nudged by the preview go home.
    const laneDrop = lanes.dragging() && drag.moved
    if (lanes.dragging() && !drag.moved) lanes.cancelDrag()
    if (laneDrop && m !== 'generation') {
      applyArrangement(lanes.endDrag(e.shiftKey), { record: false })
    } else if (m === 'auto') {
      ctx.simulation.alphaTarget(0)
      for (const n of members) {
        n.fx = null
        n.fy = null
      }
    } else if (m === 'custom' || m === 'spotlight' || m === 'fan') {
      snapshotMode('custom')
    } else if (m === 'age') {
      snapshotMode('age')
    } else if (m === 'generation') {
      removeGenPreview(ctx)
      for (const n of members) {
        const ty = resolveGenTarget(n.y, ctx)
        n.fx = n.x
        n.fy = ty
        n.y = ty
      }
      ticked()
      cleanupEmptyGenRows(ctx, snapshotGenMode, ticked)
      if (laneDrop) applyArrangement(lanes.endDrag(e.shiftKey), { record: false })
    }
    ctx.renderer.invalidatePicker()
    if (drag.moved) store.recordLayoutStep(drag.before, 'move')
    // A press that never moved is a plain click → select the person (the
    // action pane appears; Details / double-click opens the profile card).
    if (!drag.moved) {
      store.relPopup = null
      store.selectPerson(d.id, { modal: false })
    }
    drag = null
    return
  }
  // Click (press with no meaningful movement) → select node / select line / deselect.
  if (pending && !pending.moved) {
    const w = clientToWorld(pending.downX, pending.downY)
    const node = pickVisibleNode(w.x, w.y)
    if (node) {
      if (!store.lockNodes) {
        store.relPopup = null
        store.selectPerson(node.id, { modal: false })
      }
    } else if (!fanClick(w)) {
      let link = store.lockLines
        ? null
        : ctx.renderer?.pickLink(w.x, w.y, store.graphSettings, linkPickTol())
      if (link && linkTimeHidden(link)) link = null
      const anomaly = link ? null : anomalyUnder(pending.downX, pending.downY)
      if (link) {
        store.selectPerson(null, { modal: false })
        store.relPopup = { rel: link }
      } else if (anomaly) {
        // Clicking an anomaly's shape selects everyone it binds.
        store.relPopup = null
        store.selectPeople(anomaly.person_ids)
      } else if (!e.shiftKey) {
        // A missed shift-click keeps the multi-selection — the user is mid-way
        // through building it, and a stray click shouldn't wipe it.
        store.selectPerson(null, { modal: false })
        store.relPopup = null
      }
    }
  }
  pending = null
}

// Double-click a person → the full profile card (single click just selects).
function onDblClick(e) {
  if (shapeEditor.dblClick(e)) return // a break point: smooth <-> corner
  if (editMode.value) return // mode clicks are deliberate — never pop the card
  const w = clientToWorld(e.clientX, e.clientY)
  if (resetCurveAt(e, w)) return // double-click a shaped curve → default shape
  const node = pickVisibleNode(w.x, w.y)
  if (node && !store.lockNodes) {
    store.relPopup = null
    store.selectPerson(node.id)
    return
  }
  // Double-click an anomaly's shape → its editor.
  const anomaly = node ? null : anomalyUnder(e.clientX, e.clientY)
  if (anomaly && !store.readOnly) store.openAnomalyEditor({ id: anomaly.id })
}

// ── Drag-to-place from the Directory tab ────────────────────────────────────
// Dropping a person from the right dock's roster moves their node to the drop
// point and snapshots it into the active scene (which autosaves).
function onDirectoryDragOver(e) {
  if (bgCtl.onDragOver(e)) return // an image file: "Use as background"
  if (store.draggingPersonId) e.dataTransfer.dropEffect = 'move'
}

function onDirectoryDrop(e) {
  const r = containerEl.value?.getBoundingClientRect()
  const at = r && { x: e.clientX - r.left, y: e.clientY - r.top, w: r.width, h: r.height }
  if (at && bgCtl.onDrop(e, at)) return
  const pid = store.draggingPersonId || e.dataTransfer.getData('text/plain')
  if (!pid) return
  const node = ctx.nodesData.find((n) => n.id === pid)
  if (!node) return
  store.recordLayoutStep(captureLayoutState(), 'move')
  const w = clientToWorld(e.clientX, e.clientY)
  const m = currentMode.value
  node.x = w.x
  node.fx = w.x
  if (m !== 'age') node.y = w.y // Birth layout keeps Y locked to the year axis
  if (m === 'auto') {
    // Organic: seed the position and let the simulation settle around it
    node.fx = null
    node.fy = null
    node.vx = 0
    node.vy = 0
    ctx.simulation.alpha(0.1).restart()
  } else if (m !== 'age') {
    node.fy = w.y
  }
  ctx.renderer?.invalidatePicker()
  if (m === 'generation') settleOntoGenRow(node)
  else {
    ticked()
    saveCurrentState()
  }
  // Lanes: the drop takes its cell and pushes whoever stood there aside.
  if (lanes.active.value) {
    lanes.beginDrag(node, [node])
    applyArrangement(lanes.endDrag(false), { record: false })
  }
}

// Generations: a person placed by hand (Add mode, Directory drop) lands on
// the nearest row — or opens a new one — exactly like a dragged node, so the
// saved arrangement never has anyone floating between generations.
function settleOntoGenRow(node) {
  const ty = resolveGenTarget(node.y, ctx)
  node.y = ty
  node.fy = ty
  ticked()
  cleanupEmptyGenRows(ctx, snapshotGenMode, ticked)
}

// Hover glow (only meaningful when not dragging).
function onHoverMove(e) {
  lastMouse = containerXY(e) // remembered so the action wheel opens under the cursor
  if (editMode.value?.kind === 'link' && linkAnchorId.value) ghostMouse.value = lastMouse
  if (drag || curveDrag) return
  const shapeCursor = shapeEditor.hover(e)
  if (shapeCursor) {
    if (overlayEl.value) overlayEl.value.style.cursor = shapeCursor
    return
  }
  const w = clientToWorld(e.clientX, e.clientY)
  // Bezier handles light up under the cursor.
  const cd = curveEditLink()
  const hot = cd ? pickCurveHandle(cd, e.clientX, e.clientY) : null
  if (hot !== curveHot) {
    curveHot = hot
    ctx.renderer?.requestRedraw()
  }
  if (hot) {
    if (overlayEl.value) overlayEl.value.style.cursor = 'grab'
    return
  }
  const node = pickVisibleNode(w.x, w.y)
  const id = node ? node.id : null
  if (id !== hoverId) {
    setHoverNode(id)
  }
  // Bond hover: a halo preview of the line a click would select, so picking
  // relationships feels precise. Skipped on huge graphs, while locked, and in
  // edit modes that don't target bonds. (The picker caches routed curves +
  // their boxes between moves, so this is cheap even on thousands of bonds.)
  let overLink = null
  const mk = editMode.value?.kind
  const bondMode = !mk || mk === 'delete' || mk === 'end' || mk === 'swap' || mk === 'shape'
  if (!node && !store.lockLines && bondMode && ctx.linksData.length <= 20000) {
    overLink = ctx.renderer?.pickLink(w.x, w.y, store.graphSettings, linkPickTol())
    if (overLink && linkTimeHidden(overLink)) overLink = null
  }
  const lid = overLink ? overLink.id : null
  if (lid !== hoverLinkId) {
    setHoverLink(lid)
  }
  // Family loops: the loop under the pointer lifts (a hovered person lifts
  // every loop they belong to; the overlay reads that from hoverId).
  const loopId =
    familyLoopsDecorated.value && !node && !overLink
      ? (ctx.renderer?.overlay.loopAt(lastMouse.x, lastMouse.y) ?? null)
      : null
  if (loopId !== loopHoverId) {
    loopHoverId = loopId
    ctx.renderer?.requestRedraw()
  }
  // Anomalies: the shape under the pointer lifts (and names itself).
  const anomalyId =
    anomaliesDecorated.value && !node && !overLink
      ? (ctx.renderer?.overlay.anomalyAt(lastMouse.x, lastMouse.y) ?? null)
      : null
  if (anomalyId !== anomalyHoverId) {
    anomalyHoverId = anomalyId
    ctx.renderer?.requestRedraw()
  }
  // Fan: an empty parent slot (or a pedigree echo) under the pointer lights up.
  const fanHot = fanHover(!node && !overLink && !anomalyId ? w : null)
  if (overlayEl.value) {
    overlayEl.value.style.cursor = (anomalyId || fanHot) && !node && !overLink ? 'pointer' : ''
    if ((anomalyId || fanHot) && !node && !overLink) return
    overlayEl.value.style.cursor = node
      ? retimeOn.value
        ? 'ns-resize'
        : 'grab'
      : overLink
        ? mk === 'shape'
          ? 'copy' // Shape mode: a click adds a break point here
          : overLink === cd
            ? 'move' // the selected bezier curve: drag to bend it
            : 'pointer'
        : ''
  }
}

// Hover only changes the two people / bonds involved: restyle just them (a
// full restyle re-runs nodeVisual / linkVisual for everyone on every hover).
// Without "glow on hover" a hovered person looks the same, so nothing to do.
function setHoverNode(id) {
  const prev = hoverId
  hoverId = id
  if (!ctx.renderer) return
  if (store.graphSettings.glowOnHover) ctx.renderer.restyleNodes([prev, id])
  ctx.renderer.requestRedraw() // the name peek follows the hover
}

// The name peek (TextGuideOverlay._drawPeek): the hovered person plus the
// selection (capped), drawn only while the regular names are hidden.
function peekOpts() {
  const ids = new Set(store.selectedPersonIds.slice(0, 12))
  if (store.selectedPersonId) ids.add(store.selectedPersonId)
  const selectedIds = new Set(ids)
  if (hoverId) ids.add(hoverId)
  if (!ids.size) return { peek: null }
  const peek = []
  for (const n of ctx.nodesData) if (ids.has(n.id) && !nodeTimeHidden(n)) peek.push(n)
  return { peek, selectedIds }
}
function setHoverLink(id) {
  const prev = hoverLinkId
  hoverLinkId = id
  if (!ctx.renderer) return
  ctx.renderer.restyleLinks([prev, id])
  ctx.renderer.requestRedraw()
}

// Pointer left the canvas: drop the hover glow/halo so nothing stays lit.
function onHoverLeave() {
  shapeEditor.leave()
  fanHover(null)
  if (hoverId) setHoverNode(null)
  if (hoverLinkId) setHoverLink(null)
  if (loopHoverId || anomalyHoverId) {
    loopHoverId = null
    anomalyHoverId = null
    ctx.renderer?.requestRedraw()
  }
  if (overlayEl.value) overlayEl.value.style.cursor = ''
}

// Positions/handlers are global now; kept as a no-op hook so mode-enter code is unchanged.
function reapplyDrag() {
  ctx.renderer?.invalidatePicker()
}

// ── Type switching ──────────────────────────────────────────────────────────
// The layout type is a property of the scene: picking a different type
// retypes the ACTIVE scene and re-runs that type's layout math over the same
// arrangement (scene switching is what changes positions).
function switchMode(newMode) {
  if (newMode === currentMode.value) return
  const scene = activeScene.value
  if (!scene) return
  // Leaving the 3D stage: fold its live arrangement into the working copy
  // BEFORE the mode flips (the 2D entry below animates to these positions).
  if (currentMode.value === 'space') graph3dRef.value?.writeBack?.()
  // Save before cancelling so a transition still in flight is saved at its
  // destination (see snapshotActiveScene).
  if (ctx.nodesData.length) saveCurrentState()
  cancelAnimation()
  removeGuides(ctx)

  const type = MODE_TO_TYPE[newMode]
  scene.type = type // optimistic — currentMode flips immediately
  store.saveScene({ id: scene.id, type })

  if (newMode === 'space') {
    // Graph3DView mounts via spaceActive and enters the scene itself.
    ctx.simulation.stop()
    removeCurrentYearLine(ctx)
    return
  }

  if (!ctx.nodesData.length) return
  ctx.activeSnapshot =
    workingOf(scene.id) && Object.keys(workingOf(scene.id).positions).length
      ? workingOf(scene.id).positions
      : null

  if (newMode === 'auto') enterAutoMode()
  else if (newMode === 'custom') enterCustomMode()
  else if (newMode === 'age') enterAgeMode()
  else if (newMode === 'generation') enterGenerationMode()
  else if (newMode === 'spotlight') enterSpotlightMode()
  else if (newMode === 'fan') enterFanMode()

  applyEmphasis()
}

function enterAutoMode() {
  ctx.simulation.stop()
  removeCurrentYearLine(ctx)
  if (hasSnapshot()) {
    animateToPositionsWithReset(
      ctx.activeSnapshot,
      () => {
        ctx.nodesData.forEach((n) => {
          n.fx = null
          n.fy = null
          n.vx = 0
          n.vy = 0
        })
        ctx.simulation.alpha(0.15).restart()
        reapplyDrag()
      },
      MOTION.auto()
    )
  } else {
    ctx.nodesData.forEach((n) => {
      n.fx = null
      n.fy = null
    })
    ctx.simulation.alpha(0.3).restart()
    reapplyDrag()
  }
}

function enterCustomMode() {
  ctx.simulation.stop()
  removeCurrentYearLine(ctx)
  if (hasSnapshot()) {
    animateToPositionsWithReset(
      ctx.activeSnapshot,
      () => {
        ctx.nodesData.forEach((n) => {
          n.fx = n.x
          n.fy = n.y
        })
        reapplyDrag()
      },
      MOTION.custom()
    )
  } else {
    ctx.nodesData.forEach((n) => {
      n.fx = n.x
      n.fy = n.y
    })
    snapshotMode()
    reapplyDrag()
  }
}

function enterAgeMode() {
  ctx.simulation.stop()
  const container = ctx.containerRef
  if (!container) return
  const { width, height } = areaSize(container)
  const ageInfo = computeAgeYPositions(ctx.nodesData, height)

  if (hasSnapshot()) {
    const snap = ctx.activeSnapshot,
      targets = {}
    ctx.nodesData.forEach((n) => {
      targets[n.id] = { x: snap[n.id]?.x ?? n.x, y: ageInfo.yMap[n.id] }
    })
    animateToPositionsWithReset(
      targets,
      () => {
        ctx.nodesData.forEach((n) => {
          n.fx = n.x
          n.fy = ageInfo.yMap[n.id]
        })
        drawYearGuides(ctx, ageInfo.minYear, ageInfo.maxYear, ageInfo.padding, ageInfo.usableHeight)
        drawCurrentYearLine(ctx, ageInfo, store.currentDate?.year ?? null, false)
        reapplyDrag()
      },
      MOTION.age()
    )
    return
  }

  // Fresh Birth layout for a scene with no positions yet: band by year and
  // order by the nodes' current x (there is no cross-scene snapshot to seed
  // from — a scene owns exactly one arrangement).
  const customSnap = null,
    byYear = {},
    targets = {}
  ctx.nodesData.forEach((n) => {
    const y = n.birth?.year || ageInfo.maxYear
    if (!byYear[y]) byYear[y] = []
    byYear[y].push(n)
  })
  const bands = [],
    sortedYears = Object.keys(byYear)
      .map(Number)
      .sort((a, b) => a - b)
  sortedYears.forEach((yr) => {
    const lb = bands[bands.length - 1]
    if (lb && yr - lb.maxYear <= 3) {
      lb.maxYear = yr
      lb.nodes.push(...byYear[yr])
    } else bands.push({ minYear: yr, maxYear: yr, nodes: [...byYear[yr]] })
  })
  bands.forEach((b) =>
    b.nodes.sort((a, c) => (customSnap?.[a.id]?.x ?? a.x) - (customSnap?.[c.id]?.x ?? c.x))
  )

  ctx.nodesData.forEach((n) => {
    const yr = n.birth?.year || ageInfo.maxYear,
      ty = ageInfo.yMap[n.id]
    const band = bands.find((b) => yr >= b.minYear && yr <= b.maxYear),
      row = band ? band.nodes : [n]
    const idx = row.indexOf(n),
      cnt = row.length
    const sp = Math.max(80, Math.min(120, (width - 160) / Math.max(cnt, 1))),
      rw = (cnt - 1) * sp
    targets[n.id] = {
      x: customSnap?.[n.id] ? customSnap[n.id].x : (width - rw) / 2 + idx * sp,
      y: ty
    }
  })

  drawYearGuides(ctx, ageInfo.minYear, ageInfo.maxYear, ageInfo.padding, ageInfo.usableHeight)
  drawCurrentYearLine(ctx, ageInfo, store.currentDate?.year ?? null, false)
  animateToPositionsWithReset(
    targets,
    () => {
      ctx.nodesData.forEach((n) => {
        n.fx = n.x
        n.fy = ageInfo.yMap[n.id]
      })
      snapshotMode()
      reapplyDrag()
    },
    MOTION.age()
  )
}

// Re-position the Age-mode "current year" line (e.g. when the current year is set/changed/theme).
function refreshCurrentYearLine(animate) {
  if (currentMode.value !== 'age' || !ctx.renderer || !ctx.containerRef) return
  const { height } = areaSize(ctx.containerRef)
  const ageInfo = computeAgeYPositions(ctx.nodesData, height)
  drawCurrentYearLine(ctx, ageInfo, store.currentDate?.year ?? null, animate)
}

function enterGenerationMode() {
  ctx.simulation.stop()
  removeCurrentYearLine(ctx)
  const container = ctx.containerRef
  if (!container) return
  const { width, height } = areaSize(container)

  const w = workingOf(activeSceneId.value)
  if (hasSnapshot()) {
    // Restore the saved arrangement and its rows. reconcileGenRows keeps a
    // healthy save exactly as it was, and repairs one whose people ended up
    // between rows (saves from before the row-glide fix, people added since)
    // — every person in Generations sits on a row.
    const { targets, rows, healed } = reconcileGenRows(
      ctx.nodesData,
      ctx.activeSnapshot,
      w?.config?.genRowYValues
    )
    ctx.genRowYValues = rows
    if (w?.config?.genRowSpacing) ctx.genRowSpacing = w.config.genRowSpacing
    else if (rows.length > 1)
      ctx.genRowSpacing = (rows[rows.length - 1] - rows[0]) / (rows.length - 1)

    // Build genInfo-like object for drawing guides from saved rows
    const savedGenInfo = {
      genLabels: ctx.genRowYValues.map((y, i) => ({ label: `Gen ${i + 1}`, y }))
    }
    animateToPositionsWithReset(
      targets,
      () => {
        ctx.nodesData.forEach((n) => {
          n.fx = n.x
          n.fy = n.y
        })
        drawGenGuides(ctx, savedGenInfo)
        if (healed || !w?.config?.genRowYValues) snapshotGenMode()
        reapplyDrag()
      },
      MOTION.generation()
    )
    return
  }

  // First time: compute layout from relationships
  const genInfo = computeGenLayout(
    ctx.nodesData,
    store.relationships,
    width,
    height,
    store.relTypeRoles,
    { nodeRadius: store.graphSettings.nodeRadius }
  )

  // If no nodes or no generations computed, create default guide lines
  if (genInfo.genLabels.length === 0) {
    const defaultRows = 3
    const spacing = 140
    const totalH = (defaultRows - 1) * spacing
    const startY = (height - totalH) / 2
    for (let i = 0; i < defaultRows; i++) {
      genInfo.genLabels.push({ label: `Gen ${i + 1}`, y: startY + i * spacing })
    }
    genInfo.rowHeight = spacing
  }

  ctx.genRowYValues = genInfo.genLabels.map((g) => g.y)
  ctx.genRowSpacing = genInfo.rowHeight || 140

  drawGenGuides(ctx, genInfo)
  if (ctx.nodesData.length === 0) {
    snapshotGenMode()
    reapplyDrag()
  } else {
    animateToPositionsWithReset(
      genInfo.targets,
      () => {
        ctx.nodesData.forEach((n) => {
          n.fx = n.x
          n.fy = genInfo.targets[n.id]?.y ?? n.y
        })
        snapshotGenMode()
        reapplyDrag()
      },
      MOTION.generation()
    )
  }
}

// ── Spotlight (the main-character layout) ───────────────────────────────────
// One person takes centre stage; everyone else stands on concentric rings by
// how close they are to them — inner circle, close family, extended family,
// distant kin, the unconnected outside (math: graph/spotlightLayout.ts). The
// lead is remembered per scene in the spotlight arrangement's config, so each
// scene can feature its own main character. Every node carries its title as
// seen from the lead ("aunt", 表姐, farmor…), via the kinship engine.
const spotlightMain = ref(null)
const spotlightTitles = ref(true) // kin titles above every node
const spotPickerOpen = ref(false)
const spotlightActive = computed(() => currentMode.value === 'spotlight')
let spotlightRings = [] // [{ ring, r, label, count }] — the overlay's guide circles
let spotlightRingOf = {} // person id → ring (−1 = not connected)

function spotlightAlive(id) {
  return !!id && store.persons.some((p) => p.id === id)
}

/** The scene's lead: its saved choice, else the selection, else the most
 *  connected person. Written back so the choice sticks. */
function resolveSpotlightMain() {
  const w = workingOf(activeSceneId.value, 'spotlight')
  let id = w?.config?.mainId
  if (!spotlightAlive(id)) {
    id = spotlightAlive(store.selectedPersonId)
      ? store.selectedPersonId
      : defaultMainCharacter(
          kinship.index.value,
          store.persons.map((p) => p.id)
        )
  }
  if (w && id) w.config.mainId = id
  spotlightMain.value = id || null
  return spotlightMain.value
}

/** Fresh ring targets around `mainId`, centred in the viewport. */
function spotlightTargets(mainId) {
  const { width, height } = areaSize(ctx.containerRef)
  const R = store.graphSettings.nodeRadius || 22
  const res = computeSpotlightLayout(
    ctx.nodesData.map((n) => n.id),
    mainId,
    kinship.index.value,
    kinship.lensOf(mainId),
    { cx: width / 2, cy: height / 2, base: R * 7.6, ringGap: R * 5.6, spacing: R * 4.4 }
  )
  spotlightRings = res.rings
  spotlightRingOf = res.ringOf
  return res.targets
}

function landSpotlight() {
  ctx.nodesData.forEach((n) => {
    n.fx = n.x
    n.fy = n.y
  })
  snapshotMode()
  reapplyDrag()
  startSpotlightTitles()
}

function enterSpotlightMode() {
  ctx.simulation.stop()
  removeCurrentYearLine(ctx)
  const mainId = resolveSpotlightMain()
  if (!mainId || !ctx.containerRef) return
  // Rings always come from a fresh pass (radii, ring membership); a saved
  // arrangement keeps everyone where they were left, newcomers take a slot.
  const fresh = spotlightTargets(mainId)
  const targets = hasSnapshot() ? { ...fresh, ...ctx.activeSnapshot } : fresh
  animateToPositionsWithReset(targets, landSpotlight, MOTION.spotlight())
  markNodeStyles()
}

/** Re-run the rings from scratch (refresh button, a new lead). */
function layoutSpotlight() {
  const mainId = resolveSpotlightMain()
  if (!mainId || !ctx.containerRef) return
  cancelAnimation()
  ctx.simulation.stop()
  animateToPositionsWithReset(spotlightTargets(mainId), landSpotlight, MOTION.spotlight())
  markNodeStyles()
}

/** Put someone in the spotlight (switching the scene to Spotlight if needed). */
function setMainCharacter(id) {
  if (!spotlightAlive(id) || !activeScene.value) return
  spotPickerOpen.value = false
  store.recordLayoutStep(captureLayoutState(), 'layout')
  const w = workingOf(activeSceneId.value, 'spotlight')
  w.config.mainId = id
  w.positions = {} // a new lead → a fresh arrangement around them
  if (!spotlightActive.value) switchMode('spotlight')
  else layoutSpotlight()
  showWheelFlash('star', tr('graph.spot.takes', { name: kinship.personName(id) }))
}
function onSpotPick(p) {
  if (p?.id) setMainCharacter(p.id)
}

// Titles fade in by closeness after each arrangement lands (the kinship
// reveal clock), the lead first, the outer rings last.
function startSpotlightTitles() {
  if (spotlightTitles.value && !kinLensMap.value) startKinReveal()
}

// The lead was deleted → hand the stage to someone else.
watch(
  () => store.persons.length,
  () => {
    if (spotlightActive.value && spotlightMain.value && !spotlightAlive(spotlightMain.value)) {
      layoutSpotlight()
    }
  }
)
watch(spotlightTitles, () => ctx.renderer?.requestRedraw())

/** What the overlay draws for Spotlight (null when it's not the layout). */
function spotlightOverlay() {
  if (!spotlightActive.value || !spotlightMain.value || pathActive.value) return null
  const n = ctx.nodesData.find((x) => x.id === spotlightMain.value)
  if (!n) return null
  return {
    x: n.x,
    y: n.y,
    rings: spotlightRings,
    color: '#f5c542',
    light: store.isLightTheme,
    radius: store.graphSettings.nodeRadius,
    // the lead's DRAWN size (spotlight emphasis) — standing shapes hang the
    // halo and crown off the body, which must match where its name sits
    drawnRadius: nodeVisual(n).radius
  }
}

// ── Fan (the genealogy fan chart) ───────────────────────────────────────────
// One person at the hub, ancestors on arcs — paternal left, maternal right —
// descendants fanned below, everyone else on the gallery orbits. The state,
// the unfolding entrance and the overlay feed live in graph/useFanMode.js
// (math: graph/fanLayout.ts, plate: webgl/fanGuidesDraw.js).
const {
  fanMain,
  fanPickerOpen,
  fanActive,
  fanCfg,
  fanShowsDescendants,
  enterFanMode,
  layoutFan,
  setFanCentre,
  setFanConfig,
  fanOverlay,
  fanNodeStyle,
  fanLinkDim,
  fanQuietLabel,
  fanHover,
  fanClick
} = useFanMode({
  store,
  ctx,
  kinship,
  tr,
  workingOf,
  activeSceneId,
  activeScene,
  currentMode,
  areaSize,
  animate: animateToPositionsWithReset,
  cancelAnimation,
  hasSnapshot,
  snapshotMode,
  reapplyDrag,
  markNodeStyles,
  markLinkStyles,
  captureLayoutState,
  switchMode,
  flash: (icon, msg) => showWheelFlash(icon, msg),
  removeYearLine: () => removeCurrentYearLine(ctx),
  spotlightMainId: spotlightMain,
  pathActive,
  reducedMotion: prefersReducedMotion
})

// ── The chronicle on the Birth layout ───────────────────────────────────────
// Birth's vertical axis is time, so eras band it and events mark it — mapped
// through the same year→y the year guides use (guideLines yearGuideCtx).
const graphChronicle = computed(() => chronicleViewModel(store.eras, store.events))
watch(graphChronicle, () => ctx.requestRedraw?.())
const chronOpen = ref(false)

/** Centre a year on screen — via the Birth layout, whose y axis is time. */
function graphJumpToYear(year) {
  if (year == null || !Number.isFinite(year)) return
  if (currentMode.value !== 'age') {
    switchMode('age')
    setTimeout(() => graphJumpToYear(year), 700) // after the type transition lands
    return
  }
  const info = ctx.yearGuideCtx
  const el = ctx.containerRef
  if (!info || !el || !ctx.zoomBehavior) return
  const span = info.maxYear - info.minYear || 1
  const wy = info.padding + ((year - info.minYear) / span) * info.usableHeight
  const k = ctx.transform.k
  const sy = ctx.transform.sy ?? 1
  const next = d3.zoomIdentity
    .translate(ctx.transform.x, el.clientHeight / 2 - wy * sy * k)
    .scale(k)
  ctx.zoomSelection
    .transition()
    .duration(480)
    .ease(d3.easeCubicInOut)
    .call(ctx.zoomBehavior.transform, next)
}
function birthChronicle() {
  const info = ctx.yearGuideCtx
  if (currentMode.value !== 'age' || !info) return null
  if (!store.eras.length && !store.events.length) return null
  const span = info.maxYear - info.minYear || 1
  return {
    ...graphChronicle.value,
    light: store.isLightTheme,
    yOf: (year) => info.padding + ((year - info.minYear) / span) * info.usableHeight
  }
}

// ── Refresh layout ──────────────────────────────────────────────────────────
// Re-runs the family-tree layout algorithm on the current data and animates the
// nodes into the fresh arrangement. Mode-aware: Generation rebuilds its rows,
// Age keeps the year axis and only re-orders horizontally, Auto uses the
// arrangement as a seed and lets the simulation relax from it.
const refreshSpinning = ref(false)
let refreshSpinTimer = null

function refreshLayout() {
  if (!ctx.nodesData.length || !ctx.containerRef) return
  store.recordLayoutStep(captureLayoutState(), 'layout')
  cancelAnimation()
  ctx.simulation.stop()
  refreshSpinning.value = true
  if (refreshSpinTimer) clearTimeout(refreshSpinTimer)
  refreshSpinTimer = setTimeout(() => {
    refreshSpinning.value = false
    refreshSpinTimer = null
  }, 700)

  const { width, height } = areaSize(ctx.containerRef)
  const mode = currentMode.value
  if (mode === 'spotlight') {
    layoutSpotlight()
    return
  }
  if (mode === 'fan') {
    layoutFan()
    return
  }
  const genInfo = computeGenLayout(
    ctx.nodesData,
    store.relationships,
    width,
    height,
    store.relTypeRoles,
    { nodeRadius: store.graphSettings.nodeRadius }
  )

  // With people selected only they move: the fresh layout is laid over the
  // current picture and the selection glides to its spots in it.
  const scope = scopeOf(selIds.value)
  if (scope) {
    let fresh = genInfo.targets
    if (mode === 'age') {
      const ageInfo = computeAgeYPositions(ctx.nodesData, height)
      fresh = {}
      ctx.nodesData.forEach((n) => {
        fresh[n.id] = { x: genInfo.targets[n.id]?.x ?? n.x, y: ageInfo.yMap[n.id] }
      })
    }
    const targets = scopedRefreshTargets(livePositions(), fresh, scope, arrangeIndex(), {
      // Birth's year axis and Generation's rows are absolute — keep their y.
      alignY: mode !== 'age' && mode !== 'generation'
    })
    animateToPositionsWithReset(targets, settleArranged(mode), ARRANGE_MOTION())
    return
  }

  if (mode === 'age') {
    const ageInfo = computeAgeYPositions(ctx.nodesData, height)
    const targets = {}
    ctx.nodesData.forEach((n) => {
      targets[n.id] = { x: genInfo.targets[n.id]?.x ?? n.x, y: ageInfo.yMap[n.id] }
    })
    animateToPositionsWithReset(
      targets,
      () => {
        ctx.nodesData.forEach((n) => {
          n.fx = n.x
          n.fy = ageInfo.yMap[n.id]
        })
        snapshotMode('age')
        reapplyDrag()
      },
      MOTION.age()
    )
  } else if (mode === 'generation') {
    removeGenPreview(ctx)
    ctx.genRowYValues = genInfo.genLabels.map((g) => g.y)
    ctx.genRowSpacing = genInfo.rowHeight || 140
    drawGenGuides(ctx, genInfo)
    animateToPositionsWithReset(
      genInfo.targets,
      () => {
        ctx.nodesData.forEach((n) => {
          n.fx = n.x
          n.fy = n.y
        })
        snapshotGenMode()
        reapplyDrag()
      },
      MOTION.generation()
    )
  } else if (mode === 'auto') {
    animateToPositionsWithReset(
      genInfo.targets,
      () => {
        ctx.nodesData.forEach((n) => {
          n.fx = null
          n.fy = null
          n.vx = 0
          n.vy = 0
        })
        ctx.simulation.alpha(0.12).restart()
        reapplyDrag()
      },
      MOTION.auto()
    )
  } else {
    animateToPositionsWithReset(
      genInfo.targets,
      () => {
        ctx.nodesData.forEach((n) => {
          n.fx = n.x
          n.fy = n.y
        })
        snapshotMode('custom')
        reapplyDrag()
      },
      MOTION.custom()
    )
  }
}

// ── Arrange: siblings by age, couples together ─────────────────────────────
// Two tidy-ups beside Refresh (pure math in graph/arrangeFamily.ts). They move
// x only where the layout owns y (Generation rows, Birth's year axis), keep the
// camera, and like Refresh are one undoable arrangement step. With people
// selected only they (and, for siblings, a selected parent's children) move.
const selIds = computed(() =>
  store.selectedPersonIds.length
    ? store.selectedPersonIds
    : store.selectedPersonId
      ? [store.selectedPersonId]
      : []
)
// Spotlight's rings and the 3D space have no left/right to arrange.
const canArrange = computed(
  () => !spaceActive.value && currentMode.value !== 'spotlight' && currentMode.value !== 'fan'
)
const refreshTitle = computed(() =>
  selIds.value.length && canArrange.value
    ? t('arrange.refreshSel', { n: selIds.value.length })
    : t('graph.ctrl.refreshTitle')
)
const ARRANGE_MOTION = () => ({ ease: d3.easeCubicInOut, duration: 380, keepCamera: true })

function arrangeIndex() {
  return familyIndex(ctx.nodesData, store.relationships, store.relTypeRoles)
}
function livePositions() {
  return new Map(ctx.nodesData.map((n) => [n.id, { x: n.x, y: n.y }]))
}
/** The tree layout's gaps, grown with the node size, so an arranged row packs
 *  like a refreshed one. Birth keeps y (it is the birth year). */
function arrangeOptions() {
  const r = store.graphSettings.nodeRadius ?? BASE_NODE_RADIUS
  const s = Math.max(1, r / BASE_NODE_RADIUS)
  return {
    spouseGap: SPOUSE_GAP * s,
    siblingGap: NODE_GAP * s,
    familyGap: (NODE_GAP + FAMILY_GAP) * s,
    reach: SPOUSE_GAP * s * 2.5,
    keepY: currentMode.value === 'age'
  }
}
/** After an arrange / scoped refresh lands: pin and save like the type's own
 *  layout does (Organic hands the nodes back to the simulation). */
function settleArranged(mode, pinIds = null) {
  return () => {
    if (mode === 'auto') {
      // `pinIds` (pins held before the arrangement + an anomaly gather's
      // people) stay pinned where they landed, or the forces would pull a
      // formation of linked people straight back apart.
      if (pinIds === ctx.arrangePins) ctx.arrangePins = null
      ctx.nodesData.forEach((n) => {
        const pin = pinIds?.has(n.id)
        n.fx = pin ? n.x : null
        n.fy = pin ? n.y : null
        n.vx = 0
        n.vy = 0
      })
      ctx.simulation.alpha(0.08).restart()
      reapplyDrag()
      return
    }
    ctx.nodesData.forEach((n) => {
      n.fx = n.x
      n.fy = n.y
    })
    if (mode === 'generation') snapshotGenMode()
    else snapshotMode()
    reapplyDrag()
  }
}
/** Glide the moved nodes (id → {x, y}) into place as one undo step.
 *  `pin` keeps them pinned there in the Organic layout. */
function applyArrangement(moved, { pin = false, record = true } = {}) {
  if (!moved.size || !ctx.nodesData.length) return
  // record: false = a view lens moving people (tag clusters), not an undo step
  if (record) store.recordLayoutStep(captureLayoutState(), 'arrange')
  // Real pins can only be read while idle (a glide pins every node); a
  // chained arrangement inherits the one still in flight.
  const held = ctx.animTimer
    ? new Set(ctx.arrangePins || [])
    : new Set(ctx.nodesData.filter((n) => n.fx != null).map((n) => n.id))
  if (pin) for (const id of moved.keys()) held.add(id)
  ctx.arrangePins = held
  cancelAnimation()
  ctx.simulation.stop()
  const targets = {}
  ctx.nodesData.forEach((n) => {
    const m = moved.get(n.id)
    targets[n.id] = m ? { x: m.x, y: m.y } : { x: n.x, y: n.y }
  })
  animateToPositionsWithReset(targets, settleArranged(currentMode.value, held), ARRANGE_MOTION())
}
/** The open tag strip's rect in canvas px ([x0, y0, x1, y1]) or null —
 *  measured at most every 300 ms (the overlay asks every frame). */
const tagStripEl = ref(null)
let stripMeasure = { at: -1e9, rect: null }
function stripRect() {
  const now = performance.now()
  if (now - stripMeasure.at < 300) return stripMeasure.rect
  let rect = null
  const el = tagStripEl.value?.$el
  if (el && el.getBoundingClientRect && !store.cleanView && ctx.containerRef) {
    const c = ctx.containerRef.getBoundingClientRect()
    const r = el.getBoundingClientRect()
    if (r.width > 0) rect = [r.left - c.left, r.top - c.top, r.right - c.left, r.bottom - c.top]
  }
  stripMeasure = { at: now, rect }
  return rect
}
/** After a tag-cluster glide (or once Organic has gathered): if the people
 *  (and their membranes + label pills) would leave the screen — or sit under
 *  the open tag strip, whose column counts as occupied — ease the camera to
 *  hold them in what's left. Never zooms in, never on a tilted board (its
 *  homography isn't a plain fit). `moved` = planned spots (else live ones). */
function keepInView(moved = null) {
  const t = ctx.transform
  if (!ctx.containerRef || !ctx.zoomBehavior || !t || t.tl || !ctx.nodesData.length) return
  const sx = t.sx ?? 1,
    sy = t.sy ?? 1
  const e = nodesExtent(moved ? ctx.nodesData.map((n) => moved.get(n.id) || n) : ctx.nodesData)
  if (!e) return
  const { width, height } = areaSize(ctx.containerRef)
  stripMeasure.at = -1e9 // re-measure now (it may have just opened)
  const strip = stripRect()
  // screen margins: membrane + label pill, and the search bar along the top
  const side = 80,
    top = 120
  const left = strip ? Math.max(side, strip[2] + side * 0.6) : side
  const x0 = t.x + t.k * e.minX * sx,
    x1 = t.x + t.k * e.maxX * sx
  const y0 = t.y + t.k * e.minY * sy,
    y1 = t.y + t.k * e.maxY * sy
  if (x0 >= left && y0 >= top && x1 <= width - side && y1 <= height - side) return
  const pad = top / t.k
  const free = Math.max(200, width - (left - side))
  const fit = fitExtent(e.minX * sx, e.minY * sy, e.maxX * sx, e.maxY * sy, free, height, pad, t.k)
  fit.x += width - free
  allowZoomOutTo(fit.k)
  ctx.zoomSelection
    ?.transition()
    .duration(520)
    .ease(d3.easeCubicInOut)
    .call(ctx.zoomBehavior.transform, d3.zoomIdentity.translate(fit.x, fit.y).scale(fit.k))
}
function arrangeSiblings(order) {
  if (!canArrange.value || !ctx.nodesData.length) return
  const index = arrangeIndex()
  const scope = scopeOf(selIds.value)
  if (!siblingClusters(index, scope).length) {
    toast(t('arrange.noSiblings'))
    return
  }
  applyArrangement(arrangeSiblingsXY(livePositions(), index, order, { scope, ...arrangeOptions() }))
}
function arrangeCouples(order) {
  if (!canArrange.value || !ctx.nodesData.length) return
  const index = arrangeIndex()
  const scope = scopeOf(selIds.value)
  if (!couplePairs(index, scope).length) {
    toast(t('arrange.noCouples'))
    return
  }
  applyArrangement(arrangeCouplesXY(livePositions(), index, order, { scope, ...arrangeOptions() }))
}

// ── Emphasis ────────────────────────────────────────────────────────────────
// Lineage emphasis (paternal/maternal) only affects links + arrowheads, all computed in
// linkVisual(); switching it just re-syncs link styles and repaints.
function applyEmphasis() {
  markLinkStyles()
}

function cycleEmphasis(which) {
  // Clicking the same state again = no-op
  if (activeEmphasis.value === which) return
  activeEmphasis.value = which
  const w = workingOf(activeSceneId.value)
  if (w) w.config.emphasis = which
  applyEmphasis()
}

// ── Zoom / search ───────────────────────────────────────────────────────────
// These call the zoom behaviour on the overlay selection, so the 'zoom' handler drives the
// camera transform for us (with d3's transition for smooth zoom buttons / fit / reset).
function zoomIn() {
  cameraTouched = true // the camera is the user's now: no auto-fit
  ctx.zoomSelection?.transition().duration(300).call(ctx.zoomBehavior.scaleBy, 1.3)
}
// Directional (per-axis) zoom buttons — the button twin of hold-X/Z + scroll.
// Tweens sx/sy about the viewport centre; each frame re-emits the pan through
// d3 so its internal transform stays in sync (the zoom handler preserves sx/sy).
let stretchTween = null
function stretchBy(axis, factor) {
  if (spaceActive.value || !overlayEl.value || !ctx.zoomSelection) return
  const rect = overlayEl.value.getBoundingClientRect()
  const anchor = axis === 'x' ? rect.width / 2 : rect.height / 2
  const t = ctx.transform
  const cur = (axis === 'x' ? t.sx : t.sy) ?? 1
  const target = Math.min(STRETCH_MAX, Math.max(STRETCH_MIN, cur * factor))
  if (Math.abs(target - cur) < 1e-4) return
  const pan0 = axis === 'x' ? t.x : t.y
  if (stretchTween) stretchTween.stop()
  const timer = d3.timer((el) => {
    const p = Math.min(1, d3.easeCubicOut(el / 260))
    const ns = cur + (target - cur) * p
    const pan = anchor - (anchor - pan0) * (ns / cur)
    let x = ctx.transform.x,
      y = ctx.transform.y
    if (axis === 'x') {
      ctx.transform.sx = ns
      x = pan
    } else {
      ctx.transform.sy = ns
      y = pan
    }
    ctx.zoomSelection
      ?.interrupt()
      .call(ctx.zoomBehavior.transform, d3.zoomIdentity.translate(x, y).scale(ctx.transform.k))
    if (p >= 1) {
      timer.stop()
      if (stretchTween === timer) stretchTween = null
    }
  })
  stretchTween = timer
}
function zoomOut() {
  cameraTouched = true // the camera is the user's now: no auto-fit
  ctx.zoomSelection?.transition().duration(300).call(ctx.zoomBehavior.scaleBy, 0.77)
}
function resetZoom() {
  cameraTouched = true // the camera is the user's now: no auto-fit
  // Clear any directional stretch too — the zoom handler preserves whatever
  // sx/sy is on ctx.transform, so reset it before re-emitting the transform.
  ctx.transform.sx = 1
  ctx.transform.sy = 1
  if (!ctx.nodesData.length || !ctx.containerRef) {
    ctx.zoomSelection?.transition().duration(400).call(ctx.zoomBehavior.transform, d3.zoomIdentity)
    return
  }
  const { width, height } = areaSize(ctx.containerRef)
  const { x: cx, y: cy } = centerOf(ctx.nodesData)
  ctx.zoomSelection
    ?.transition()
    .duration(400)
    .call(ctx.zoomBehavior.transform, d3.zoomIdentity.translate(width / 2 - cx, height / 2 - cy))
}
// A fit may need to zoom out past the wheel's floor (0.1): lower the floor to
// it, or the first wheel tick after a fit would snap the view back in.
function allowZoomOutTo(k) {
  if (!ctx.zoomBehavior || !(k > 0)) return
  ctx.zoomBehavior.scaleExtent([Math.min(0.1, k * 0.8), 4])
}
function fitAll() {
  cameraTouched = true
  if (!ctx.nodesData.length || !ctx.containerRef) return
  ctx.transform.sx = 1 // fit the undistorted layout — drop any directional stretch
  ctx.transform.sy = 1
  const { width, height } = areaSize(ctx.containerRef)
  const e = nodesExtent(ctx.nodesData)
  const fit = fitExtent(e.minX, e.minY, e.maxX, e.maxY, width, height, 60, 2)
  allowZoomOutTo(fit.k)
  ctx.zoomSelection
    ?.transition()
    .duration(600)
    .call(ctx.zoomBehavior.transform, d3.zoomIdentity.translate(fit.x, fit.y).scale(fit.k))
}
/** Glide the camera onto the selection: one person with their closest family
 *  (one hop), or a multi-selection as a group. Nothing selected → fit all. */
const hasSelection = computed(() => !!store.selectedPersonId || store.selectedPersonIds.length > 0)
function frameSelection() {
  cameraTouched = true
  const el = ctx.containerRef
  if (!el || !ctx.zoomBehavior) return
  const sel = store.selectedPersonIds.length
    ? store.selectedPersonIds
    : store.selectedPersonId
      ? [store.selectedPersonId]
      : []
  if (!sel.length) return fitAll()
  const want = new Set(sel)
  if (sel.length === 1) {
    const idOf = (e) => (typeof e === 'object' ? e.id : e)
    for (const d of ctx.linksData) {
      if (linkTimeHidden(d)) continue
      const a = idOf(d.source),
        b = idOf(d.target)
      if (a === sel[0]) want.add(b)
      else if (b === sel[0]) want.add(a)
    }
  }
  const nodes = ctx.nodesData.filter((n) => want.has(n.id) && !nodeTimeHidden(n))
  const e = nodesExtent(nodes)
  if (!e) return
  // Fit in render space (the per-axis stretch stays as the user set it).
  const sx = ctx.transform.sx ?? 1,
    sy = ctx.transform.sy ?? 1
  const { width, height } = areaSize(el)
  const fit = fitExtent(e.minX * sx, e.minY * sy, e.maxX * sx, e.maxY * sy, width, height, 90, 1.6)
  allowZoomOutTo(fit.k)
  ctx.zoomSelection
    ?.transition()
    .duration(560)
    .ease(d3.easeCubicInOut)
    .call(ctx.zoomBehavior.transform, d3.zoomIdentity.translate(fit.x, fit.y).scale(fit.k))
}

function highlightSearch() {
  markNodeStyles()
}
// The SearchField's v-model also changes on clear / Esc (no input event).
watch(searchQuery, highlightSearch)

/** A stored icon (name or legacy glyph) when it resolves, else a fallback. */
function iconOr(value, fallback) {
  return value && hasIcon(value) ? value : fallback
}

// ── Lifecycle & watchers ────────────────────────────────────────────────────
// ── Save / restore (scenes are the source of truth) ─────────────────────────
// Flush the live arrangement to disk right now (checkpoint save, project
// switch, exit) — snapshots the current positions and writes every scene's
// working copy without waiting for the autosave debounce.
async function flushLayout() {
  if (persistTimer) {
    clearTimeout(persistTimer)
    persistTimer = null
    pendingPersistId = null
  }
  graph3dRef.value?.writeBack?.() // live 3D arrangement → working copy
  if (ctx.nodesData.length) saveCurrentState()
  for (const sceneId of working.keys()) {
    await persistScene(sceneId)
  }
}

// First entry after data loads: make sure the project has a graph scene, then
// enter the saved active one (restored from settings by the store).
async function initScenes() {
  if (!store.graphScenes.length) {
    await store.ensureScene('graph', 'Scene 1', { type: 'organic', layouts: {} })
  }
  if (!activeSceneId.value || !graphScenes.value.some((s) => s.id === activeSceneId.value)) {
    store.setActiveScene('graph', graphScenes.value[0]?.id ?? null)
  }
  if (activeSceneId.value) enterActiveScene()
  scheduleAutoFit()
}

// ── Fit on open ─────────────────────────────────────────────────────────────
// The camera isn't saved, so a project used to open wherever the last one
// left it — a big tree on an empty patch of canvas. Until the user moves the
// camera themselves, the graph frames the whole arrangement once it lands
// (and again when an organic layout has settled), never zooming in past 1×.
let cameraTouched = false
let autoFitPending = false
let autoFitTimer = null
function scheduleAutoFit(delay = 900) {
  if (cameraTouched) return
  autoFitPending = true
  clearTimeout(autoFitTimer)
  autoFitTimer = setTimeout(runAutoFit, delay)
}
function runAutoFit() {
  autoFitTimer = null
  if (cameraTouched || !autoFitPending) return
  // Hidden / 3D / empty: stay pending — showing the graph retries.
  if (!graphShown.value || spaceActive.value || !ctx.nodesData.length || !ctx.containerRef) return
  const { width, height } = areaSize(ctx.containerRef)
  const e = nodesExtent(ctx.nodesData)
  if (!width || !height || !e) return
  const sx = ctx.transform.sx ?? 1,
    sy = ctx.transform.sy ?? 1
  const fit = fitExtent(e.minX * sx, e.minY * sy, e.maxX * sx, e.maxY * sy, width, height, 60, 1)
  allowZoomOutTo(fit.k)
  ctx.zoomSelection
    ?.transition()
    .duration(650)
    .ease(d3.easeCubicInOut)
    .call(ctx.zoomBehavior.transform, d3.zoomIdentity.translate(fit.x, fit.y).scale(fit.k))
  // An organic layout still spreading gets a last fit when it settles.
  if (!simLive) autoFitPending = false
}

// After a checkpoint revert the persisted scenes ARE the truth again — drop
// the working copies and re-enter the (re-validated) active scene.
async function reloadScenes() {
  cancelAnimation()
  working.clear()
  reloadTick.value++ // remount an active 3D scene onto the reverted arrangement
  await initScenes()
}

// Capture the whole graph, fit-all, at the requested pixel size (for the image
// export). Returns a fresh canvas or null when there is nothing to draw.
function exportImage({ width, height, light = null }) {
  if (!ctx.renderer || !ctx.nodesData.length) return null
  const ext = nodesExtent(ctx.nodesData)
  // Generous zoom-in cap: a small tree may fill a large poster (everything is
  // drawn resolution-independently, so it stays crisp).
  const maxK = Math.max(2, (2.5 * width) / 1200)
  const fit = fitExtent(ext.minX, ext.minY, ext.maxX, ext.maxY, width, height, 80, maxK)
  const t =
    ctx.transform.tl || ctx.transform.yw
      ? { ...fit, tl: ctx.transform.tl, yw: ctx.transform.yw, vw: width, vh: height }
      : fit
  // A Surface's carving travels into the picture (its ground is painted by
  // the export compositor, exportCompose.ts).
  const gs = store.graphSettings
  const sf = resolveSurface(gs.backdrop, light == null ? store.isLightTheme : light)
  const carve = sf
    ? reliefFilter(
        sf.def.tones[sf.variant].relief,
        gs.backdropRelief,
        Math.min(width, height) / 1100
      )
    : 'none'
  const scene = ctx.renderer.exportFrame({
    width,
    height,
    transform: t,
    light,
    carve,
    // Edit handles are UI, never part of the picture.
    overlayOpts: {
      ...ctx.renderer.hooks.overlayOpts(),
      curveHandles: null,
      linkShape: null,
      peek: null,
      lanes: null
    }
  })
  // The scene's background picture lies under it (exportCompose draws it).
  const under = scene && bgCtl.paintExport(width, height, t)
  if (under) scene.underlay = under
  return scene
}

defineExpose({ flushLayout, reloadScenes, exportImage })

let scenesInitialized = false

// ── Perspective tilt — the 3D view of the 2D layouts ─────────────────────────
// The board (links, guides, the ground grid) tilts away like a table seen from
// above while every node stands upright on it, shrinking with distance — the
// same arrangement, now with depth. The tilt rides on the camera transform
// (tl / vw / vh), so every worldToScreen / screenToWorld (overlay, picking,
// dragging) follows it; the renderer folds it into the projection matrix.
// Toggle: the bottom-bar button or T. Alt-drag up/down sets the angle by hand.
const TILT_MAX_DEG = Math.round((TILT_MAX * 180) / Math.PI)
const tiltOn = computed(() => !!store.graphSettings.viewTilt && !spaceActive.value)
const tiltAngleDeg = () =>
  Math.min(TILT_MAX_DEG, Math.max(8, Number(store.graphSettings.tiltAngle) || 48))
const tiltYawDeg = () => Number(store.graphSettings.tiltYaw) || 0
const tiltActive = () => !!(ctx.transform.tl || ctx.transform.yw)
let tiltRaf = 0
let tiltDrag = null // { x0, y0, a0, w0, angle, yaw } while Alt-dragging

const DEG = Math.PI / 180
// Wrap degrees into (-180, 180].
const wrapDeg = (d) => ((((d + 180) % 360) + 360) % 360) - 180

function setViewTilt(tl, yw = ctx.transform.yw || 0) {
  const el = containerEl.value
  ctx.transform = {
    ...ctx.transform,
    tl,
    yw,
    vw: el?.clientWidth || ctx.transform.vw || 1,
    vh: el?.clientHeight || ctx.transform.vh || 1
  }
  ctx.renderer?.setCamera(ctx.transform)
  minimapRef.value?.redraw()
}

function prefersReducedMotion() {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches
  } catch {
    return false
  }
}

// Glide tilt AND turn to their targets (ease-out with a whisper of overshoot,
// ~0.7s). The turn takes the short way round.
function animateTilt() {
  cancelAnimationFrame(tiltRaf)
  if (!ctx.renderer) return
  const on = tiltOn.value
  const toT = on ? tiltAngleDeg() * DEG : 0
  const fromT = ctx.transform.tl || 0
  const fromY = ctx.transform.yw || 0
  const toY = fromY + wrapDeg((on ? tiltYawDeg() : 0) - fromY / DEG) * DEG
  if ((Math.abs(toT - fromT) < 1e-4 && Math.abs(toY - fromY) < 1e-4) || prefersReducedMotion()) {
    setViewTilt(toT, toY)
    return
  }
  const t0 = performance.now()
  const dur = 720
  const step = (now) => {
    const k = Math.min(1, (now - t0) / dur)
    const c = 1.2 // easeOutBack, gentle
    const e = 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2)
    setViewTilt(Math.max(0, fromT + (toT - fromT) * e), fromY + (toY - fromY) * e)
    if (k < 1) tiltRaf = requestAnimationFrame(step)
  }
  tiltRaf = requestAnimationFrame(step)
}
watch(tiltOn, animateTilt)
watch(
  () => [store.graphSettings.tiltAngle, store.graphSettings.tiltYaw],
  () => {
    if (tiltOn.value && !tiltDrag) animateTilt()
  }
)

function toggleTilt() {
  if (spaceActive.value) return
  store.updateGraphSetting('viewTilt', !store.graphSettings.viewTilt)
}

// Turn the board by `deg` (Q / E). Turning a flat view tilts it first.
function turnTilt(deg) {
  if (spaceActive.value) return
  const yaw = Math.round(wrapDeg(tiltYawDeg() + deg))
  if (store.graphSettings.viewTilt) store.updateGraphSetting('tiltYaw', yaw)
  else store.applyGraphSettings({ viewTilt: true, tiltYaw: yaw })
}

// Alt-drag: up/down tilts, left/right turns — the board follows the hand.
function beginTiltDrag(e) {
  e.preventDefault()
  cancelAnimationFrame(tiltRaf)
  const a = (ctx.transform.tl || 0) / DEG
  const w = (ctx.transform.yw || 0) / DEG
  tiltDrag = { x0: e.clientX, y0: e.clientY, a0: a, w0: w, angle: a, yaw: w }
}
function moveTiltDrag(e) {
  const a = Math.min(TILT_MAX_DEG, Math.max(0, tiltDrag.a0 + (tiltDrag.y0 - e.clientY) * 0.32))
  const w = tiltDrag.w0 - (e.clientX - tiltDrag.x0) * 0.4
  tiltDrag.angle = a
  tiltDrag.yaw = w
  setViewTilt(a * DEG, w * DEG)
}
function endTiltDrag() {
  const { angle: a, yaw } = tiltDrag
  tiltDrag = null
  const w = Math.round(wrapDeg(yaw))
  // Nearly flat snaps flat (and switches the view off, keeping the turn for
  // next time); otherwise keep both by hand.
  if (a < 6) {
    store.applyGraphSettings({ viewTilt: false, tiltYaw: w })
    animateTilt()
  } else store.applyGraphSettings({ viewTilt: true, tiltAngle: Math.round(a), tiltYaw: w })
}

// ── Exact pan / zoom under the tilt ─────────────────────────────────────────
// d3.zoom works on the flat picture, so tilted it would slide the ground out
// from under the cursor (and turned, pan sideways). These solve the camera
// translate so the grabbed / hovered ground point stays exactly under it.
function applyFlatCamera(tx, ty, k) {
  ctx.zoomSelection
    ?.interrupt()
    .call(ctx.zoomBehavior.transform, d3.zoomIdentity.translate(tx, ty).scale(k))
}
function panTiltedTo(w, clientX, clientY) {
  const r = overlayEl.value.getBoundingClientRect()
  const p = translateToPin(w.x, w.y, clientX - r.left, clientY - r.top, ctx.transform)
  applyFlatCamera(p.x, p.y, ctx.transform.k)
}
function onTiltWheel(e) {
  if (!tiltActive() || stretchArmed() || spaceActive.value) return
  if (isTypingTarget(document.activeElement)) return
  e.preventDefault()
  const r = overlayEl.value.getBoundingClientRect()
  const mx = e.clientX - r.left,
    my = e.clientY - r.top
  // d3.zoom's default wheel curve, so the feel matches the flat view.
  const delta =
    -e.deltaY * (e.deltaMode === 1 ? 0.05 : e.deltaMode ? 1 : 0.002) * (e.ctrlKey ? 10 : 1)
  const k = Math.min(4, Math.max(0.1, ctx.transform.k * Math.pow(2, delta)))
  const w = screenToWorld(mx, my, ctx.transform)
  const p = translateToPin(w.x, w.y, mx, my, ctx.transform, k)
  applyFlatCamera(p.x, p.y, k)
}

function onTiltKey(e) {
  if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return
  const k = e.key.toLowerCase()
  if (k !== 't' && k !== 'q' && k !== 'e' && k !== 'l') return
  if (!singleKeyAllowed(e)) return // bare-letter shortcut (WCAG 2.1.4)
  if (store.activeView !== 'graph' || store.modalOpen || store.formOpen) return
  if (isTypingTarget(e.target) || isTypingTarget(document.activeElement)) return
  if (k === 'l') toggleLanes()
  else if (k === 't') toggleTilt()
  else turnTilt(k === 'q' ? 30 : -30)
}

// ── Generations: newcomers land ON a row ────────────────────────────────────
// People created outside the canvas (person form, Directory, Sheet, import)
// arrive through updateGraph() next to a relative with a little jitter. In
// Generations that left them hovering between rows. Put each on the row its
// relationship implies — a child one row below its parent, a parent one row
// above, a partner or sibling on the same row — opening a new row when the
// tree grows past its first or last generation.
// The person form creates the person FIRST and links them a moment later, so a
// newcomer often has no relatives yet when it lands: it takes the nearest row
// and is remembered here, then re-anchored when its first relationship arrives.
const looseNewcomers = new Set()

function placeNewcomersOnRows(newIds) {
  if (currentMode.value !== 'generation' || !ctx.genRowYValues.length || !newIds.length) return
  finishAnimation() // relatives must be on their rows before anyone joins them
  const byId = new Map(ctx.nodesData.map((n) => [n.id, n]))
  const roles = store.relTypeRoles
  const step = ctx.genRowSpacing || 140
  const placed = new Set()
  // Relatives first: a newcomer related to another newcomer waits for it.
  const queue = [...newIds]
  for (let guard = 0; queue.length && guard < newIds.length * 3; guard++) {
    const id = queue.shift()
    const n = byId.get(id)
    if (!n) continue
    let want = null
    let anchorX = null
    for (const r of store.relationships) {
      if (r.person_a_id !== id && r.person_b_id !== id) continue
      const otherId = r.person_a_id === id ? r.person_b_id : r.person_a_id
      const o = byId.get(otherId)
      if (!o || (newIds.includes(otherId) && !placed.has(otherId))) continue
      const role = roles?.get?.(r.type) ?? (r.type === 'spouse' ? 'horizontal' : 'vertical')
      if (role === 'vertical') want = o.y + (r.person_b_id === id ? step : -step)
      else if (role === 'horizontal') want = o.y
      else continue
      anchorX = o.x
      break
    }
    if (want == null && queue.some((q) => q !== id) && guard < newIds.length) {
      queue.push(id) // its relative is still waiting — try again after it
      continue
    }
    let y = want ?? n.y
    // Past the first / last row → open a new one; otherwise the nearest row.
    const opened = getNewGenY(y, ctx)
    if (
      opened !== null &&
      (y < Math.min(...ctx.genRowYValues) || y > Math.max(...ctx.genRowYValues))
    ) {
      ctx.genRowYValues.push(opened)
      ctx.genRowYValues.sort((a, b) => a - b)
      y = opened
    } else y = nearestGenRowY(y, ctx)
    // Take the nearest free spot on that row beside the relative (0, +d, -d,
    // +2d …) so new siblings never stack on top of each other.
    const gap = (store.graphSettings.nodeRadius || 22) * 3.4
    const cx = anchorX ?? n.x
    const taken = (x) =>
      ctx.nodesData.some((m) => m !== n && Math.abs(m.y - y) < 1 && Math.abs(m.x - x) < gap * 0.9)
    for (let i = 0; i < 60; i++) {
      const x = cx + (i === 0 ? 0 : Math.ceil(i / 2) * gap * (i % 2 ? 1 : -1))
      if (!taken(x)) {
        n.x = x
        break
      }
    }
    if (want == null) looseNewcomers.add(id)
    else looseNewcomers.delete(id)
    n.y = y
    n.fx = n.x
    n.fy = y
    placed.add(id)
  }
  ticked()
  cleanupEmptyGenRows(ctx, snapshotGenMode, ticked)
}

// Delete / Backspace removes the selected break point (Shape mode, or the
// handles of a selected shaped line).
function onShapeKey(e) {
  if (store.activeView !== 'graph' || store.modalOpen || store.formOpen) return
  if (isTypingTarget(e.target) || isTypingTarget(document.activeElement)) return
  if (e.defaultPrevented || !singleKeyAllowed(e)) return
  shapeEditor.keyDown(e)
}

// Esc peels back one layer at a time: wheel layers → trace → selected bond →
// selected people. Overlays (modal/form) own Esc while they're up.
function onGlobalKeydown(e) {
  if (e.key !== 'Escape') return
  if (store.activeView !== 'graph') return // other views peel their own layers
  if (store.modalOpen || store.formOpen) return
  if (quizOpen.value) {
    quizOpen.value = false
    return
  }
  if (wheelConfigOpen.value) {
    wheelConfigOpen.value = false
  } else if (wheelOpen.value) {
    cancelWheel()
  } else if (nameBubble.value) {
    commitNameBubble(false)
  } else if (linkAnchorId.value || deleteArm.value) {
    linkAnchorId.value = null
    deleteArm.value = null
    markNodeStyles()
    markLinkStyles()
  } else if (editMode.value) {
    exitEditMode()
  } else if (marqueeRaw) {
    marqueeRaw = null
    marquee.value = null
  } else if (pathInfo.value || pathAnchor.value) clearPath()
  else if (kinLensOn.value) kinLensOn.value = false
  else if (store.relPopup) store.relPopup = null
  else if (store.marqueeActive || store.selectedRelationshipIds.length) store.clearGraphSelection()
  else if (store.selectedPersonIds.length) store.selectPerson(null, { modal: false })
}

// ── Keyboard model (WCAG 2.1.1 / 2.1.4 / 2.5.7) ──────────────────────────────
// With the canvas focused (role=application): arrows pan (Shift = bigger),
// Ctrl+arrow jumps to the nearest person that way, Alt+arrow nudges the
// selected people (Shift = bigger), [ / ] or PageUp / PageDown walk everyone in
// reading order (Shift = move the cursor without selecting), + / - / 0 / Home
// zoom in / out / fit, Enter opens the profile, Space toggles the person in the
// selection (in an edit mode, Enter / Space is the mode's click on that person).
// Esc is the global handler's. Bare-character keys honour singleKeyAllowed().
// Pure math lives in graph/graphKeyNav.ts.
let kbCursorId = null // the person the keyboard is "on" (a hover ring, selection follows)
let lastKbAnnounceAt = 0
let nudgeTimer = null

const liveNodes = () => ctx.nodesData.filter((n) => !nodeTimeHidden(n))
const kbNode = (id) => (id ? ctx.nodesData.find((n) => n.id === id) || null : null)
function kbCurrentId() {
  const id = kbCursorId || store.selectedPersonId
  return kbNode(id) ? id : null
}

function kbAnnounce(msg) {
  lastKbAnnounceAt = performance.now()
  announce(msg)
}

/** Pan so a person is comfortably on screen (centres them only when they're not). */
function revealNode(n) {
  const el = overlayEl.value
  if (!n || !el || !ctx.zoomBehavior || !ctx.zoomSelection) return
  const t = ctx.transform
  const s = worldToScreen(n.x, n.y, t)
  const d = revealDelta(s.x, s.y, el.clientWidth, el.clientHeight)
  if (!d) return
  if (tiltActive()) {
    const p = translateToPin(n.x, n.y, el.clientWidth / 2, el.clientHeight / 2, t)
    applyFlatCamera(p.x, p.y, t.k)
    return
  }
  const k = t.k || 1
  ctx.zoomSelection
    .transition()
    .duration(prefersReducedMotion() ? 0 : 250)
    .call(ctx.zoomBehavior.translateBy, d.dx / k, d.dy / k)
}

function goToNode(id, select) {
  const n = kbNode(id)
  if (!n) return
  kbCursorId = id
  hoverId = id // the hover ring doubles as the keyboard cursor
  markNodeStyles()
  if (select) {
    store.relPopup = null
    store.selectPerson(id, { modal: false })
  }
  revealNode(n)
  const order = readingOrder(liveNodes())
  kbAnnounce(
    tr('a11y.graph.focusNode', {
      name: personName(id),
      index: order.indexOf(id) + 1,
      total: order.length
    })
  )
}

function stepCursor(step, selectIt) {
  const order = readingOrder(liveNodes())
  const id = cycleId(order, kbCurrentId(), step)
  if (!id) {
    kbAnnounce(tr('a11y.graph.noPeople'))
    return
  }
  goToNode(id, selectIt)
}

function jumpDirection(dir) {
  cameraTouched = true // the camera is the user's now: no auto-fit
  const from = kbCurrentId()
  if (!from) return stepCursor(1, true)
  const id = nearestInDirection(liveNodes(), from, dir)
  if (!id) {
    kbAnnounce(tr('a11y.graph.nobodyThatWay'))
    return
  }
  goToNode(id, true)
}

function panByKey(dir, big) {
  cameraTouched = true // the camera is the user's now: no auto-fit
  const { dx, dy } = panDelta(dir, big)
  const t = ctx.transform
  applyFlatCamera(t.x + dx, t.y + dy, t.k)
}

/** Alt+arrow: the single-pointer, no-drag way to move the selected people. */
function nudgeSelected(dir, big) {
  if (store.lockNodes) {
    kbAnnounce(tr('a11y.graph.locked'))
    return
  }
  const ids = store.selectedPersonIds.length
    ? store.selectedPersonIds
    : kbCurrentId()
      ? [kbCurrentId()]
      : []
  const nodes = ids.map(kbNode).filter((n) => n && !nodeTimeHidden(n))
  if (!nodes.length) {
    kbAnnounce(tr('a11y.graph.nothingSelected'))
    return
  }
  finishAnimation()
  const m = currentMode.value
  const before = captureLayoutState()
  let { dx, dy } = nudgeDelta(dir, big)
  // Generations: a vertical nudge hops a whole row (a few pixels would just snap back).
  if (m === 'generation' && dy) dy = Math.sign(dy) * (ctx.genRowSpacing || 140)
  const pinned = new Set(nodes.filter((n) => n.fx != null).map((n) => n.id))
  for (const n of nodes) {
    holdNode(n, m)
    moveNodeTo(n, n.x + dx, n.y + dy, m)
  }
  if (m === 'auto') {
    // Organic: pin where they were put, let the rest relax around them, then
    // let go (unless they were already pinned) — like the end of a drag.
    ctx.simulation.alpha(0.25).restart()
    if (nudgeTimer) clearTimeout(nudgeTimer)
    nudgeTimer = setTimeout(() => {
      nudgeTimer = null
      for (const n of nodes) {
        if (pinned.has(n.id)) continue
        n.fx = null
        n.fy = null
      }
    }, 350)
  } else if (m === 'custom' || m === 'spotlight' || m === 'fan') {
    ticked()
    snapshotMode('custom')
  } else if (m === 'age') {
    ticked()
    snapshotMode('age')
  } else if (m === 'generation') {
    for (const n of nodes) {
      const ty = resolveGenTarget(n.y, ctx)
      n.fx = n.x
      n.fy = ty
      n.y = ty
    }
    ticked()
    cleanupEmptyGenRows(ctx, snapshotGenMode, ticked)
  }
  ctx.renderer?.invalidatePicker()
  if (before) store.recordLayoutStep(before, 'move')
  revealNode(nodes[nodes.length - 1])
  kbAnnounce(
    nodes.length > 1
      ? tr('a11y.graph.movedMany', { count: nodes.length })
      : tr('a11y.graph.moved', { name: personName(nodes[0].id) })
  )
}

/** Enter / Space while an edit mode is live: the mode's "click" on the cursor person. */
function kbModeClick() {
  if (retimeOn.value) return false
  const n = kbNode(kbCurrentId())
  const el = overlayEl.value
  if (!n && editMode.value.kind !== 'add') return false
  const w = n
    ? { x: n.x, y: n.y }
    : screenToWorld(el.clientWidth / 2, el.clientHeight / 2, ctx.transform)
  handleModeClick(w, n)
  return true
}

function onCanvasBlur() {
  // The keyboard cursor's ring goes with the focus.
  if (kbCursorId && hoverId === kbCursorId) {
    hoverId = null
    markNodeStyles()
  }
  kbCursorId = null
}

function onCanvasKeydown(e) {
  if (e.defaultPrevented || e.target !== overlayEl.value) return
  if (wheelOpen.value || nameBubble.value) return
  if (e.key === 'Tab' || e.key === 'Escape') return // never ours: focus moves on / global peel-back
  const dir = dirOfKey(e.key)
  if (dir && singleKeyAllowed(e) && shapeEditor.keyDown(e)) return // nudge a break point
  if (dir) {
    if (e.metaKey) return
    e.preventDefault()
    e.stopPropagation()
    if (e.altKey && !e.ctrlKey) nudgeSelected(dir, e.shiftKey)
    else if (e.ctrlKey && !e.altKey) jumpDirection(dir)
    else panByKey(dir, e.shiftKey)
    return
  }
  const plain = !e.ctrlKey && !e.metaKey && !e.altKey
  let handled = true
  switch (e.key) {
    case 'Enter': {
      if (!plain) return
      if (editMode.value) {
        if (!kbModeClick()) handled = false
        break
      }
      const id = kbCurrentId()
      if (!id) {
        handled = false
        break
      }
      store.relPopup = null
      store.selectPerson(id) // the profile card, like a double-click
      break
    }
    case ' ': {
      if (!plain) return
      if (editMode.value) {
        if (!kbModeClick()) handled = false
        break
      }
      const id = kbCurrentId()
      if (!id) {
        handled = false
        break
      }
      store.relPopup = null
      const was = store.selectedPersonIds.includes(id)
      store.toggleSelectPerson(id)
      kbCursorId = id
      kbAnnounce(
        tr(was ? 'a11y.graph.deselected' : 'a11y.graph.selectedAdd', { name: personName(id) })
      )
      break
    }
    case 'PageDown':
      stepCursor(1, !e.shiftKey)
      break
    case 'PageUp':
      stepCursor(-1, !e.shiftKey)
      break
    case 'Home':
      if (!plain) return
      fitAll()
      break
    case 'f':
    case 'F':
      if (!plain || !singleKeyAllowed(e)) return
      frameSelection()
      break
    case ']':
    case '[':
      // Brackets need AltGr on many layouts (Ctrl+Alt) — accept any modifiers.
      if (!singleKeyAllowed(e)) return
      stepCursor(e.key === ']' ? 1 : -1, !e.shiftKey)
      break
    case '+':
    case '=':
    case '-':
    case '_':
    case '0':
      if (e.ctrlKey || e.metaKey || e.altKey) return // browser / Electron zoom keeps those
      if (!singleKeyAllowed(e)) return
      if (e.key === '+' || e.key === '=') zoomIn()
      else if (e.key === '0') fitAll()
      else zoomOut()
      break
    default:
      return
  }
  if (handled) {
    e.preventDefault()
    e.stopPropagation()
  }
}

// Mouse/touch selections are spoken too (keyboard moves announce themselves).
watch(
  () => store.selectedPersonId,
  (id) => {
    if (!id || performance.now() - lastKbAnnounceAt < 300) return
    if (store.selectedPersonIds.length > 1) return
    announce(tr('a11y.graph.selected', { name: personName(id) }))
  }
)

// ── Text alternative (CanvasAlt) ────────────────────────────────────────────
const altModel = computed(() =>
  spaceActive.value
    ? { rows: [], total: 0 }
    : buildAltRows(store.persons, kinship.index.value, kinship.personName, ALT_LIMIT, {
        born: t('a11y.graph.born'),
        died: t('a11y.graph.died')
      })
)
const altSelectionText = computed(() => {
  const ids = store.selectedPersonIds
  if (!ids.length) return t('a11y.graph.altNoSelection')
  return t('a11y.graph.altSelected', { names: ids.slice(0, 12).map(personName).join(', ') })
})
function altRowText(r) {
  const parts = [r.years ? `${r.name} (${r.years})` : r.name]
  if (r.parents.length) parts.push(t('a11y.graph.altParents', { names: r.parents.join(', ') }))
  if (r.spouses.length) parts.push(t('a11y.graph.altPartners', { names: r.spouses.join(', ') }))
  if (r.childCount) parts.push(t('a11y.graph.altChildren', { n: r.childCount }))
  return parts.join('; ')
}
function openDirectoryFromAlt() {
  store.activeView = 'directory'
}

let unregisterLayoutHistory = null
let unregisterBgHistory = null
onMounted(() => {
  unregisterLayoutHistory = store.registerLayoutHistory(restoreLayoutState)
  unregisterBgHistory = store.registerLayoutHistory(bgCtl.restoreStep, 'graph-bg')
  bgCtl.mount()
  initGraph()
  updateGraph()
  // A saved tilt glides in as the graph opens.
  if (tiltOn.value) animateTilt()
  window.addEventListener('keydown', onGlobalKeydown)
  window.addEventListener('keydown', onTiltKey)
  window.addEventListener('keydown', onStretchKeyDown)
  window.addEventListener('keyup', onStretchKeyUp)
  window.addEventListener('keydown', onWheelKeyDown)
  window.addEventListener('keydown', onShapeKey)
  window.addEventListener('keyup', onWheelKeyUp)
  window.addEventListener('blur', clearStretchKeys)
  window.addEventListener('blur', cancelWheel)
})
onUnmounted(() => {
  clearTimeout(autoFitTimer)
  clearTimeout(gsReheatTimer)
  cancelAnimationFrame(gsRaf)
  unregisterLayoutHistory?.()
  unregisterBgHistory?.()
  bgCtl.unmount()
  window.removeEventListener('keydown', onGlobalKeydown)
  window.removeEventListener('keydown', onTiltKey)
  cancelAnimationFrame(tiltRaf)
  window.removeEventListener('keydown', onStretchKeyDown)
  window.removeEventListener('keyup', onStretchKeyUp)
  window.removeEventListener('keydown', onWheelKeyDown)
  window.removeEventListener('keydown', onShapeKey)
  shapeEditor.dispose()
  window.removeEventListener('keyup', onWheelKeyUp)
  window.removeEventListener('blur', clearStretchKeys)
  window.removeEventListener('blur', cancelWheel)
  wheel.dispose()
  if (deleteArmTimer) clearTimeout(deleteArmTimer)
  if (nudgeTimer) clearTimeout(nudgeTimer)
  ctx.simulation?.stop()
  ctx.resizeObserver?.disconnect()
  cancelAnimation()
  if (stretchTween) stretchTween.stop()
  if (refreshSpinTimer) clearTimeout(refreshSpinTimer)
  if (persistTimer) {
    // flush the pending autosave (fire-and-forget — the component is going away)
    clearTimeout(persistTimer)
    persistScene(pendingPersistId)
    persistTimer = null
  }
  cancelGuideTimers(ctx)
  removePointerHandlers()
  ctx.renderer?.dispose()
})

watch(
  [() => store.persons, () => store.relationships],
  async () => {
    updateGraph()
    // Enter the saved active scene once after data first loads
    if (!scenesInitialized && store.persons.length > 0) {
      scenesInitialized = true
      await nextTick()
      await initScenes()
    }
  },
  // Depth 1 = the arrays and which row sits at each index: the store replaces
  // a changed row (never edits it in place), so that catches every edit. A
  // full deep watch walked — and wrapped in proxies — every nested field of
  // every person and bond on each change (~0.3 s of a 2 400-person switch).
  { deep: 1 }
)
watch(
  () => store.selectedPersonId,
  () => {
    markNodeStyles()
    markLinkStyles() // light up / release the selected person's bonds
  }
)
watch(
  () => store.selectedPersonIds,
  () => {
    markNodeStyles()
    markLinkStyles()
  }
)
// A clicked / marquee-selected bond lights up the line itself.
watch([() => store.relPopup, () => store.selectedRelationshipIds], () => markLinkStyles())
// Bezier route: selecting a bond reveals its handles — say how to use them.
watch(
  () => store.relPopup?.rel?.id,
  (id) => {
    curveHot = null
    if (id && curveEditLink()) {
      showWheelFlash('spline', tr('graph.flash.curveHint'))
    }
  }
)
// Time travel: re-sync styles per scrub/playback step, but only while this view
// is actually on screen (it stays mounted, hidden, behind the other views);
// watching activeView too re-syncs on the way back in if time moved meanwhile.
watch(
  [() => tt.gateYear.value, () => tt.gateStartYear.value, () => store.activeView],
  ([, , view]) => {
    if (view !== 'graph' || spaceActive.value) return
    markNodeStyles()
    markLinkStyles()
  }
)
// Auras (tag / trait special effects): restyle nodes (ornament, tint ring) and
// bonds (aura lines) when who-wears-what changes. Watches the computed Map's
// reference, not the data. While the view is hidden the restyle waits, so the
// renderer's ignition plays when the graph comes back on screen.
let aurasStale = false
watch([() => store.auraOf, () => store.activeView], ([auras, view], [prevAuras]) => {
  if (auras !== prevAuras) aurasStale = true
  if (!aurasStale || view !== 'graph') return
  aurasStale = false
  markNodeStyles()
  markLinkStyles()
})
// Labs switched off (or mode dropped below Advanced) while a space scene is
// open: re-enter it as its 2D fallback (Free over the same positions).
watch(
  () => store.caps.space3d,
  (on) => {
    if (!on && activeScene.value?.type === 'space') enterActiveScene()
  }
)
watch(
  () => store.lockNodes,
  () => reapplyDrag()
)
watch(
  () => store.currentDate,
  () => {
    if (!store.currentDate && activeDeceased.value !== 'normal') {
      activeDeceased.value = 'normal'
      applyDeceasedHighlight()
    }
    if (store.graphSettings.showAge) markNodeStyles()
    refreshCurrentYearLine(true)
  }
)
// Canvas words (generation guides, the Now line, Spotlight rings) are
// translated as the overlay draws them — repaint on a language switch.
watch(locale, () => ctx.requestRedraw?.())
watch([() => store.theme, () => store.accent], () => {
  if (!ctx.renderer) return
  ctx.renderer.setTheme(store.isLightTheme, store.theme) // marks node+link dirty + redraws; overlay recolours
  refreshCurrentYearLine(false)
})
let lastForceKey = ''
let lastLinkDist = null
let gsRaf = 0
let gsReheatTimer = null
let gsReheatAlpha = 0
let lastShapeKey = ''
let prevGs = null
// Settings only the overlay's names read, and ones only nodeVisual reads: a
// change confined to them skips the link restyle (or every restyle).
const LABEL_ONLY_KEYS = new Set(['labelSize', 'showLabels', 'showAge'])
// Simulation-only knobs (applied above): nothing to restyle at all.
const FORCE_ONLY_KEYS = new Set([
  'linkDistance',
  'chargeStrength',
  'linkStrength',
  'centerGravity',
  'collidePad',
  'genPull',
  'clusterStrength'
])
/** The Physics chapter's knobs as one key (shape = without the node size; the
 *  cluster strength re-plans itself in useTagClusters). */
function physicsKey(g, shape = false) {
  const k = `${g.linkDistance}|${g.chargeStrength}|${g.linkStrength}|${g.centerGravity}|${g.collidePad}|${g.genPull}`
  return shape ? k : `${k}|${g.nodeRadius}`
}
const NODE_ONLY_KEYS = new Set([
  'nodeRadius',
  'nodeOpacity',
  'glowOnHover',
  'decorColor',
  'highlightBreath'
])
function changedSettingKeys(gs) {
  const prev = prevGs
  prevGs = { ...gs }
  if (!prev) return null
  const out = []
  for (const k of new Set([...Object.keys(prev), ...Object.keys(gs)]))
    if (prev[k] !== gs[k]) out.push(k)
  // Nothing at the top level changed = a nested object was edited in place:
  // treat it as "anything may have changed".
  return out.length ? out : null
}
// A Style Studio slider fires a settings change per input event. Coalesce them
// to one restyle per frame, and re-heat the layout once the slider RESTS —
// re-heating per tick re-settled 2 500 people (and re-tessellated every bond)
// on every frame of the drag (~70 ms/frame).
watch(
  () => store.graphSettings,
  () => {
    if (!gsRaf) gsRaf = requestAnimationFrame(applyGraphSettingsChange)
  },
  { deep: true }
)
function applyGraphSettingsChange() {
  gsRaf = 0
  if (!ctx.renderer || !ctx.simulation) return
  const gs = store.graphSettings
  // Only force-related knobs re-heat the simulation — dragging a cosmetic
  // slider (line effect speed, glow, colours) must not jiggle the layout.
  const forceKey = physicsKey(gs)
  const forcesChanged = forceKey !== lastForceKey
  const shapeChanged = physicsKey(gs, true) !== lastShapeKey
  lastForceKey = forceKey
  lastShapeKey = physicsKey(gs, true)
  if (currentMode.value === 'auto' && forcesChanged) {
    // New parameters apply at once (a running simulation picks them up)...
    const linkKey = `${gs.linkDistance}|${gs.linkStrength}`
    if (linkKey !== lastLinkDist) applyLinkForceParams()
    lastLinkDist = linkKey
    ctx.simulation.force('charge').strength(gs.chargeStrength)
    ctx.simulation.force('collide').radius(gs.nodeRadius + (gs.collidePad ?? 30))
    clusters.applyPhysics()
    // ...the re-heat waits for the slider to rest: spacing / charge reshape
    // the layout (a full re-heat), node size only needs collisions to make
    // room (a gentle one).
    gsReheatAlpha = Math.max(gsReheatAlpha, shapeChanged ? 0.2 : 0.08)
    clearTimeout(gsReheatTimer)
    gsReheatTimer = setTimeout(() => {
      gsReheatTimer = null
      const a = gsReheatAlpha
      gsReheatAlpha = 0
      if (currentMode.value === 'auto') ctx.simulation?.alpha(a).restart()
    }, 220)
  }
  const keys = changedSettingKeys(gs)
  if (keys && keys.every((k) => LABEL_ONLY_KEYS.has(k) || FORCE_ONLY_KEYS.has(k))) {
    ctx.renderer.requestRedraw()
    return
  }
  markNodeStyles()
  if (!keys || !keys.every((k) => LABEL_ONLY_KEYS.has(k) || NODE_ONLY_KEYS.has(k))) markLinkStyles()
}
// Tuning a type's weight/color in the registry re-parameterizes the springs
// (d3 caches per-link values, so the functions must be re-applied) and
// restyles the links.
// A feeling-only edit (sentiment, colour, label) just restyles — it must not
// re-heat the layout.
let relTypesForceKey = ''
watch(
  () => store.relTypes,
  () => {
    const forceKey = store.relTypes
      .map((d) => `${d.key}:${d.weight}:${d.symmetryRole}:${d.directed}`)
      .join('|')
    const forceSame = forceKey === relTypesForceKey
    relTypesForceKey = forceKey
    if (!ctx.simulation) return
    if (forceSame) {
      markLinkStyles()
      return
    }
    applyLinkForceParams()
    // Symmetry roles may have changed — re-derive the family routing context.
    stampFamilyContext(ctx.linksData, store.relTypeRoles)
    if (currentMode.value === 'auto') ctx.simulation.alpha(0.3).restart()
    markLinkStyles()
  },
  { deep: true }
)
</script>

<style scoped>
.graph-view {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
}
.graph-area {
  position: relative;
  flex: 1 1 0;
  min-height: 0;
  background: var(--bg);
  overflow: hidden;
  /* Canvas gestures (shift-click multi-select, ctrl-click trace) must never
     start or extend a DOM text selection. Text fields opt back in below. */
  user-select: none;
  -webkit-user-select: none;
}
.graph-area input,
.graph-area textarea {
  user-select: text;
  -webkit-user-select: text;
}
.ink-backdrop {
  position: absolute;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
}
.graph-gl {
  position: absolute;
  inset: 0;
  display: block;
  width: 100%;
  height: 100%;
}
.graph-overlay {
  position: absolute;
  inset: 0;
  display: block;
  width: 100%;
  height: 100%;
  touch-action: none;
}
/* Keyboard focus on the canvas: an inset ring (the canvas fills its area, so an
   outside outline would be clipped). Mouse focus stays quiet. */
.graph-overlay:focus {
  outline: none;
}
.graph-overlay:focus-visible {
  outline: 2px solid var(--focus-color);
  outline-offset: -3px;
}
.graph-alt-list {
  margin: 8px 0 0;
  padding-left: 20px;
  font-size: var(--fs-sm);
  line-height: 1.5;
}
.graph-alt-list li[aria-current='true'] {
  font-weight: 700;
}
/* Marquee (box / lasso) selection region. */
.marquee-layer {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  z-index: 6;
  pointer-events: none;
  overflow: visible;
}
.marquee-shape {
  fill: color-mix(in srgb, var(--accent) 12%, transparent);
  stroke: var(--accent);
  stroke-width: 1.5;
  stroke-dasharray: 6 4;
  animation: marquee-march 0.6s linear infinite;
}
@keyframes marquee-march {
  to {
    stroke-dashoffset: -10;
  }
}
@media (prefers-reduced-motion: reduce) {
  .marquee-shape {
    animation: none;
  }
}
.graph-search {
  position: absolute;
  top: 14px;
  left: 50%;
  transform: translateX(-50%);
  width: 280px;
  max-width: calc(100% - 32px);
  border-radius: var(--r-md);
  z-index: 5;
  box-shadow: var(--shadow);
  transition:
    transform 0.4s cubic-bezier(0.4, 0, 0.2, 1),
    opacity 0.3s ease;
}
.bottom-bars {
  position: absolute;
  bottom: 18px;
  left: 50%;
  transform: translateX(-50%);
  /* never wider than the workspace: past that the bar used to spill under the icon rail,
     hiding its first buttons (WCAG 2.5.8 / 1.4.10). It scrolls sideways instead. */
  max-width: calc(100% - 28px);
  overflow-x: auto;
  scrollbar-width: thin;
  display: flex;
  gap: 8px;
  align-items: flex-end;
  z-index: 5;
  transition:
    transform 0.4s cubic-bezier(0.4, 0, 0.2, 1),
    opacity 0.3s ease;
}
.graph-controls {
  display: flex;
  gap: 4px;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 12px;
  padding: 5px;
  box-shadow: var(--shadow);
}
.ctrl-btn {
  flex: none;
  width: var(--ctl-md);
  height: var(--ctl-md);
  padding: 0;
  border-radius: 7px;
  border: 1px solid transparent;
  background: transparent;
  cursor: pointer;
  color: var(--t2);
  display: flex;
  align-items: center;
  justify-content: center;
  transition: background 0.12s;
  font-family: var(--font);
}
.ctrl-btn:hover {
  background: var(--hover);
  color: var(--t1);
}
.ctrl-btn-wide {
  width: auto;
  padding: 0 10px;
  gap: 6px;
  font-size: var(--fs-sm);
  font-weight: 600;
  position: relative;
}
.ctrl-btn-active {
  background: var(--adim);
  color: var(--accent-text);
  border: 1px solid rgba(var(--accent-rgb), 0.3);
}
.ctrl-sep {
  width: 1px;
  background: var(--border);
  margin: 3px 2px;
}
.ctrl-btn-refresh .refresh-icon {
  transition: transform 0.25s cubic-bezier(0.4, 0, 0.2, 1);
}
.ctrl-btn-refresh:hover .refresh-icon {
  transform: rotate(45deg);
}
.ctrl-btn-refreshing .refresh-icon {
  animation: refresh-spin 0.65s cubic-bezier(0.4, 0, 0.2, 1);
}
@keyframes refresh-spin {
  from {
    transform: rotate(0deg);
  }
  to {
    transform: rotate(360deg);
  }
}
/* Legend/Focus/Relationships now live inside .canvas-pane-stack, which supplies
   the glass card chrome + spring-in; these classes only set inner layout. */
.graph-legend {
  padding: 12px 16px;
  font-size: 12px;
  color: var(--t2);
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 150px;
}
.panel-title {
  font-size: 11px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.8px;
  color: var(--t3);
}
.leg-section {
  display: flex;
  flex-direction: column;
  gap: 5px;
}
.leg-section-label {
  font-size: var(--fs-xs);
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.6px;
  color: var(--t3);
}
.leg-row {
  display: flex;
  align-items: center;
  gap: 8px;
  font-weight: 500;
}
.leg-dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  flex-shrink: 0;
}
.leg-line {
  width: 22px;
  height: 2px;
  flex-shrink: 0;
  border-radius: 1px;
}
.leg-dashed {
  height: 0;
  border-top: 2px dashed;
  background: none !important;
}
.ctrl-btn-lock {
  background: rgba(var(--danger-rgb), 0.15);
  color: var(--danger-text);
}
/* Scene tab strip inside the floating bottom bar: restyle the shared banner
   component into the old states-bar pill */
.graph-scene-tabs {
  border-top: none;
  border: 1px solid var(--border);
  border-radius: 12px;
  background: var(--surface);
  box-shadow: var(--shadow);
  padding: 4px 10px;
  min-height: 0;
  backdrop-filter: none;
}

/* Clean view — slide overlays out */
.clean-hide-up {
  transform: translateX(-50%) translateY(calc(-100% - 30px));
  opacity: 0;
  pointer-events: none;
}
.bottom-bars.clean-hide-down {
  transform: translateX(-50%) translateY(calc(100% + 30px));
  opacity: 0;
  pointer-events: none;
}
.clean-hide-right {
  transform: translateX(calc(100% + 30px));
  opacity: 0;
  pointer-events: none;
}

/* Shift the graph minimap right so the full-height time slider clears its
   inner (left) edge — the slider hugs the far-left rail, the minimap sits
   just past it. */
.mini-map.graph-minimap {
  left: 84px;
}
/* The tag strip floats top-left under the minimap (208 × 142 at top 14px),
   clear of the time slider, the search box and the right-docked panes */
.graph-tag-strip {
  top: 172px;
  left: 84px;
  transition:
    transform 0.4s var(--ease-out),
    opacity 0.3s ease;
}
.graph-tag-strip.tcs-clean {
  transform: translateX(calc(-100% - 120px));
  opacity: 0;
  pointer-events: none;
}

/* Compound selector so it outweighs the MiniMap's own base styles */
.mini-map.clean-hide-left {
  transform: translateX(calc(-100% - 30px));
  opacity: 0;
  pointer-events: none;
}

/* Highlights panel */
.highlights-panel {
  padding: 12px 16px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 220px;
  /* the family-loops controls can outgrow a short canvas: scroll, don't clip */
  min-height: 0;
  flex-shrink: 1;
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-width: thin;
}

/* Pane enter/leave (the .canvas-pane keyframe does the springy entrance; this
   adds a graceful exit as panes toggle off). */
.pane-leave-active {
  transition:
    opacity 0.24s ease,
    transform 0.28s cubic-bezier(0.4, 0, 0.2, 1),
    filter 0.24s ease;
}
.pane-leave-to {
  opacity: 0;
  transform: translateX(22px) scale(0.95);
  filter: blur(5px);
}

/* ── Relationships pane ─────────────────────────────────────────────────── */
.reltypes-pane {
  padding: 12px 14px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 244px;
  max-width: 268px;
}
/* Dynamics lens switch (a ramp swatch says what it does) */
.rtl-dyn {
  display: flex;
  align-items: center;
  gap: 7px;
  height: var(--ctl-sm);
  padding: 0 8px;
  border: 1px solid var(--border);
  border-radius: 9px;
  background: var(--elevated);
  cursor: pointer;
}
.rtl-dyn-ic {
  flex: none;
  color: var(--t2);
}
.rtl-dyn-label {
  font-size: 12px;
  font-weight: 600;
  color: var(--t1);
}
.rtl-dyn-ramp {
  flex: 1;
  height: 5px;
  min-width: 30px;
  border-radius: 3px;
}
.rtl-cert {
  flex: 1;
  height: 6px;
  min-width: 30px;
  stroke: var(--t2);
  stroke-width: 2.4;
  stroke-linecap: round;
}
.rtl-scroll {
  display: flex;
  flex-direction: column;
  gap: 3px;
  max-height: 340px;
  overflow-y: auto;
  margin: 0 -4px;
  padding: 0 4px;
}
.rtl-row {
  --rc: var(--accent);
  display: grid;
  grid-template-columns: 18px 1fr auto;
  grid-template-areas:
    'glyph name count'
    'meter meter meter';
  align-items: center;
  gap: 3px 8px;
  padding: 6px 8px;
  border: 1px solid transparent;
  border-radius: 9px;
  background: transparent;
  color: var(--t2);
  font-family: var(--font);
  font-size: 12.5px;
  text-align: left;
  cursor: pointer;
  transition:
    background 0.16s ease,
    border-color 0.16s ease,
    transform 0.16s cubic-bezier(0.34, 1.5, 0.5, 1),
    opacity 0.2s ease;
}
.rtl-row:hover {
  background: color-mix(in srgb, var(--rc) 12%, transparent);
  border-color: color-mix(in srgb, var(--rc) 32%, transparent);
  transform: translateX(-2px);
}
.rtl-row.solo {
  background: color-mix(in srgb, var(--rc) 18%, transparent);
  border-color: color-mix(in srgb, var(--rc) 55%, transparent);
  box-shadow: 0 0 14px color-mix(in srgb, var(--rc) 26%, transparent);
}
.rtl-row.faded {
  opacity: 0.4;
}
.rtl-row.faded:hover {
  opacity: 0.85;
}
.rtl-glyph {
  grid-area: glyph;
  justify-self: center;
  color: var(--rc);
}
.rtl-name {
  grid-area: name;
  color: var(--t1);
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.rtl-count {
  grid-area: count;
  font-size: 11.5px;
  font-weight: 700;
  color: var(--t3);
  font-variant-numeric: tabular-nums;
}
/* Weight meter: a centre line with a fill that grows out from the middle —
   right/tinted = structural, left/red = repel. Width animates on mount. */
.rtl-meter {
  grid-area: meter;
  position: relative;
  height: 4px;
  margin-top: 3px;
  border-radius: 2px;
  background: color-mix(in srgb, var(--t3) 40%, transparent);
  overflow: hidden;
}
.rtl-meter-axis {
  position: absolute;
  left: 50%;
  top: -1px;
  bottom: -1px;
  width: 1px;
  background: var(--t2);
  opacity: 0.5;
}
.rtl-meter-fill {
  position: absolute;
  top: 0;
  bottom: 0;
  background: var(--rc);
  border-radius: 2px;
  animation: rtl-meter-grow 0.5s cubic-bezier(0.22, 1, 0.36, 1) backwards;
  animation-delay: calc(0.12s + var(--i, 0) * 0.045s);
}
.rtl-meter-fill.neg {
  background: var(--danger);
}
@keyframes rtl-meter-grow {
  from {
    transform: scaleX(0);
  }
}
.rtl-meter-fill {
  transform-origin: left center;
}
.rtl-meter-fill.neg {
  transform-origin: right center;
}
.rtl-hint {
  font-size: 11px;
  color: var(--t3);
  padding-top: 4px;
  border-top: 1px solid var(--border);
  text-align: center;
}

/* ── Romance intel ─────────────────────────────────────────────────────── */
.rtl-romance {
  border-top: 1px solid var(--border);
  padding-top: 8px;
  display: flex;
  flex-direction: column;
  gap: 4px;
  max-height: 150px;
  overflow-y: auto;
}
.rtl-romance-title {
  font-size: var(--fs-xs);
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 0.09em;
  color: var(--pink);
}
.rtl-rom-row {
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 12px;
  color: var(--t2);
  line-height: 1.35;
}
.rtl-rom-row b {
  color: var(--t1);
  font-weight: 600;
}
.rtl-rom-icon {
  flex-shrink: 0;
  color: var(--pink);
}
.rtl-rom-text {
  min-width: 0;
}
.rtl-rom-mutual {
  margin: 0 3px;
  color: var(--t3);
}
/* Each romance glyph gets its own idle life */
.rom-beat {
  animation: rom-beat 1.6s ease-in-out infinite;
}
@keyframes rom-beat {
  0%,
  100% {
    transform: scale(1);
  }
  12% {
    transform: scale(1.3);
  }
  24% {
    transform: scale(1);
  }
  36% {
    transform: scale(1.22);
  }
  48% {
    transform: scale(1);
  }
}
.rom-drift {
  animation: rom-drift 3.2s ease-in-out infinite;
}
@keyframes rom-drift {
  0%,
  100% {
    transform: translateX(0);
    opacity: 1;
  }
  50% {
    transform: translateX(4px);
    opacity: 0.55;
  }
}
.rom-spin {
  animation: rom-spin 5s linear infinite;
}
@keyframes rom-spin {
  to {
    transform: rotate(1turn);
  }
}
.rom-clash {
  animation: rom-clash 2.2s ease-in-out infinite;
}
@keyframes rom-clash {
  0%,
  100% {
    transform: rotate(0deg);
  }
  8% {
    transform: rotate(-14deg);
  }
  16% {
    transform: rotate(12deg);
  }
  24% {
    transform: rotate(0deg);
  }
}

/* ── Social gravity ────────────────────────────────────────────────────── */
.rtl-gravity {
  display: flex;
  align-items: center;
  gap: 7px;
  border-top: 1px solid var(--border);
  padding-top: 8px;
}
.rtl-gravity-icon {
  flex: none;
  color: var(--t2);
}
.rtl-gravity-icon.pulling {
  animation: gravity-wobble 2.4s ease-in-out infinite;
}
@keyframes gravity-wobble {
  0%,
  100% {
    transform: scale(1) rotate(0deg);
  }
  50% {
    transform: scale(1.2) rotate(20deg);
  }
}
.rtl-gravity-label {
  font-size: 11.5px;
  font-weight: 600;
  color: var(--t2);
  white-space: nowrap;
}
.rtl-gravity-slider {
  flex: 1;
  min-width: 0;
  min-height: 24px;
  accent-color: var(--accent);
  background: transparent;
  border: none;
  padding: 0;
  box-shadow: none;
}
.rtl-gravity-val {
  font-size: 11.5px;
  font-weight: 700;
  color: var(--accent-text);
  width: 32px;
  text-align: right;
  font-variant-numeric: tabular-nums;
}

/* ── Orbit rings control (Focus pane) ─────────────────────────────────── */
.orbit-opts {
  display: flex;
  gap: 5px;
  flex: 1;
}
.orbit-opt {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 26px;
  border: 1px solid var(--border);
  border-radius: 9px;
  background: var(--elevated);
  color: var(--t2);
  font-family: var(--font);
  font-size: 11.5px;
  font-weight: 700;
  cursor: pointer;
  overflow: hidden;
  transition:
    border-color 0.18s ease,
    color 0.18s ease,
    background 0.18s ease,
    transform 0.2s cubic-bezier(0.34, 1.55, 0.5, 1);
}
.orbit-opt:hover:not(:disabled) {
  transform: translateY(-1px);
  color: var(--t1);
}
.orbit-opt:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
.orbit-opt.on {
  border-color: color-mix(in srgb, var(--accent) 55%, transparent);
  background: var(--adim);
  color: var(--accent-text);
}
.orbit-num {
  position: relative;
  z-index: 2;
}
/* Concentric rings that ripple outward while that depth is active */
.orbit-ring {
  position: absolute;
  inset: 0;
  margin: auto;
  width: calc(var(--r) * 11px);
  height: calc(var(--r) * 11px);
  border: 1px solid color-mix(in srgb, var(--accent) 45%, transparent);
  border-radius: 50%;
  opacity: 0.4;
  pointer-events: none;
}
.orbit-opt.on .orbit-ring {
  animation: orbit-ripple 2.2s ease-out infinite;
  animation-delay: calc(var(--r) * 0.25s);
}
@keyframes orbit-ripple {
  0% {
    transform: scale(0.6);
    opacity: 0.7;
  }
  70% {
    transform: scale(1.25);
    opacity: 0;
  }
  100% {
    transform: scale(1.25);
    opacity: 0;
  }
}

/* ── Connection trace card ─────────────────────────────────────────────── */
.path-card {
  position: absolute;
  left: 50%;
  bottom: 84px;
  transform: translateX(-50%);
  z-index: 7;
  display: flex;
  align-items: center;
  gap: 12px;
  max-width: min(860px, calc(100% - 48px));
  padding: 11px 40px 11px 16px;
  border-radius: 16px;
  background: var(--glass-strong);
  backdrop-filter: blur(16px) saturate(1.25);
  -webkit-backdrop-filter: blur(16px) saturate(1.25);
  border: 1px solid color-mix(in srgb, var(--accent) 30%, var(--border));
  box-shadow:
    var(--shadow),
    0 0 34px color-mix(in srgb, var(--accent) 16%, transparent);
}
/* The trace card grows a kinship headline + arch above the hop chain. */
.path-card-kin {
  flex-direction: column;
  align-items: stretch;
  gap: 10px;
  width: min(760px, calc(100% - 48px));
  max-height: calc(100% - 130px);
  overflow-y: auto;
  padding: 14px 40px 12px 18px;
}
.path-row {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
  padding-top: 9px;
  border-top: 1px solid var(--border);
}
.path-title {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 11px;
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 0.09em;
  color: var(--t3);
  white-space: nowrap;
}
.path-title-icon {
  color: var(--accent-text);
  animation: compass-wander 5s ease-in-out infinite;
}
@keyframes compass-wander {
  0%,
  100% {
    transform: rotate(0deg);
  }
  30% {
    transform: rotate(-22deg);
  }
  65% {
    transform: rotate(16deg);
  }
}
.path-count {
  font-size: 11px;
  font-weight: 700;
  color: var(--accent-text);
  background: var(--adim);
  padding: 1px 7px;
  border-radius: 12px;
  text-transform: none;
  letter-spacing: 0;
}
.path-chain {
  display: flex;
  align-items: center;
  gap: 7px;
  flex-wrap: wrap;
  min-width: 0;
}
.path-person {
  --pc: var(--accent);
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 11px 4px 6px;
  border: 1px solid color-mix(in srgb, var(--pc) 45%, transparent);
  border-radius: 999px;
  background: color-mix(in srgb, var(--pc) 12%, transparent);
  color: var(--t1);
  font-family: var(--font);
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
  animation: path-pop 0.5s cubic-bezier(0.3, 1.6, 0.4, 1) backwards;
  animation-delay: calc(var(--i) * 0.09s);
  transition:
    transform 0.18s cubic-bezier(0.34, 1.55, 0.5, 1),
    box-shadow 0.18s ease;
}
.path-person:hover {
  transform: translateY(-2px);
  box-shadow: 0 4px 14px color-mix(in srgb, var(--pc) 35%, transparent);
}
@keyframes path-pop {
  from {
    opacity: 0;
    transform: scale(0.4) translateY(8px);
  }
}
.path-person-dot {
  width: 14px;
  height: 14px;
  border-radius: 50%;
  background: var(--pc);
  box-shadow: 0 0 8px color-mix(in srgb, var(--pc) 60%, transparent);
  flex-shrink: 0;
}
.path-via {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 1px;
  animation: path-pop 0.5s cubic-bezier(0.3, 1.6, 0.4, 1) backwards;
  animation-delay: calc(var(--i) * 0.09s);
}
.path-via-label {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  font-size: var(--fs-xs);
  font-weight: 700;
  color: var(--t3);
  white-space: nowrap;
  letter-spacing: 0.02em;
}
/* The connector itself: an energy line whose gradient streams start→end */
.path-via-line {
  width: 34px;
  height: 2px;
  border-radius: 2px;
  background: linear-gradient(
    90deg,
    color-mix(in srgb, var(--accent) 15%, transparent),
    var(--accent),
    color-mix(in srgb, var(--accent) 15%, transparent)
  );
  background-size: 200% 100%;
  animation: path-stream 1.1s linear infinite;
}
@keyframes path-stream {
  from {
    background-position: 100% 0;
  }
  to {
    background-position: -100% 0;
  }
}
.path-close {
  position: absolute;
  top: 7px;
  right: 9px;
  display: flex;
  align-items: center;
  justify-content: center;
  width: var(--ctl-xs);
  height: var(--ctl-xs);
  border: none;
  background: transparent;
  color: var(--t3);
  cursor: pointer;
  padding: 0;
  border-radius: 6px;
  transition:
    color 0.15s,
    background 0.15s;
}
.path-close:hover {
  color: var(--t1);
  background: var(--hover);
}

/* Armed state: a pulsing beacon while waiting for the second person */
.path-armed {
  padding-right: 40px;
}
.path-armed-beacon {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: var(--accent);
  flex-shrink: 0;
  animation: beacon 1.4s ease-out infinite;
}
@keyframes beacon {
  0% {
    box-shadow: 0 0 0 0 color-mix(in srgb, var(--accent) 65%, transparent);
  }
  100% {
    box-shadow: 0 0 0 12px transparent;
  }
}
.path-armed-name {
  font-size: 13px;
  font-weight: 700;
  color: var(--t1);
  white-space: nowrap;
}
.path-armed-hint {
  font-size: 12.5px;
  color: var(--t2);
}
.path-none {
  font-size: 12.5px;
  color: var(--t2);
  padding-right: 40px;
}
.path-none b {
  color: var(--t1);
}
.path-none-icon {
  color: var(--t3);
  animation: satellite-drift 4s ease-in-out infinite;
}
@keyframes satellite-drift {
  0%,
  100% {
    transform: translateY(0) rotate(0deg);
  }
  50% {
    transform: translateY(-3px) rotate(14deg);
  }
}

/* Card enter/leave: rises with a blur-focus, sinks away on clear */
.pathcard-enter-active {
  transition:
    opacity 0.34s ease,
    transform 0.42s cubic-bezier(0.22, 1.3, 0.36, 1),
    filter 0.34s ease;
}
.pathcard-leave-active {
  transition:
    opacity 0.22s ease,
    transform 0.26s ease,
    filter 0.22s ease;
}
.pathcard-enter-from {
  opacity: 0;
  transform: translateX(-50%) translateY(18px) scale(0.92);
  filter: blur(6px);
}
.pathcard-leave-to {
  opacity: 0;
  transform: translateX(-50%) translateY(10px) scale(0.95);
  filter: blur(4px);
}

@media (prefers-reduced-motion: reduce) {
  .rom-beat,
  .rom-drift,
  .rom-spin,
  .rom-clash,
  .rtl-gravity-icon.pulling,
  .orbit-opt.on .orbit-ring,
  .path-title-icon,
  .path-via-line,
  .path-armed-beacon,
  .path-none-icon {
    animation: none;
  }
}

.highlights-title {
  font-size: 11px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.8px;
  color: var(--t3);
}

.highlight-row {
  display: flex;
  align-items: center;
  gap: 10px;
}

.highlight-label {
  font-size: 12px;
  font-weight: 600;
  color: var(--t2);
  min-width: 52px;
  flex-shrink: 0;
}

/* Segmented slider */
.seg-slider {
  position: relative;
  display: flex;
  flex: 1;
  background: var(--elevated);
  border-radius: 8px;
  padding: 2px;
  gap: 0;
}

.seg-track {
  position: absolute;
  inset: 2px;
  pointer-events: none;
}

.seg-thumb {
  position: absolute;
  top: 0;
  bottom: 0;
  width: calc(100% / 3);
  background: var(--accent);
  border-radius: 6px;
  opacity: 0.18;
  transition:
    left 0.25s cubic-bezier(0.4, 0, 0.2, 1),
    background 0.25s;
}

.seg-pos-0 {
  left: 0;
}
.seg-pos-1 {
  left: calc(100% / 3);
}
.seg-pos-2 {
  left: calc(200% / 3);
}
/* Lineage lens: the thumb wears the palette's father / mother side colour */
.seg-thumb-lineage.seg-pos-1 {
  background: var(--side-f);
}
.seg-thumb-lineage.seg-pos-2 {
  background: var(--side-m);
}

.seg-thumb-gender.seg-pos-0 {
  background: var(--accent);
}
.seg-thumb-gender.seg-pos-1 {
  background: #3a7bd5;
}
.seg-thumb-gender.seg-pos-2 {
  background: #c95fa0;
}

.seg-thumb-couples {
  width: calc(100% / 4);
}
.seg-thumb-couples.seg-pos-0 {
  left: 0;
  background: var(--accent);
}
.seg-thumb-couples.seg-pos-1 {
  left: calc(100% / 4);
  background: #f06292;
}
.seg-thumb-couples.seg-pos-2 {
  left: calc(200% / 4);
  background: var(--danger);
}
.seg-thumb-couples.seg-pos-3 {
  left: calc(300% / 4);
  background: #78909c;
}

.seg-thumb-deceased.seg-pos-0 {
  background: var(--accent);
}
.seg-thumb-deceased.seg-pos-1 {
  background: #78909c;
}
.seg-thumb-deceased.seg-pos-2 {
  background: #4caf72;
}

.highlight-divider {
  height: 1px;
  background: var(--border);
  margin: 2px 0;
}

.highlight-disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.highlight-disabled .highlight-label {
  cursor: not-allowed;
}

.seg-disabled {
  pointer-events: none;
  opacity: 0.5;
}

.seg-disabled .seg-option {
  cursor: not-allowed;
}

.seg-option {
  flex: 1;
  padding: 5px 12px;
  border: none;
  background: transparent;
  font-family: var(--font);
  font-size: 12px;
  font-weight: 500;
  color: var(--t3);
  cursor: pointer;
  text-align: center;
  position: relative;
  z-index: 1;
  border-radius: 6px;
  transition: color 0.2s;
}

.seg-option:hover {
  color: var(--t1);
}

.seg-option.seg-active {
  color: var(--t1);
  font-weight: 700;
}

/* ── Action wheel & edit modes ─────────────────────────────────────────────── */
.graph-area.wheel-editing .graph-overlay {
  cursor: crosshair;
}

/* Link mode's ghost bond: a marching dashed line from the anchor to the cursor. */
.ghost-layer {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  z-index: 6;
  pointer-events: none;
  overflow: visible;
}
.ghost-line {
  stroke-width: 2.5;
  stroke-linecap: round;
  stroke-dasharray: 8 7;
  opacity: 0.85;
  filter: drop-shadow(0 0 6px currentColor);
  animation: ghost-march 0.5s linear infinite;
}
@keyframes ghost-march {
  to {
    stroke-dashoffset: -15;
  }
}
.ghost-dot {
  animation: ghost-pulse 1.1s ease-in-out infinite;
}
@keyframes ghost-pulse {
  0%,
  100% {
    opacity: 0.9;
  }
  50% {
    opacity: 0.35;
  }
}

/* Add mode's christening bubble. */
.name-bubble {
  position: absolute;
  z-index: 21;
  transform: translate(-50%, calc(-100% - 34px));
  background: var(--glass-strong);
  backdrop-filter: blur(14px) saturate(1.2);
  -webkit-backdrop-filter: blur(14px) saturate(1.2);
  border: 1px solid color-mix(in srgb, var(--accent) 45%, var(--border));
  border-radius: 12px;
  padding: 6px 8px;
  box-shadow: var(--shadow);
  animation: name-bubble-in 0.32s cubic-bezier(0.34, 1.4, 0.5, 1) backwards;
}
/* A little tail pointing at the newborn node. */
.name-bubble::after {
  content: '';
  position: absolute;
  left: 50%;
  bottom: -5px;
  width: 9px;
  height: 9px;
  transform: translateX(-50%) rotate(45deg);
  background: inherit;
  border-right: 1px solid color-mix(in srgb, var(--accent) 45%, var(--border));
  border-bottom: 1px solid color-mix(in srgb, var(--accent) 45%, var(--border));
}
@keyframes name-bubble-in {
  from {
    opacity: 0;
    transform: translate(-50%, calc(-100% - 22px)) scale(0.85);
  }
}
/* The input drops its own outline; the bubble that wraps it shows the focus ring. */
.name-bubble:focus-within {
  outline: 2px solid var(--focus-color);
  outline-offset: 2px;
}
.name-bubble-input {
  width: 168px;
  border: none;
  /* a11y:focus-managed — the .name-bubble wrapper draws the :focus-within ring */
  outline: none;
  background: transparent;
  color: var(--t1);
  font-family: var(--font);
  font-size: 13px;
  font-weight: 600;
}
.name-bubble-input::placeholder {
  color: var(--t3);
  font-weight: 500;
}

.time-badge {
  position: absolute;
  z-index: 8;
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  background: var(--glass-strong);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  border: 1px solid rgba(var(--accent-rgb), 0.5);
  border-radius: 999px;
  font-size: var(--fs-xs);
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  color: var(--t1);
  box-shadow: var(--shadow);
  pointer-events: none;
  white-space: nowrap;
}
.time-badge-ic {
  flex: none;
  color: var(--accent-text);
}
@media (prefers-reduced-motion: reduce) {
  .ghost-line,
  .ghost-dot,
  .name-bubble {
    animation: none;
  }
}

/* ── Spotlight HUD ─────────────────────────────────────────────────────── */
.spot-hud {
  position: absolute;
  top: 62px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 7;
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 5px 7px 5px 12px;
  border-radius: var(--r-pill);
  background: var(--glass-strong);
  backdrop-filter: blur(14px) saturate(1.2);
  -webkit-backdrop-filter: blur(14px) saturate(1.2);
  border: 1px solid rgba(245, 197, 66, 0.45);
  box-shadow:
    var(--shadow-sm),
    0 0 26px rgba(245, 197, 66, 0.18);
  transition:
    transform 0.4s var(--ease-std),
    opacity 0.3s ease;
}
.spot-star {
  flex: none;
  color: var(--amber);
  animation: spot-twinkle 2.6s ease-in-out infinite;
}
@keyframes spot-twinkle {
  50% {
    transform: rotate(18deg) scale(1.18);
    filter: drop-shadow(0 0 6px rgba(245, 197, 66, 0.9));
  }
}
.spot-k {
  font-size: 11px;
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: var(--t3);
}
.spot-name {
  --pc: var(--accent);
  display: inline-flex;
  align-items: center;
  gap: 6px;
  border: none;
  background: rgba(245, 197, 66, 0.14);
  color: var(--t1);
  border-radius: var(--r-pill);
  height: var(--ctl-sm);
  padding: 0 8px 0 8px;
  font-family: var(--font);
  font-size: 13px;
  font-weight: 750;
  cursor: pointer;
  transition: background var(--dur) ease;
}
.spot-name:hover {
  background: rgba(245, 197, 66, 0.26);
}
.spot-dot {
  width: 12px;
  height: 12px;
  border-radius: 50%;
  background: var(--pc);
  box-shadow:
    0 0 0 2px rgba(245, 197, 66, 0.85),
    0 0 10px rgba(245, 197, 66, 0.6);
}
.spot-caret {
  color: var(--t3);
}
.spot-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  height: var(--ctl-sm);
  border: 1px solid var(--border);
  background: transparent;
  color: var(--t2);
  border-radius: var(--r-pill);
  padding: 0 10px;
  font-family: var(--font);
  font-size: 12px;
  font-weight: 650;
  cursor: pointer;
  transition:
    background var(--dur) ease,
    color var(--dur) ease;
}
.spot-btn-icon {
  width: var(--ctl-sm);
  padding: 0;
}
.spot-btn.on {
  background: rgba(245, 197, 66, 0.18);
  color: var(--t1);
}
.spot-picker {
  position: absolute;
  top: calc(100% + 8px);
  left: 50%;
  transform: translateX(-50%);
  width: 280px;
  padding: 8px;
  border-radius: var(--r-lg);
  background: var(--surface);
  border: 1px solid var(--border);
  box-shadow: var(--shadow-lg);
  animation: canvas-pane-in 0.3s var(--ease-out);
}
.spot-hud.clean-hide-up {
  transform: translateX(-50%) translateY(calc(-100% - 80px));
}
.spothud-enter-active,
.spothud-leave-active {
  transition:
    opacity 0.3s ease,
    transform 0.45s var(--ease-spring);
}
.spothud-enter-from,
.spothud-leave-to {
  opacity: 0;
  transform: translateX(-50%) translateY(-14px) scale(0.9);
}
</style>
