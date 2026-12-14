<template>
  <Teleport to="body">
    <div class="tdlg-backdrop ink-veil" @click.self="emit('close')">
      <div
        ref="panelEl"
        class="tdlg ink-mount ink-unroll"
        role="dialog"
        aria-modal="true"
        aria-labelledby="ctd-title"
        tabindex="-1"
      >
        <div class="tdlg-head">
          <span class="tdlg-ic" aria-hidden="true"
            ><UiIcon name="arrow-right-left" :size="17"
          /></span>
          <div class="tdlg-head-text">
            <div id="ctd-title" class="tdlg-title">
              {{ t('traitMenu.changeTypeTitle', { name: fieldLabel(def) }) }}
            </div>
            <div class="tdlg-hint">
              {{ t('traitMenu.changeTypeHint', { type: typeMeta(def.type).label }) }}
            </div>
          </div>
          <button
            type="button"
            class="icon-btn sm tdlg-x"
            :title="t('traitMenu.close')"
            :aria-label="t('traitMenu.close')"
            @click="emit('close')"
          >
            <UiIcon name="x" :size="16" />
          </button>
        </div>

        <div v-if="!targets.length" class="tdlg-empty">
          <UiIcon name="info" :size="15" />
          {{
            def.slot
              ? t('traitMenu.noTargetsSlot', { slot: slotLabel })
              : t('traitMenu.noTargets', { type: typeMeta(def.type).label })
          }}
        </div>

        <template v-else>
          <div id="ctd-to" class="tdlg-label">{{ t('traitMenu.convertTo') }}</div>
          <div class="tdlg-targets" role="radiogroup" aria-labelledby="ctd-to">
            <button
              v-for="ty in targets"
              :key="ty"
              type="button"
              role="radio"
              class="tdlg-target"
              :class="{ on: to === ty }"
              :aria-checked="to === ty"
              @click="to = ty"
            >
              <UiIcon :name="typeMeta(ty).icon" :size="16" />
              <span class="tdlg-target-l">{{ typeMeta(ty).label }}</span>
              <span class="tdlg-target-h">{{ typeMeta(ty).hint }}</span>
            </button>
          </div>
          <p v-if="def.slot" class="tdlg-note">
            <UiIcon name="lock" :size="12" />{{ t('traitMenu.slotNarrows', { slot: slotLabel }) }}
          </p>

          <!-- the plan -->
          <div class="tdlg-plan" aria-live="polite">
            <div v-if="loading" class="tdlg-loading"><span class="spinner"></span></div>
            <template v-else-if="plan">
              <div class="tdlg-stats">
                <span class="tdlg-stat ok">
                  <UiIcon name="check" :size="13" />{{
                    t('traitMenu.planOk', { n: plan.converted })
                  }}
                </span>
                <span v-if="plan.lossy.length" class="tdlg-stat warn">
                  <UiIcon name="triangle-alert" :size="13" />{{
                    t('traitMenu.planLossy', { n: plan.lossy.length })
                  }}
                </span>
                <span v-if="plan.options" class="tdlg-stat">
                  <UiIcon name="list" :size="13" />{{
                    t('traitMenu.planOptions', { n: plan.options })
                  }}
                </span>
              </div>
              <div v-if="plan.lossy.length" class="tdlg-table-wrap">
                <table class="tdlg-table">
                  <thead>
                    <tr>
                      <th scope="col">{{ t('traitMenu.colPerson') }}</th>
                      <th scope="col">{{ t('traitMenu.colNow') }}</th>
                      <th scope="col">{{ t('traitMenu.colAfter') }}</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-for="(r, i) in shownLossy" :key="r.personId + ':' + i">
                      <td class="tdlg-who">{{ r.personName || t('personForm.unnamed') }}</td>
                      <td>{{ r.from }}</td>
                      <td :class="{ lost: r.to == null }">
                        {{ r.to == null ? t('traitMenu.cleared') : r.to }}
                      </td>
                    </tr>
                  </tbody>
                </table>
                <div v-if="plan.lossy.length > LOSSY_MAX" class="tdlg-more">
                  {{ t('traitMenu.moreRows', { n: plan.lossy.length - LOSSY_MAX }) }}
                </div>
              </div>
              <div v-else-if="!plan.converted" class="tdlg-quiet">
                {{ t('traitMenu.planEmpty') }}
              </div>
            </template>
            <div v-else-if="error" class="tdlg-err">{{ error }}</div>
          </div>
        </template>

        <div class="tdlg-actions">
          <span class="tdlg-undo">{{ t('dialog.undoHint') }}</span>
          <button type="button" class="btn btn-ghost btn-sm" @click="emit('close')">
            {{ t('dialog.cancel') }}
          </button>
          <button
            v-if="targets.length"
            type="button"
            class="btn btn-sm"
            :class="lost ? 'btn-danger' : 'btn-primary'"
            :disabled="!plan || busy"
            @click="commit"
          >
            <UiIcon name="arrow-right-left" :size="14" />{{
              lost ? t('traitMenu.commitLossy') : t('traitMenu.commit')
            }}
          </button>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<script setup>
