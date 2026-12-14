<template>
  <!-- The active graph scene's background picture (graph/background/): pick,
       replace, remove; opacity, blend, lock; Fit to tree and Place… -->
  <section class="st-section bgi" data-skey="bgImage">
    <h4 class="st-sec-title">{{ t('graphLooks.bg.title') }}</h4>
    <p class="st-note">{{ t('graphLooks.bg.intro') }}</p>

    <input
      ref="fileEl"
      class="bgi-file"
      type="file"
      accept="image/*"
      tabindex="-1"
      aria-hidden="true"
      @change="onFile"
    />

    <p v-if="!S.mounted" class="st-hint">{{ t('graphLooks.bg.noGraph') }}</p>

    <!-- nothing yet: one generous target -->
    <button
      v-else-if="!S.bg"
      type="button"
      class="bgi-empty"
      :class="{ 'is-busy': S.busy }"
      :disabled="readOnly || S.busy"
      @click="pick"
    >
      <span class="bgi-empty-ic" aria-hidden="true">
        <span v-if="S.busy" class="spinner"></span>
        <UiIcon v-else name="image-plus" :size="20" />
      </span>
      <span class="bgi-empty-text">
        <span class="bgi-empty-title">{{ t('graphLooks.bg.choose') }}</span>
        <span class="bgi-empty-sub">{{ t('graphLooks.bg.chooseHint') }}</span>
      </span>
    </button>

    <template v-else>
      <div class="bgi-card" :class="{ missing: S.status === 'missing' }">
        <div class="bgi-thumb" :class="{ skeleton: S.status === 'loading' }" aria-hidden="true">
          <img v-if="S.status === 'ready' && S.url" :src="S.url" alt="" draggable="false" />
          <UiIcon v-else-if="S.status === 'missing'" name="image" :size="22" />
        </div>
        <div class="bgi-meta">
          <span class="bgi-name">
            {{ S.status === 'missing' ? t('graphLooks.bg.missing') : t('graphLooks.bg.current') }}
          </span>
          <span class="bgi-size">
            <template v-if="S.status === 'ready'">{{ S.iw }} × {{ S.ih }} px</template>
            <template v-else-if="S.status === 'missing'">{{
              t('graphLooks.bg.missingHint')
            }}</template>
            <template v-else>{{ t('graphLooks.bg.loading') }}</template>
          </span>
          <div v-if="!readOnly" class="bgi-btns">
            <button class="btn btn-soft btn-xs" type="button" :disabled="S.busy" @click="pick">
              <UiIcon name="upload" :size="13" />{{ t('graphLooks.bg.replace') }}
            </button>
            <button class="btn btn-ghost btn-xs" type="button" :disabled="S.busy" @click="remove">
              <UiIcon name="trash-2" :size="13" />{{ t('graphLooks.bg.remove') }}
            </button>
          </div>
        </div>
      </div>

      <template v-if="!readOnly">
        <div class="bgi-actions">
          <button
            class="btn btn-outline btn-sm"
            type="button"
            :disabled="locked || S.status !== 'ready'"
            @click="S.actions?.fit()"
          >
            <UiIcon name="scan" :size="14" />{{ t('graphLooks.bg.fit') }}
          </button>
          <button
            class="btn btn-primary btn-sm"
            type="button"
            :disabled="locked || S.status !== 'ready'"
            :aria-pressed="S.placing"
            @click="S.actions?.startPlace()"
          >
            <UiIcon name="move" :size="14" />{{ t('graphLooks.bg.place') }}
          </button>
        </div>
        <StSlider
          :label="t('graphLooks.bg.opacity')"
          :model-value="S.bg.opacity"
          :min="0.05"
          :max="1"
          :step="0.05"
          :format="pct"
          @update:model-value="S.actions?.setOpacity($event)"
        />
        <StSeg
          :label="t('graphLooks.bg.blend')"
          :model-value="S.bg.blend"
          :options="blends"
          @update:model-value="S.actions?.setBlend($event)"
        />
        <StSwitch
          :label="t('graphLooks.bg.lock')"
          :hint="t('graphLooks.bg.lockHint')"
          :model-value="locked"
          @update:model-value="S.actions?.setLocked($event)"
        />
      </template>
      <p v-else class="st-hint">{{ t('graphLooks.bg.readOnly') }}</p>
    </template>
  </section>
