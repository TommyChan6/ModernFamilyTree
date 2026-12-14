<template>
  <!-- The display-calendar chip (Timeline toolbar, Time slider): which calendar
       the project's dates are SHOWN in. Only there once the project has a
       custom calendar. Switching re-labels the axis; nothing moves. -->
  <div v-if="store.calendars.length" class="cs" :class="{ custom: !!store.displayCalendar }">
    <UiIcon class="cs-ic" name="calendar-days" :size="14" />
    <select
      class="cs-select"
      :value="store.displayCalendar ? store.displayCalendar.key : 'gregorian'"
      :aria-label="t('calendars.switch.label')"
      :title="t('calendars.switch.label')"
      @change="store.setDisplayCalendar($event.target.value)"
    >
      <option value="gregorian">{{ t('calendars.gregorian') }}</option>
      <option v-for="c in store.calendars" :key="c.key" :value="c.key">{{ c.name }}</option>
    </select>
    <button
      type="button"
      class="cs-edit"
      :title="t('calendars.menu')"
      :aria-label="t('calendars.menu')"
      @click="store.openCalendars({ focusId: store.displayCalendar?.id })"
    >
      <UiIcon name="settings-2" :size="13" />
    </button>
  </div>
</template>

<script setup>
import { useMainStore } from '../../store/index.js'
import { useI18n } from '../../i18n'
import UiIcon from '../ui/UiIcon.js'

const store = useMainStore()
const { t } = useI18n()
</script>

<style scoped>
.cs {
  display: inline-flex;
  align-items: center;
  height: var(--ctl-sm);
  padding: 0 2px 0 8px;
  gap: 4px;
  border: 1px solid var(--border);
  border-radius: 999px;
  background: var(--elevated);
  color: var(--t2);
  flex: none;
}
.cs.custom {
  border-color: rgba(var(--accent-rgb), 0.45);
  color: var(--accent-text);
}
.cs-ic {
  flex: none;
}
.cs-select {
  max-width: 150px;
  width: auto;
  height: 100%;
  padding: 0 20px 0 2px;
  border: 0;
  background-color: transparent;
  background-position: right 4px center;
  box-shadow: none;
  line-height: 1;
  text-overflow: ellipsis;
  color: inherit;
  font: inherit;
  font-size: var(--fs-sm);
  font-weight: 600;
  cursor: pointer;
  outline: none;
}
.cs-select:focus-visible {
  outline: 2px solid var(--focus-color);
  outline-offset: 2px;
  border-radius: var(--r-sm);
}
.cs-select option {
  color: var(--t1);
  background: var(--surface);
}
.cs-edit {
  display: grid;
  place-items: center;
  width: calc(var(--ctl-sm) - 6px);
  height: calc(var(--ctl-sm) - 6px);
  border: 0;
  border-radius: 999px;
  background: transparent;
  color: var(--t2);
  cursor: pointer;
}
.cs-edit:hover {
  background: var(--hover);
  color: var(--t1);
}
</style>