// Trait menu → Change type: pick a safe target type, see every value that
// would be approximated or lost (fields:getTypeChangePlan — nothing written),
// then commit as ONE undo step (fields:changeType). Conversions and the plan
// are pure in src/shared/traitConvert.ts.
import { computed, ref, watch } from 'vue'
import { useMainStore } from '../../store/index.js'
import { useI18n } from '../../i18n'
import { useModalA11y } from '../../lib/a11y'
import { toast } from '../../lib/dialogs.js'
import { undoToast } from '../../lib/undoToast.js'
import { fieldLabel } from '../../lib/dataLabels'
import UiIcon from '../ui/UiIcon.js'
import { SLOT_META, typeMeta } from './fieldUi.js'
import { conversionTargets } from '../../../../shared/traitConvert'
import './traitDialog.css'

const LOSSY_MAX = 60

const props = defineProps({ def: { type: Object, required: true } })
const emit = defineEmits(['close'])
const store = useMainStore()
const { t } = useI18n()
const panelEl = ref(null)
useModalA11y(panelEl, { onClose: () => emit('close') })

const targets = computed(() => conversionTargets(props.def))
const to = ref(targets.value[0] || null)
const plan = ref(null)
const error = ref('')
const loading = ref(false)
const busy = ref(false)
const slotLabel = computed(() => SLOT_META.find((s) => s.slot === props.def.slot)?.label || '')
const shownLossy = computed(() => (plan.value?.lossy || []).slice(0, LOSSY_MAX))
const lost = computed(() => (plan.value?.lossy || []).some((r) => r.to == null))

let ask = 0
watch(
  to,
  async (ty) => {
    plan.value = null
    error.value = ''
    if (!ty) return
    const mine = ++ask
    loading.value = true
    const res = await store.previewFieldTypeChange(props.def.id, ty)
    if (mine !== ask) return
    loading.value = false
    if (res.success) plan.value = res.data
    else error.value = res.error || t('traitMenu.failed')
  },
  { immediate: true }
)

async function commit() {
  if (!to.value || busy.value) return
  busy.value = true
  const name = fieldLabel(props.def)
  const res = await store.changeFieldType(props.def.id, to.value)
  busy.value = false
  if (!res.success) {
    toast(res.error || t('traitMenu.failed'), { tone: 'error' })
    return
  }
  undoToast(t('traitMenu.changed', { name, type: typeMeta(to.value).label }), 'fields:changeType')
  emit('close')
}
</script>

<style scoped>
.tdlg-targets {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
  gap: 6px;
}
.tdlg-target {
  display: grid;
  grid-template-columns: auto 1fr;
  grid-template-rows: auto auto;
  column-gap: 8px;
  align-items: center;
  padding: 8px 10px;
  border: 1px solid var(--border);
  border-radius: 10px;
  background: transparent;
  color: var(--t2);
  text-align: left;
  cursor: pointer;
  transition:
    border-color var(--dur) ease,
    background-color var(--dur) ease,
    color var(--dur) ease;
}
.tdlg-target :deep(svg) {
  grid-row: span 2;
}
.tdlg-target-l {
  font-size: 13px;
  font-weight: 700;
  color: var(--t1);
}
.tdlg-target-h {
  font-size: 11.5px;
  color: var(--t3);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.tdlg-target:hover {
  background: var(--hover);
}
.tdlg-target.on {
  border-color: var(--accent);
  background: rgba(var(--accent-rgb), 0.1);
  color: var(--accent-text);
}
.tdlg-plan {
  min-height: 44px;
}
.tdlg-stats {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 14px;
  font-size: 12.5px;
  color: var(--t2);
}
.tdlg-stat {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}
.tdlg-stat.ok {
  color: var(--t1);
}
.tdlg-stat.warn {
  color: var(--danger-text);
}
.tdlg-table-wrap {
  margin-top: 8px;
  max-height: 220px;
  overflow-y: auto;
  border: 1px solid var(--border);
  border-radius: 10px;
}
.tdlg-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12.5px;
}
.tdlg-table th {
  position: sticky;
  top: 0;
  background: var(--elevated);
  color: var(--t3);
  font-size: 11px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.4px;
  text-align: left;
  padding: 6px 10px;
}
.tdlg-table td {
  padding: 5px 10px;
  border-top: 1px solid var(--border);
  color: var(--t2);
}
.tdlg-table td.tdlg-who {
  color: var(--t1);
  font-weight: 600;
}
.tdlg-table td.lost {
  color: var(--danger-text);
  font-style: italic;
}
.tdlg-more,
.tdlg-quiet {
  padding: 6px 10px;
  font-size: 12px;
  color: var(--t3);
}
.tdlg-err {
  font-size: 12.5px;
  color: var(--danger-text);
}
.tdlg-loading {
  display: flex;
  justify-content: center;
  padding: 10px;
}
</style>
