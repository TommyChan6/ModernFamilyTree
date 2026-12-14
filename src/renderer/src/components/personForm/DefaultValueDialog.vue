<template>
  <Teleport to="body">
    <div class="tdlg-backdrop ink-veil" @click.self="emit('close')">
      <form
        ref="panelEl"
        class="tdlg dvd ink-mount ink-unroll"
        role="dialog"
        aria-modal="true"
        aria-labelledby="dvd-title"
        tabindex="-1"
        @submit.prevent="save"
      >
        <div class="tdlg-head">
          <span class="tdlg-ic" aria-hidden="true"><UiIcon name="pin" :size="17" /></span>
          <div class="tdlg-head-text">
            <div id="dvd-title" class="tdlg-title">
              {{ t('traitMenu.defaultTitle', { name: fieldLabel(def) }) }}
            </div>
            <div class="tdlg-hint">
              {{ t('traitMenu.defaultHint', { noun: nounLabel(store.noun).toLowerCase() }) }}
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

        <!-- the trait's own input, so the default is whatever a value can be -->
        <div class="dvd-input">
          <FieldInput
            :def="def"
            :model-value="value"
            :aria-label="t('traitMenu.defaultValue')"
            :placeholder="t('traitMenu.defaultPh')"
            @update:model-value="value = $event"
          />
        </div>
        <p class="tdlg-note">
          <UiIcon name="info" :size="12" />{{ t('traitMenu.defaultExisting') }}
        </p>

        <div class="tdlg-actions">
          <button
            v-if="had"
            type="button"
            class="btn btn-ghost btn-sm dvd-clear"
            :disabled="busy"
            @click="clear"
          >
            <UiIcon name="eraser" :size="14" />{{ t('traitMenu.defaultClear') }}
          </button>
          <span class="tdlg-undo"></span>
          <button type="button" class="btn btn-ghost btn-sm" @click="emit('close')">
            {{ t('dialog.cancel') }}
          </button>
          <button type="submit" class="btn btn-primary btn-sm" :disabled="busy">
            {{ t('dialog.save') }}
          </button>
        </div>
      </form>
    </div>
  </Teleport>
</template>

<script setup>
// Trait menu → Default value: the value every new person starts with
// (FieldDef.default_value; persons:create / createMany pre-fill it, the Add
// form shows it pre-filled). Edited with the trait's own input. One undo step.
import { ref } from 'vue'
import { useMainStore } from '../../store/index.js'
import { useI18n } from '../../i18n'
import { useModalA11y } from '../../lib/a11y'
import { toast } from '../../lib/dialogs.js'
import { fieldLabel, nounLabel } from '../../lib/dataLabels'
import UiIcon from '../ui/UiIcon.js'
import FieldInput from './FieldInput.vue'
import './traitDialog.css'

const props = defineProps({ def: { type: Object, required: true } })
const emit = defineEmits(['close'])
const store = useMainStore()
const { t } = useI18n()
const panelEl = ref(null)
useModalA11y(panelEl, { onClose: () => emit('close') })

const clone = (v) => (v == null ? null : JSON.parse(JSON.stringify(v)))
const had = props.def.default_value != null
const value = ref(clone(props.def.default_value ?? null))
const busy = ref(false)

async function write(v) {
  busy.value = true
  const res = await store.setFieldDefault(props.def.id, v)
  busy.value = false
  if (!res.success) {
    toast(res.error || t('traitMenu.failed'), { tone: 'error' })
    return false
  }
  return true
}

async function save() {
  if (await write(value.value)) {
    toast(
      value.value == null
        ? t('traitMenu.defaultCleared', { name: fieldLabel(props.def) })
        : t('traitMenu.defaultSaved', { name: fieldLabel(props.def) }),
      { tone: 'success' }
    )
    emit('close')
  }
}

async function clear() {
  if (await write(null)) {
    toast(t('traitMenu.defaultCleared', { name: fieldLabel(props.def) }), { tone: 'success' })
    emit('close')
  }
}
</script>

<style scoped>
.dvd {
  width: min(440px, calc(100vw - 32px));
}
.dvd-input {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.dvd-clear {
  color: var(--t2);
}
</style>
