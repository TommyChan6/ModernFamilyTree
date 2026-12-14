<template>
  <!-- Profile → physical age (shared/physicalAge.ts): two clocks — the body's
       and the calendar's — when they disagree, the aging graph, and a soul's
       previous / next life for the reborn. Renders nothing for an ordinary
       life. The host (Special status section) supplies the heading. -->
  <div v-if="w || lives.length" class="pg">
    <div v-if="w" class="pg-age">
      <svg class="pg-clocks" viewBox="0 0 132 60" aria-hidden="true" :class="{ on: swept }">
        <g
          v-for="c in clocks"
          :key="c.key"
          :transform="`translate(${c.cx} 30)`"
          :class="'pg-' + c.key"
        >
          <circle class="pg-track" r="22" />
          <circle
            class="pg-arc"
            r="22"
            pathLength="100"
            :style="{ '--f': c.frac, '--d': c.delay }"
            :transform="c.mirror ? 'rotate(-90) scale(1,-1)' : 'rotate(-90)'"
          />
          <line
            class="pg-hand"
            x1="0"
            y1="0"
            x2="0"
            y2="-15"
            :style="{ '--a': c.angle + 'deg', '--d': c.delay }"
          />
          <circle class="pg-pin" r="2.4" />
        </g>
      </svg>
      <div class="pg-read">
        <div class="pg-main">
          <span class="pg-k">{{ t('physicalAge.body') }}</span>
          <b>{{ mainLine }}</b>
        </div>
        <div class="pg-sub">
          <span class="pg-k">{{ t('physicalAge.calendar') }}</span>
          {{ calLine }}
        </div>
        <div v-if="stateLine" class="pg-state">
          <UiIcon :name="stateLine.icon" :size="13" />{{ stateLine.text }}
        </div>
      </div>
    </div>

    <div v-if="w && input" class="pg-chart">
      <AgingChart :input="input" :ref-year="refYear" />
      <button
        v-if="editId && !store.readOnly"
        type="button"
        class="pg-edit"
        @click="store.openAnomalyEditor({ id: editId })"
      >
        <UiIcon name="pencil" :size="13" />{{ t('physicalAge.editAging') }}
      </button>
    </div>

    <div v-for="l in lives" :key="l.id" class="pg-lives">
      <UiIcon class="pg-lives-ic" name="flame" :size="14" />
      <span class="pg-lives-n">{{
        t('physicalAge.rebirth.lifeOf', { n: l.n, total: l.total })
      }}</span>
      <button v-if="l.prev" type="button" class="pg-life" @click="emit('navigate', l.prev.id)">
        <UiIcon name="arrow-left" :size="12" />
        <span class="pg-life-k">{{ t('physicalAge.rebirth.prev') }}</span>
        <span class="pg-life-n">{{ l.prev.name }}</span>
      </button>
      <button v-if="l.next" type="button" class="pg-life" @click="emit('navigate', l.next.id)">
        <span class="pg-life-k">{{ t('physicalAge.rebirth.next') }}</span>
        <span class="pg-life-n">{{ l.next.name }}</span>
        <UiIcon name="arrow-right" :size="12" />
      </button>
      <span v-if="l.soul != null" class="pg-soul">{{
        t('physicalAge.rebirth.soulAge', { n: l.soul })
      }}</span>
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import UiIcon from '../ui/UiIcon.js'
import AgingChart from './AgingChart.vue'
import { useI18n } from '../../i18n'
import { useMainStore } from '../../store/index.js'
import { useKinship } from '../kinship/useKinship'
import { ageOf } from '../people/peopleLayout.js'
import {
  agingApplies,
  agingInput,
  ageAt,
  physicalAgesAt,
  rebirthLinks
} from '../../../../shared/physicalAge'
import { fmtRate } from '../timeline/TimelineAgeTicks.js'

const props = defineProps({
  personId: { type: String, required: true }
})
const emit = defineEmits(['navigate'])
const { t, locale } = useI18n()
const store = useMainStore()
const kin = useKinship()

