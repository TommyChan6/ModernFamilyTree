// Feeds the Time slider's year to smart tags that follow it (rule.asOf):
// store.smartAsOfYear = the scrubbed WHOLE year while time travel is on, else
// null. Bucketing to whole years means playback / a scrub re-evaluates those
// tags at most once per year crossed (the store caches each year). Called
// once from App.vue — the store can't import useAsOf (it imports the store).
import { watch } from 'vue'
import { useMainStore } from '../../store/index.js'
import { useAsOf } from '../timeframes/useAsOf'

export function useSmartTagTime() {
  const store = useMainStore()
  const asOf = useAsOf()
  watch(
    () => (asOf.year.value == null ? null : Math.floor(asOf.year.value)),
    (y) => {
      if (store.smartAsOfYear !== y) store.smartAsOfYear = y
    },
    { immediate: true }
  )
}