</template>

<script setup>
import { computed, ref } from 'vue'
import { useMainStore } from '../../store/index.js'
import { useI18n } from '../../i18n'
import UiIcon from '../ui/UiIcon.js'
import StSlider from './StSlider.vue'
import StSeg from './StSeg.vue'
import StSwitch from './StSwitch.vue'
import { graphBackground as S } from '../graph/background/useGraphBackground.js'
import { BACKDROP_BLENDS } from '../../../../shared/sceneBackdrop'

const store = useMainStore()
const { t } = useI18n()
const fileEl = ref(null)

const readOnly = computed(() => store.readOnly)
const locked = computed(() => !!S.bg?.locked)
const pct = (v) => Math.round(v * 100) + '%'
const blends = computed(() =>
  BACKDROP_BLENDS.map((id) => ({
    id,
    label: t('graphLooks.bg.blends.' + id),
    title: t('graphLooks.bg.blendHints.' + id)
  }))
)

function pick() {
  if (readOnly.value) return
  fileEl.value?.click()
}
async function onFile(e) {
  const file = e.target.files?.[0]
  e.target.value = '' // picking the same file again still fires
  if (file) await S.actions?.choose(file)
}
function remove() {
  S.actions?.remove()
}
</script>

<style scoped>
.bgi-file {
  display: none;
}
.bgi-empty {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  padding: 14px;
  border-radius: var(--r-md, 10px);
  border: 1.5px dashed var(--control-border);
  background: rgba(var(--accent-rgb), 0.04);
  color: var(--t1);
  font-family: var(--font);
  text-align: left;
  cursor: pointer;
  transition:
    background var(--dur) ease,
    border-color var(--dur) ease;
}
.bgi-empty:hover:not(:disabled) {
  background: rgba(var(--accent-rgb), 0.09);
  border-color: rgba(var(--accent-rgb), 0.6);
}
.bgi-empty:disabled {
  cursor: default;
  color: var(--t3);
}
.bgi-empty-ic {
  flex: none;
  display: grid;
  place-items: center;
  width: 40px;
  height: 40px;
  border-radius: 10px;
  background: rgba(var(--accent-rgb), 0.12);
  color: var(--accent-text);
}
.bgi-empty-text {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}
.bgi-empty-title {
  font-size: 13px;
  font-weight: 700;
}
.bgi-empty-sub {
  font-size: 12px;
  color: var(--t2);
}
.bgi-card {
  display: flex;
  gap: 12px;
  align-items: stretch;
  padding: 8px;
  border-radius: var(--r-md, 10px);
  border: 1px solid var(--border);
  background: var(--surface-2, transparent);
}
.bgi-card.missing {
  border-color: rgba(var(--danger-rgb), 0.45);
}
.bgi-thumb {
  flex: none;
  width: 96px;
  height: 72px;
  border-radius: 7px;
  overflow: hidden;
  display: grid;
  place-items: center;
  color: var(--t3);
  background: repeating-conic-gradient(rgba(127, 127, 127, 0.14) 0 25%, transparent 0 50%) 0 0 /
    12px 12px;
  box-shadow: inset 0 0 0 1px var(--border);
}
.bgi-thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
.bgi-meta {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  flex: 1;
}
.bgi-name {
  font-size: 13px;
  font-weight: 700;
  color: var(--t1);
}
.bgi-card.missing .bgi-name {
  color: var(--danger-text);
}
.bgi-size {
  font-size: 12px;
  color: var(--t2);
  font-variant-numeric: tabular-nums;
}
.bgi-btns {
  margin-top: auto;
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}
.bgi-btns .btn,
.bgi-actions .btn {
  gap: 5px;
}
.bgi-actions {
  display: flex;
  gap: 8px;
  margin: 10px 0 4px;
}
.bgi-actions .btn {
  flex: 1;
  justify-content: center;
}
</style>