const refYear = computed(() => store.currentDate?.year ?? new Date().getFullYear())
const person = computed(() => store.persons.find((p) => p.id === props.personId) || null)
const w = computed(() => store.worldlines.get(props.personId) || null)
const mine = computed(() => store.anomaliesOf.get(props.personId) || [])
const input = computed(() => (person.value ? agingInput(person.value, mine.value) : null))
/** The anomaly that edits this person's aging (the first that can). */
const editId = computed(
  () =>
    mine.value.find((a) => agingApplies(a.kind) && a.person_ids[0] === props.personId)?.id || null
)

// ── The two readings ─────────────────────────────────────────────────────────
const fl = (v) => Math.floor(v + 1e-9)
const reading = computed(() => {
  const wl = w.value
  if (!wl) return null
  const dead = wl.end && wl.death != null && wl.death <= refYear.value
  const Y = refYear.value
  const phys = dead ? wl.end.a : ageAt(wl, Y)
  const cal = dead ? wl.death - wl.birth : Y - wl.birth
  return { dead, phys: phys == null ? null : fl(phys), cal: Math.round(cal) }
})
const mainLine = computed(() => {
  void locale.value
  const r = reading.value
  if (!r || r.phys == null) return '–'
  return r.dead ? t('physicalAge.diedAt', { n: r.phys }) : t('physicalAge.physical', { n: r.phys })
})
const calLine = computed(() => {
  void locale.value
  const r = reading.value
  if (!r) return ''
  if (r.dead)
    return r.cal >= 0
      ? t('physicalAge.calendarLife', { n: r.cal })
      : t('physicalAge.calendarLifeBack', { n: -r.cal })
  return r.cal >= 0
    ? t('physicalAge.sinceBirth', { n: r.cal })
    : t('physicalAge.beforeBirth', { n: -r.cal })
})
const stateLine = computed(() => {
  void locale.value
  const wl = w.value
  if (!wl) return null
  const Y = refYear.value
  if (wl.lost) {
    const j = wl.jumps[wl.jumps.length - 1]
    return {
      icon: 'hourglass',
      text: t('physicalAge.state.lost', { year: fl(j.from), n: fl(j.age) })
    }
  }
  const here = physicalAgesAt(wl, Y)
  if (here.length > 1) {
    return {
      icon: 'copy',
      text: t('physicalAge.state.twice', { n: here.slice(0, -1).map(fl).join(', ') })
    }
  }
  const piece = [...wl.pieces].reverse().find((p) => Y >= p.c0 && Y <= p.c1)
  if (piece && piece.rate === 0 && piece.c1 > piece.c0)
    return {
      icon: 'snowflake',
      text: t('physicalAge.state.frozen', { n: fl(piece.a0), year: fl(piece.c0) })
    }
  if (piece && piece.rate !== 1)
    return { icon: 'gauge', text: t('physicalAge.state.rate', { n: fmtRate(piece.rate) }) }
  if (wl.jumps.length)
    return { icon: 'hourglass', text: t('physicalAge.state.jumps', { n: wl.jumps.length }) }
  return null
})

// ── The two clocks: arcs share a scale, so the gap between them reads ────────
const swept = ref(false)
onMounted(() => requestAnimationFrame(() => (swept.value = true)))
const clocks = computed(() => {
  const r = reading.value
  if (!r) return []
  const phys = r.phys ?? 0
  const cal = Math.abs(r.cal)
  const top = Math.max(1, phys, cal)
  const f = (v) => Math.min(1, v / top) * 0.92
  return [
    { key: 'body', cx: 30, frac: f(phys), angle: f(phys) * 360, delay: '0ms', mirror: false },
    {
      key: 'cal',
      cx: 102,
      frac: f(cal),
      angle: (r.cal < 0 ? -1 : 1) * f(cal) * 360,
      delay: '120ms',
      mirror: r.cal < 0
    }
  ]
})

// ── Rebirth ──────────────────────────────────────────────────────────────────
const nameOf = (id) => kin.personName(id)
const lives = computed(() => {
  void locale.value
  const byId = new Map(store.persons.map((p) => [p.id, p]))
  return rebirthLinks(props.personId, store.anomalies).map((l) => {
    // soul age: the years lived across this life and every one before it
    let soul = 0
    let known = 0
    for (const id of l.lives.slice(0, l.index + 1)) {
      const p = byId.get(id)
      const a = p ? ageOf(p, refYear.value) : null
      if (a != null) {
        soul += a
        known++
      }
    }
    return {
      id: l.id,
      n: l.index + 1,
      total: l.lives.length,
      prev: l.prev ? { id: l.prev, name: nameOf(l.prev) } : null,
      next: l.next ? { id: l.next, name: nameOf(l.next) } : null,
      soul: known > 1 ? soul : null
    }
  })
})
</script>

<style scoped>
.pg {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-bottom: 10px;
}
.pg-age {
  display: flex;
  align-items: center;
  gap: 14px;
}
.pg-clocks {
  width: 132px;
  height: 60px;
  flex-shrink: 0;
}
.pg-track {
  fill: none;
  stroke: var(--border);
  stroke-width: 4;
}
.pg-arc {
  fill: none;
  stroke-width: 4;
  stroke-linecap: round;
  stroke-dasharray: 0 100;
}
.pg-body .pg-arc {
  stroke: var(--accent);
}
.pg-cal .pg-arc {
  stroke: var(--t3);
}
.pg-clocks.on .pg-arc {
  stroke-dasharray: calc(var(--f) * 100) 100;
  transition: stroke-dasharray 1100ms var(--ease-out, ease-out) var(--d);
}
.pg-hand {
  stroke: var(--t1);
  stroke-width: 2;
  stroke-linecap: round;
  transform-box: fill-box;
  transform-origin: 50% 100%;
  transform: rotate(0deg);
}
.pg-clocks.on .pg-hand {
  transform: rotate(var(--a));
  transition: transform 1100ms var(--ease-spring, ease-out) var(--d);
}
.pg-pin {
  fill: var(--t1);
}
.pg-read {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}
.pg-main {
  font-size: 15px;
  color: var(--t1);
}
.pg-sub {
  font-size: 13px;
  color: var(--t2);
}
.pg-k {
  display: inline-block;
  min-width: 70px;
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: var(--t3);
}
.pg-state {
  display: flex;
  align-items: center;
  gap: 5px;
  font-size: 12px;
  color: var(--accent-text);
  margin-top: 2px;
}
.pg-chart {
  position: relative;
  border: 1px solid var(--border);
  border-radius: var(--r-md, 10px);
  padding: 6px 8px 2px;
}
.pg-edit {
  position: absolute;
  top: 6px;
  right: 8px;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: var(--ctl-xs, 24px);
  padding: 0 9px;
  border: 1px solid var(--border);
  border-radius: 999px;
  background: var(--bg-elev, var(--elevated));
  color: var(--t2);
  font-size: 11.5px;
  font-weight: 650;
  cursor: pointer;
}
.pg-edit:hover {
  color: var(--t1);
  background: var(--hover);
}
.pg-lives {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  font-size: 12.5px;
  color: var(--t2);
}
.pg-lives-ic {
  color: var(--accent-text);
}
.pg-lives-n {
  font-weight: 700;
  color: var(--t1);
}
.pg-life {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: var(--ctl-xs, 24px);
  padding: 0 9px;
  border: 1px dashed var(--border-strong);
  border-radius: 999px;
  background: transparent;
  color: var(--t1);
  font-size: 12px;
  cursor: pointer;
}
.pg-life:hover {
  background: var(--hover);
}
.pg-life-k {
  color: var(--t3);
  font-size: 11px;
  font-weight: 700;
}
.pg-soul {
  margin-left: auto;
  font-size: 12px;
  color: var(--t3);
  font-variant-numeric: tabular-nums;
}
@media (prefers-reduced-motion: reduce) {
  .pg-clocks.on .pg-arc,
  .pg-clocks.on .pg-hand {
    transition: none;
  }
}
</style>
