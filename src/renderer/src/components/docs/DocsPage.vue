<template>
  <Teleport to="body">
    <Transition name="dpage">
      <div
        v-if="store.docsPageOpen && store.authUser"
        class="dp-root"
        role="dialog"
        aria-modal="true"
        :aria-label="t('docs.page.title')"
      >
        <InkBackdrop watermark="典籍" />

        <!-- ── Top bar ─────────────────────────────────────────────────── -->
        <header class="dp-topbar">
          <button type="button" class="dp-back" @click="close">
            <UiIcon class="dp-back-arrow" name="arrow-left" :size="16" />
            <span class="dp-back-label">{{ t('docs.page.back') }}</span>
          </button>
          <span class="dp-sep" aria-hidden="true"></span>
          <button type="button" class="dp-brand" :aria-label="t('docs.page.home')" @click="go('')">
            <span class="dp-mark" aria-hidden="true">
              <UiIcon name="book-open" :size="16" />
            </span>
            <span class="dp-brand-name">{{ t('docs.page.title') }}</span>
            <span class="dp-brand-sub">{{ t('docs.page.eyebrow') }}</span>
          </button>
          <button
            type="button"
            class="dp-menu-btn"
            :aria-expanded="navOpen"
            :aria-label="t('docs.page.menuToggle')"
            :title="t('docs.page.menuToggle')"
            @click="navOpen = !navOpen"
          >
            <UiIcon name="list-tree" :size="17" />
          </button>
        </header>

        <div class="dp-body">
          <!-- ── Contents (left) ──────────────────────────────────────── -->
          <nav class="dp-nav" :class="{ open: navOpen }" :aria-label="t('docs.page.chapters')">
            <SearchField
              ref="searchRef"
              v-model="query"
              class="dp-search"
              size="md"
              :placeholder="t('docs.page.searchPh')"
              :aria-label="t('docs.page.search')"
              @keydown="onSearchKey"
            />
            <div ref="navListRef" class="dp-nav-list">
              <span
                class="dp-nav-pill"
                :class="{ on: navPill.on }"
                aria-hidden="true"
                :style="{ transform: `translateY(${navPill.y}px)`, height: navPill.h + 'px' }"
              ></span>
              <button
                type="button"
                class="dp-nav-home"
                :class="{ active: !topicId && !query }"
                :data-nav="'home'"
                @click="go('')"
              >
                <UiIcon name="house" :size="15" />{{ t('docs.page.home') }}
              </button>
              <section v-for="ch in DOC_CHAPTERS" :key="ch.id" class="dp-nav-ch">
                <h3 class="dp-nav-ch-title">
                  <UiIcon :name="ch.icon" :size="13" />{{ t(`docs.chapters.${ch.id}.title`) }}
                </h3>
                <button
                  v-for="tp in topicsOf(ch.id)"
                  :key="tp.id"
                  type="button"
                  class="dp-nav-topic"
                  :class="{ active: topicId === tp.id && !query }"
                  :data-nav="tp.id"
                  :aria-current="topicId === tp.id && !query ? 'page' : undefined"
                  @click="go(tp.id)"
                >
                  <UiIcon class="dp-nav-ic" :name="tp.icon" :size="15" />
                  <span class="dp-nav-label">{{ t(`docs.topics.${tp.id}.title`) }}</span>
                  <span v-if="tp.advanced" class="dp-nav-lab" :title="t('docs.page.advancedHint')"
                    ><UiIcon name="flask-conical" :size="12"
                  /></span>
                </button>
              </section>
            </div>
          </nav>
          <!-- eslint-disable-next-line vuejs-accessibility/click-events-have-key-events, vuejs-accessibility/no-static-element-interactions -->
          <div
            v-if="navOpen"
            class="dp-nav-scrim"
            aria-hidden="true"
            @click.self="navOpen = false"
          ></div>

          <!-- ── Reading pane ─────────────────────────────────────────── -->
          <main ref="scrollRef" class="dp-scroll" @scroll.passive="onScroll">
            <Transition :name="dir < 0 ? 'dp-back' : 'dp-fwd'" mode="out-in">
              <!-- Search results -->
              <div v-if="query.trim()" key="search" class="dp-page dp-results">
                <p class="eyebrow dp-results-count" role="status">
                  {{ t('docs.page.results', { n: hits.length }) }}
                </p>
                <p v-if="!hits.length" class="dp-empty">
                  <UiIcon name="search" :size="28" />
                  {{ t('docs.page.noResults', { q: query.trim() }) }}
                </p>
                <ol v-else class="dp-hits">
                  <li v-for="(h, i) in hits" :key="h.topic" :style="{ '--i': Math.min(i, 10) }">
                    <button
                      type="button"
                      class="dp-hit"
                      :class="{ focus: hitIndex === i }"
                      @click="go(h.topic + (h.section ? '#' + h.section : ''))"
                      @pointerenter="hitIndex = i"
                    >
                      <span class="dp-hit-ic"
                        ><UiIcon :name="topicById(h.topic).icon" :size="18"
                      /></span>
                      <span class="dp-hit-text">
                        <span class="dp-hit-title">
                          <template v-for="(part, k) in mark(titleOf(h.topic))" :key="k">
                            <mark v-if="part.hit">{{ part.s }}</mark
                            ><template v-else>{{ part.s }}</template>
                          </template>
                          <span v-if="h.section" class="dp-hit-sec">
                            › {{ t(`docs.topics.${h.topic}.sections.${h.section}.title`) }}</span
                          >
                        </span>
                        <span class="dp-hit-ex">
                          <template v-for="(part, k) in mark(h.excerpt)" :key="k">
                            <mark v-if="part.hit">{{ part.s }}</mark
                            ><template v-else>{{ part.s }}</template>
                          </template>
                        </span>
                      </span>
                      <UiIcon class="dp-hit-go" name="corner-down-left" :size="15" />
                    </button>
                  </li>
                </ol>
              </div>

              <!-- Home -->
              <div v-else-if="!topic" key="home" class="dp-page dp-home">
                <section class="dp-hero">
                  <svg class="dp-threads" viewBox="0 0 600 140" aria-hidden="true">
                    <path
                      class="dp-thread a"
                      d="M-10 100 C 90 20, 190 20, 290 80 S 490 140, 610 40"
                    />
                    <path
                      class="dp-thread b"
                      d="M-10 40 C 110 120, 210 120, 310 60 S 500 0, 610 100"
                    />
                    <circle class="dp-knot" cx="300" cy="70" r="5" />
                  </svg>
                  <p class="eyebrow dp-hero-eyebrow">{{ t('docs.page.eyebrow') }}</p>
                  <h1 class="dp-hero-title">{{ t('docs.page.homeTitle') }}</h1>
                  <p class="dp-hero-lead">{{ t('docs.page.homeLead') }}</p>
                  <button
                    v-if="viewTopic"
                    type="button"
                    class="dp-continue"
                    @click="go(viewTopic.id)"
                  >
                    <span class="dp-continue-ic"><UiIcon :name="viewTopic.icon" :size="20" /></span>
                    <span class="dp-continue-text">
                      <span class="dp-continue-eyebrow">{{ t('docs.page.youAreIn') }}</span>
                      <span class="dp-continue-title">{{
                        t('docs.page.readAbout', { name: titleOf(viewTopic.id) })
                      }}</span>
                    </span>
                    <UiIcon class="dp-continue-go" name="arrow-right" :size="16" />
                  </button>
                </section>

                <div class="dp-chapters">
                  <article
                    v-for="(ch, i) in DOC_CHAPTERS"
                    :key="ch.id"
                    class="dp-ch-card"
                    :style="{ '--i': i }"
                    @pointermove="spot"
                  >
                    <header class="dp-ch-head">
                      <span class="dp-ch-ic"><UiIcon :name="ch.icon" :size="20" /></span>
                      <span>
                        <h2 class="dp-ch-title">{{ t(`docs.chapters.${ch.id}.title`) }}</h2>
                        <span class="dp-ch-count">{{
                          t('docs.page.topicCount', { n: topicsOf(ch.id).length })
                        }}</span>
                      </span>
                    </header>
                    <p class="dp-ch-desc">{{ t(`docs.chapters.${ch.id}.desc`) }}</p>
                    <ul class="dp-ch-topics">
                      <li v-for="tp in topicsOf(ch.id)" :key="tp.id">
                        <button type="button" class="dp-ch-topic" @click="go(tp.id)">
                          <UiIcon :name="tp.icon" :size="13" />{{ titleOf(tp.id) }}
                        </button>
                      </li>
                    </ul>
                  </article>
                </div>
              </div>

              <!-- A topic -->
              <article v-else :key="topic.id" class="dp-page dp-article">
                <nav class="dp-crumbs" :aria-label="t('docs.page.chapters')">
                  <button type="button" class="dp-crumb" @click="go('')">
                    {{ t('docs.page.home') }}
                  </button>
                  <UiIcon name="chevron-right" :size="13" />
                  <span>{{ t(`docs.chapters.${topic.chapter}.title`) }}</span>
                </nav>

                <header class="dp-head">
                  <span class="dp-badge" aria-hidden="true">
                    <svg class="dp-badge-ring" viewBox="0 0 64 64">
                      <rect x="2" y="2" width="60" height="60" rx="18" />
                    </svg>
                    <UiIcon :name="topic.icon" :size="28" />
                  </span>
                  <div class="dp-head-text">
                    <h1 class="dp-title">{{ titleOf(topic.id) }}</h1>
                    <p class="dp-summary">{{ t(`docs.topics.${topic.id}.summary`) }}</p>
                    <div class="dp-meta">
                      <span class="dp-meta-chip"
                        ><UiIcon name="clock" :size="13" />{{
                          t('docs.page.minutes', { n: readMinutes })
                        }}</span
                      >
                      <span
                        v-if="topic.advanced"
                        class="dp-meta-chip lab"
                        :title="t('docs.page.advancedHint')"
                        ><UiIcon name="flask-conical" :size="13" />{{
                          t('docs.page.advanced')
                        }}</span
                      >
                      <button
                        v-if="tryTarget"
                        type="button"
                        class="btn btn-primary btn-sm dp-try"
                        :disabled="!tryTarget.ok"
                        :title="
                          tryTarget.ok ? t('docs.page.tryItHint') : t('docs.page.advancedHint')
                        "
                        @click="runTry"
                      >
                        <UiIcon name="play" :size="13" />{{ t('docs.page.tryIt') }}
                      </button>
                    </div>
                  </div>
                </header>

                <section
                  v-for="(sec, si) in sections"
                  :id="'dp-sec-' + sec.id"
                  :key="sec.id"
                  :ref="(el) => (secEls[si] = el)"
                  class="dp-sec"
                  :class="{ flash: flashId === sec.id }"
                  :style="{ '--i': si }"
                >
                  <h2 class="dp-sec-title">
                    <button
                      type="button"
                      class="dp-anchor"
                      :title="t('docs.page.copyLink')"
                      :aria-label="t('docs.page.copyLink')"
                      @click="copySection(sec)"
                    >
                      <UiIcon name="hash" :size="15" />
                    </button>
                    {{ sec.title }}
                  </h2>
                  <p v-for="(para, k) in sec.body" :key="'p' + k" class="dp-p">
                    <DocsInline :text="para" @go="go" />
                  </p>
                  <ol v-if="sec.steps.length" class="dp-steps">
                    <li v-for="(st, k) in sec.steps" :key="'s' + k" class="dp-step">
                      <span class="dp-step-n" aria-hidden="true">{{ k + 1 }}</span>
                      <span class="dp-step-text"><DocsInline :text="st" @go="go" /></span>
                    </li>
                  </ol>
                  <div v-if="sec.keys.length" class="dp-keys" role="table" :aria-label="sec.title">
                    <div v-for="(row, k) in sec.keys" :key="'k' + k" class="dp-key-row" role="row">
                      <span class="dp-key-caps" role="cell">
                        <template v-for="(cap, c) in splitKeys(row[0])" :key="c">
                          <span v-if="c" class="dp-key-or" aria-hidden="true">·</span>
                          <kbd>{{ cap }}</kbd>
                        </template>
                      </span>
                      <span class="dp-key-what" role="cell"
                        ><DocsInline :text="row[1]" @go="go"
                      /></span>
                    </div>
                  </div>
                  <aside v-for="(tip, k) in sec.tips" :key="'t' + k" class="dp-tip">
                    <span class="dp-tip-ic" aria-hidden="true"
                      ><UiIcon name="lightbulb" :size="16"
                    /></span>
                    <span>
                      <span class="dp-tip-label">{{ t('docs.page.tips') }}</span>
                      <DocsInline :text="tip" @go="go" />
                    </span>
                  </aside>
                </section>

                <section v-if="related.length" class="dp-related">
                  <h2 class="eyebrow">{{ t('docs.page.related') }}</h2>
                  <div class="dp-related-grid">
                    <button
                      v-for="r in related"
                      :key="r.ref"
                      type="button"
                      class="dp-rel"
                      @click="go(r.ref)"
                      @pointermove="spot"
                    >
                      <span class="dp-rel-ic"><UiIcon :name="r.icon" :size="17" /></span>
                      <span class="dp-rel-text">
                        <span class="dp-rel-title">{{ r.title }}</span>
                        <span class="dp-rel-sum">{{ r.summary }}</span>
                      </span>
                    </button>
                  </div>
                </section>

                <footer class="dp-pager">
                  <button
                    v-if="pager.prev"
                    type="button"
                    class="dp-pg prev"
                    @click="go(pager.prev.id)"
                  >
                    <span class="dp-pg-dir"
                      ><UiIcon name="arrow-left" :size="14" />{{ t('docs.page.prev') }}</span
                    >
                    <span class="dp-pg-title">{{ titleOf(pager.prev.id) }}</span>
                  </button>
                  <button
                    v-if="pager.next"
                    type="button"
                    class="dp-pg next"
                    @click="go(pager.next.id)"
                  >
                    <span class="dp-pg-dir"
                      >{{ t('docs.page.next') }}<UiIcon name="arrow-right" :size="14"
                    /></span>
                    <span class="dp-pg-title">{{ titleOf(pager.next.id) }}</span>
                  </button>
                </footer>
                <p class="dp-feedback">
                  {{ t('docs.page.feedback') }}
                  <button type="button" class="btn btn-ghost btn-xs" @click="openFeedback">
                    <UiIcon name="mail" :size="13" />{{ t('docs.page.feedbackBtn') }}
                  </button>
                </p>
              </article>
            </Transition>
          </main>

          <!-- ── On this page (right) ─────────────────────────────────── -->
          <aside
            v-if="topic && !query.trim()"
            class="dp-toc"
            :aria-label="t('docs.page.onThisPage')"
          >
            <p class="eyebrow">{{ t('docs.page.onThisPage') }}</p>
            <div class="dp-toc-list">
              <span
                class="dp-toc-bar"
                aria-hidden="true"
                :style="{ transform: `translateY(${activeSec * 30}px)` }"
              ></span>
              <button
                v-for="(sec, si) in sections"
                :key="sec.id"
                type="button"
                class="dp-toc-item"
                :class="{ active: activeSec === si }"
                @click="scrollToSection(sec.id)"
              >
                {{ sec.title }}
              </button>
            </div>
          </aside>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup>
import { computed, nextTick, reactive, ref, watch, onMounted, onUnmounted } from 'vue'
import { useMainStore } from '../../store/index.js'
import { useI18n } from '../../i18n'
import { singleKeyAllowed } from '../../lib/shortcuts'
import { toast } from '../../lib/dialogs.js'
import UiIcon from '../ui/UiIcon.js'
import SearchField from '../ui/SearchField.vue'
import InkBackdrop from '../ui/InkBackdrop.vue'
import DocsInline from './DocsInline.vue'
import {
  DOC_CHAPTERS,
  DOC_TOPICS,
  VIEW_TOPIC,
  topicById,
  topicsOf,
  splitTopicRef,
  neighbours,
  searchDocs,
  plainText,
  foldText
} from './docsCatalog'

// The full-screen Documentation page (store.docsPageOpen / openDocs(topic)).
// Left: search + contents; middle: home, a topic, or search results; right:
// "On this page" with a scroll spy. Text comes from the locales
// (docs.topics.*), structure from docsCatalog.ts.
const store = useMainStore()
const { t, locale } = useI18n()

const topicId = ref('')
const query = ref('')
const dir = ref(1)
const navOpen = ref(false)
const flashId = ref('')
const activeSec = ref(0)
const hitIndex = ref(0)
const scrollRef = ref(null)
const searchRef = ref(null)
const navListRef = ref(null)
const secEls = []

const topic = computed(() => (topicId.value ? topicById(topicId.value) : null))
const titleOf = (id) => t(`docs.topics.${id}.title`)

// ── Navigation ──────────────────────────────────────────────────────────────
const ORDER = DOC_TOPICS.map((d) => d.id)
const rank = (id) => (id ? ORDER.indexOf(id) : -1)

async function go(ref) {
  const { topic: id, section } = ref ? splitTopicRef(ref) : { topic: '', section: null }
  if (ref && !id) return
  navOpen.value = false
  const leavingSearch = !!query.value.trim()
  dir.value = leavingSearch ? 1 : rank(id || '') >= rank(topicId.value) ? 1 : -1
  query.value = ''
  const same = id === topicId.value && !leavingSearch
  topicId.value = id || ''
  if (!same) {
    // Wait for the out-in transition to swap the page in before scrolling.
    await nextTick()
    await new Promise((r) => setTimeout(r, section ? 260 : 0))
  }
  if (section) scrollToSection(section)
  else if (!same) scrollRef.value?.scrollTo({ top: 0 })
}

function scrollToSection(id) {
  const el = scrollRef.value?.querySelector(`#dp-sec-${id}`)
  if (!el) return
  scrollRef.value.scrollTo({ top: el.offsetTop - 18, behavior: 'smooth' })
  flashId.value = ''
  requestAnimationFrame(() => (flashId.value = id))
  setTimeout(() => {
    if (flashId.value === id) flashId.value = ''
  }, 1400)
}

function close() {
  store.closeDocs()
}

// Opened (or re-pointed) from elsewhere: store.openDocs('graph#layouts').
watch(
  () => [store.docsPageOpen, store.docsTopic],
  async ([open]) => {
    if (!open) return
    navOpen.value = false
    query.value = ''
    const want = store.docsTopic
    store.docsTopic = ''
    await nextTick()
    go(want || '')
    placeNavPill()
  }
)

// ── Contents pill (glides to the active entry) ──────────────────────────────
const navPill = reactive({ on: false, y: 0, h: 0 })
function placeNavPill() {
  nextTick(() => {
    const list = navListRef.value
    if (!list) return
    const key = query.value.trim() ? null : topicId.value || 'home'
    const btn = key ? list.querySelector(`[data-nav="${key}"]`) : null
    if (!btn) {
      navPill.on = false
      return
    }
    navPill.on = true
    navPill.y = btn.offsetTop
    navPill.h = btn.offsetHeight
    // Keep the active entry in view in a long contents list.
    const nav = list.parentElement
    if (
      nav &&
      (btn.offsetTop < nav.scrollTop || btn.offsetTop > nav.scrollTop + nav.clientHeight - 60)
    )
      btn.scrollIntoView({ block: 'center', behavior: 'smooth' })
  })
}
watch([topicId, query, locale], placeNavPill)

// ── A topic's content ───────────────────────────────────────────────────────
const asList = (v) => (Array.isArray(v) ? v : [])
function sectionsOf(id) {
  const tp = topicById(id)
  if (!tp) return []
  return tp.sections.map((sid) => {
    const base = `docs.topics.${id}.sections.${sid}`
    const node = t(base)
    const obj = node && typeof node === 'object' ? node : {}
    return {
      id: sid,
      title: typeof obj.title === 'string' ? obj.title : sid,
      body: asList(obj.body),
      steps: asList(obj.steps),
      tips: asList(obj.tips),
      keys: asList(obj.keys).filter((r) => Array.isArray(r) && r.length >= 2)
    }
  })
}
const sections = computed(() => (topic.value ? sectionsOf(topic.value.id) : []))

function readingText(id) {
  return sectionsOf(id)
    .map((s) =>
      [s.title, ...s.body, ...s.steps, ...s.tips, ...s.keys.map((r) => r.join(' '))]
        .map(plainOf)
        .join(' ')
    )
    .join(' ')
}
const readMinutes = computed(() => {
  if (!topic.value) return 1
  const text = readingText(topic.value.id)
  const cjk = (text.match(/[㐀-鿿]/g) || []).length
  const words = text
    .replace(/[㐀-鿿]/g, ' ')
    .split(/\s+/)
    .filter(Boolean).length
  return Math.max(1, Math.round(words / 200 + cjk / 400))
})

const related = computed(() =>
  (topic.value?.related || [])
    .map((ref) => {
      const { topic: id, section } = splitTopicRef(ref)
      if (!id) return null
      return {
        ref,
        icon: topicById(id).icon,
        title: section
          ? `${titleOf(id)} › ${t(`docs.topics.${id}.sections.${section}.title`)}`
          : titleOf(id),
        summary: t(`docs.topics.${id}.summary`)
      }
    })
    .filter(Boolean)
)
const pager = computed(() =>
  topic.value ? neighbours(topic.value.id) : { prev: null, next: null }
)

const viewTopic = computed(() => {
  const id = VIEW_TOPIC[store.activeView]
  return id ? topicById(id) : null
})

function splitKeys(s) {
  return String(s)
    .split(' · ')
    .map((x) => x.trim())
    .filter(Boolean)
}

async function copySection(sec) {
  const label = `${t('docs.page.title')} › ${titleOf(topic.value.id)} › ${sec.title}`
  try {
    await navigator.clipboard.writeText(label)
    toast(t('docs.page.copied'), { tone: 'success', icon: 'hash' })
  } catch {
    /* clipboard unavailable — nothing to do */
  }
  scrollToSection(sec.id)
}

// ── "Try it" ────────────────────────────────────────────────────────────────
const TRY_ACTIONS = {
  projectsPage: () => store.toggleProjectsPage(true),
  browse: () => store.toggleBrowsePage(true),
  styleStudio: () => store.toggleSettings(true, { layer: 'view' }),
  settings: () => store.toggleAppSettings(true),
  userPage: () => store.openUserPage(),
  newPerson: () => store.openForm(),
  fingerprint: () => store.openFingerprint(store.activeProjectId),
  palette: () =>
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true }))
}
const tryTarget = computed(() => {
  const tr = topic.value?.try
  if (!tr) return null
  if ('view' in tr) return { ok: store.caps.views.includes(tr.view), tr }
  const needsEdit = tr.action === 'newPerson'
  return { ok: !!TRY_ACTIONS[tr.action] && !(needsEdit && store.readOnly), tr }
})
function runTry() {
  const target = tryTarget.value
  if (!target?.ok) return
  const tr = target.tr
  close()
  if ('view' in tr) store.activeView = tr.view
  else setTimeout(() => TRY_ACTIONS[tr.action]?.(), 60)
}

function openFeedback() {
  close()
  store.openAppSettings('feedback')
}

// ── Search ──────────────────────────────────────────────────────────────────
// Plain text of a docs string; a bare [[topic#section]] link reads as its title.
function plainOf(str) {
  return plainText(str, (to) => {
    const [id, sec] = to.split('#')
    return sec ? t(`docs.topics.${id}.sections.${sec}.title`) : titleOf(id)
  })
}
function textOf(id) {
  return {
    title: titleOf(id),
    summary: t(`docs.topics.${id}.summary`),
    sections: sectionsOf(id).map((s) => ({
      id: s.id,
      title: s.title,
      text: [...s.body, ...s.steps, ...s.tips, ...s.keys.map((r) => r.join(' — '))]
        .map(plainOf)
        .join(' ')
    }))
  }
}
const hits = computed(() => {
  void locale.value
  return query.value.trim() ? searchDocs(query.value, textOf) : []
})
watch(query, (q, old) => {
  hitIndex.value = 0
  if (q.trim() && !old?.trim()) dir.value = 1
  else if (!q.trim() && old?.trim()) dir.value = -1
})

/** Split a string into matched / unmatched parts for <mark> highlighting. */
function mark(s) {
  const words = foldText(query.value).split(/\s+/).filter(Boolean)
  const str = String(s ?? '')
  if (!words.length) return [{ s: str, hit: false }]
  const f = foldText(str)
  // Folding only removes combining marks, so positions line up for the
  // precomposed text the locales use.
  const ranges = []
  for (const w of words) {
    let at = f.indexOf(w)
    while (at >= 0) {
      ranges.push([at, at + w.length])
      at = f.indexOf(w, at + w.length)
    }
  }
  if (!ranges.length || f.length !== str.length) return [{ s: str, hit: false }]
  ranges.sort((a, b) => a[0] - b[0])
  const out = []
  let pos = 0
  for (const [a, b] of ranges) {
    if (a < pos) continue
    if (a > pos) out.push({ s: str.slice(pos, a), hit: false })
    out.push({ s: str.slice(a, b), hit: true })
    pos = b
  }
  if (pos < str.length) out.push({ s: str.slice(pos), hit: false })
  return out
}

function onSearchKey(e) {
  if (!query.value.trim() || !hits.value.length) return
  if (e.key === 'ArrowDown') {
    e.preventDefault()
    hitIndex.value = (hitIndex.value + 1) % hits.value.length
  } else if (e.key === 'ArrowUp') {
    e.preventDefault()
    hitIndex.value = (hitIndex.value - 1 + hits.value.length) % hits.value.length
  } else if (e.key === 'Enter') {
    e.preventDefault()
    const h = hits.value[hitIndex.value]
    if (h) {
      go(h.topic + (h.section ? '#' + h.section : ''))
      // Hand the keyboard to the page so [ ] and Esc work on the result.
      e.target?.blur?.()
    }
  }
}

// ── Scroll spy ──────────────────────────────────────────────────────────────
let spyRaf = 0
function onScroll() {
  if (spyRaf) return
  spyRaf = requestAnimationFrame(() => {
    spyRaf = 0
    const sc = scrollRef.value
    if (!sc || !sections.value.length) return
    const y = sc.scrollTop + 120
    let idx = 0
    secEls.forEach((el, i) => {
      if (el && el.offsetTop <= y) idx = i
    })
    // At the very bottom the last section is the one being read.
    if (sc.scrollTop + sc.clientHeight >= sc.scrollHeight - 4) idx = sections.value.length - 1
    activeSec.value = idx
  })
}
watch(topicId, () => {
  activeSec.value = 0
  secEls.length = 0
})

// A soft spotlight that follows the pointer across cards (CSS vars only).
function spot(e) {
  const el = e.currentTarget
  const r = el.getBoundingClientRect()
  el.style.setProperty('--mx', `${e.clientX - r.left}px`)
  el.style.setProperty('--my', `${e.clientY - r.top}px`)
}

// ── Keys ────────────────────────────────────────────────────────────────────
function onKeydown(e) {
  if (!store.docsPageOpen || store.curtain.active) return
  if (document.querySelector('.dh-backdrop, .cm-panel')) return
  const el = e.target
  const typing =
    el &&
    (el.tagName === 'INPUT' ||
      el.tagName === 'TEXTAREA' ||
      el.tagName === 'SELECT' ||
      el.isContentEditable)
  if (e.key === 'Escape') {
    const inSearch = typing && el.closest?.('.dp-search')
    if (navOpen.value) navOpen.value = false
    else if (inSearch && query.value) query.value = ''
    else if (!typing || inSearch) close()
    return
  }
  if (typing) return
  if ((e.key === '/' || e.key === '?') && singleKeyAllowed(e)) {
    e.preventDefault()
    searchRef.value?.focus()
  } else if (topic.value && singleKeyAllowed(e) && (e.key === '[' || e.key === ']')) {
    const n = e.key === ']' ? pager.value.next : pager.value.prev
    if (n) go(n.id)
  }
}
onMounted(() => window.addEventListener('keydown', onKeydown))
onUnmounted(() => {
  window.removeEventListener('keydown', onKeydown)
  cancelAnimationFrame(spyRaf)
})
</script>

<style scoped>
.dp-root {
  --dp-display: var(--font-ink-serif);
  font-synthesis-style: none;
  position: fixed;
  inset: 0;
  z-index: 240;
  display: flex;
  flex-direction: column;
  background: var(--bg);
  overflow: hidden;
}

/* ── Top bar ──────────────────────────────────────────────────────────────── */
.dp-topbar {
  position: relative;
  z-index: 3;
  display: flex;
  align-items: center;
  gap: 12px;
  height: 52px;
  padding: 0 22px;
  border-bottom: 1px solid var(--border);
  background: var(--surface);
}
.dp-back {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: var(--ctl-md);
  padding: 0 10px 0 6px;
  border: none;
  border-radius: var(--r-sm);
  background: transparent;
  color: var(--t2);
  font-size: var(--fs-md);
  font-weight: 600;
  cursor: pointer;
}
.dp-back:hover {
  color: var(--t1);
  background: var(--hover);
}
.dp-back-arrow {
  transition: transform var(--dur-slow) var(--ease-out);
}
.dp-back:hover .dp-back-arrow {
  transform: translateX(-3px);
}
.dp-sep {
  width: 1px;
  height: 20px;
  background: var(--border-strong);
}
.dp-brand {
  display: inline-flex;
  align-items: center;
  gap: 9px;
  min-width: 0;
  padding: 0 4px;
  border: none;
  background: none;
  white-space: nowrap;
  cursor: pointer;
  color: inherit;
}
.dp-mark {
  display: grid;
  place-items: center;
  width: 26px;
  height: 26px;
  border-radius: 8px;
  color: var(--on-accent);
  background: linear-gradient(135deg, var(--accent-strong), var(--brand-2, var(--accent-strong)));
  box-shadow: 0 3px 10px rgba(var(--accent-rgb), 0.35);
  transition: transform 0.45s var(--ease-spring);
}
.dp-brand:hover .dp-mark {
  transform: rotate(-8deg) scale(1.08);
}
.dp-brand-name {
  font-family: var(--dp-display);
  font-size: 19px;
  font-weight: 600;
  color: var(--t1);
}
.dp-brand-sub {
  font-family: var(--dp-display);
  font-size: 14px;
  color: var(--t3);
  overflow: hidden;
  text-overflow: ellipsis;
}
.dp-menu-btn {
  display: none;
  margin-left: auto;
  width: var(--ctl-md);
  height: var(--ctl-md);
  place-items: center;
  border: 1px solid var(--control-border);
  border-radius: var(--r-sm);
  background: var(--surface);
  color: var(--t2);
  cursor: pointer;
}

/* ── Body grid ────────────────────────────────────────────────────────────── */
.dp-body {
  position: relative;
  z-index: 1;
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: 272px minmax(0, 1fr) 220px;
}

/* ── Contents ─────────────────────────────────────────────────────────────── */
.dp-nav {
  min-height: 0;
  overflow-y: auto;
  padding: 16px 14px 40px;
  border-right: 1px solid var(--border);
  background: color-mix(in srgb, var(--surface) 70%, transparent);
}
.dp-search {
  position: sticky;
  top: 0;
  z-index: 2;
  margin-bottom: 14px;
  box-shadow: 0 6px 12px -6px var(--bg);
}
.dp-nav-list {
  position: relative;
}
.dp-nav-pill {
  position: absolute;
  left: 0;
  right: 0;
  top: 0;
  border-radius: var(--r-sm);
  background: linear-gradient(90deg, rgba(var(--accent-rgb), 0.18), rgba(var(--accent-rgb), 0.06));
  box-shadow: inset 2px 0 0 var(--accent-strong);
  opacity: 0;
  pointer-events: none;
  transition:
    transform 0.38s cubic-bezier(0.3, 1.3, 0.45, 1),
    height 0.3s var(--ease-out),
    opacity 0.2s ease;
}
.dp-nav-pill.on {
  opacity: 1;
}
.dp-nav-home,
.dp-nav-topic {
  position: relative;
  display: flex;
  align-items: center;
  gap: 9px;
  width: 100%;
  min-height: 32px;
  padding: 5px 10px;
  border: none;
  border-radius: var(--r-sm);
  background: transparent;
  color: var(--t2);
  font-family: var(--font);
  font-size: var(--fs-md);
  font-weight: 500;
  text-align: left;
  cursor: pointer;
  transition:
    color var(--dur) ease,
    background var(--dur) ease,
    padding var(--dur-slow) var(--ease-out);
}
.dp-nav-home:hover,
.dp-nav-topic:hover {
  color: var(--t1);
  background: var(--hover);
}
.dp-nav-topic:hover {
  padding-left: 13px;
}
.dp-nav-home.active,
.dp-nav-topic.active {
  color: var(--t1);
  font-weight: 650;
  background: transparent;
}
.dp-nav-ic {
  flex-shrink: 0;
  color: var(--t3);
  transition:
    color var(--dur) ease,
    transform 0.4s var(--ease-spring);
}
.dp-nav-topic.active .dp-nav-ic,
.dp-nav-topic:hover .dp-nav-ic {
  color: var(--accent-text);
}
.dp-nav-topic.active .dp-nav-ic {
  transform: scale(1.15);
}
.dp-nav-label {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.dp-nav-lab {
  display: grid;
  color: var(--t3);
}
.dp-nav-ch {
  margin-top: 16px;
}
.dp-nav-ch-title {
  display: flex;
  align-items: center;
  gap: 7px;
  margin: 0 0 4px;
  padding: 0 10px;
  font-size: var(--fs-xs);
  font-weight: 700;
  letter-spacing: 0.07em;
  text-transform: uppercase;
  color: var(--t3);
}
.dp-nav-scrim {
  display: none;
}

/* ── Reading pane ─────────────────────────────────────────────────────────── */
.dp-scroll {
  position: relative;
  min-height: 0;
  overflow-y: auto;
  overflow-x: hidden;
  scroll-behavior: smooth;
}
.dp-page {
  max-width: 780px;
  margin: 0 auto;
  padding: 34px 40px 80px;
}

/* page transitions — forward slides in from the right, back from the left */
.dp-fwd-enter-active,
.dp-back-enter-active {
  transition:
    opacity 0.3s ease,
    transform 0.42s var(--ease-out),
    filter 0.3s ease;
}
.dp-fwd-leave-active,
.dp-back-leave-active {
  transition:
    opacity 0.14s ease,
    transform 0.16s ease,
    filter 0.14s ease;
}
.dp-fwd-enter-from,
.dp-back-leave-to {
  opacity: 0;
  transform: translateX(28px);
  filter: blur(3px);
}
.dp-fwd-leave-to,
.dp-back-enter-from {
  opacity: 0;
  transform: translateX(-28px);
  filter: blur(3px);
}

/* ── Home ─────────────────────────────────────────────────────────────────── */
.dp-home {
  max-width: 1000px;
}
.dp-hero {
  position: relative;
  padding: 26px 0 30px;
}
.dp-threads {
  position: absolute;
  inset: -10px -40px auto auto;
  width: 64%;
  height: auto;
  pointer-events: none;
  opacity: 0.85;
}
.dp-thread {
  fill: none;
  stroke-width: 2.2;
  stroke-linecap: round;
  stroke-dasharray: 900;
  stroke-dashoffset: 900;
  animation: dp-draw 1.6s var(--ease-out) forwards;
}
.dp-thread.a {
  stroke: rgba(var(--accent-rgb), 0.55);
}
.dp-thread.b {
  stroke: color-mix(in srgb, var(--brand-2, var(--accent)) 60%, transparent);
  animation-delay: 0.18s;
}
.dp-knot {
  fill: var(--accent-strong);
  opacity: 0;
  transform-origin: 300px 70px;
  animation: dp-knot 0.6s var(--ease-spring) 1.05s forwards;
}
@keyframes dp-draw {
  to {
    stroke-dashoffset: 0;
  }
}
@keyframes dp-knot {
  from {
    opacity: 0;
    transform: scale(0);
  }
  to {
    opacity: 1;
    transform: scale(1);
  }
}
.dp-hero-eyebrow {
  position: relative;
  animation: dp-rise 0.5s var(--ease-out) backwards;
}
.dp-hero-title {
  position: relative;
  margin: 6px 0 12px;
  font-family: var(--dp-display);
  font-size: clamp(34px, 4.4vw, 50px);
  font-weight: 600;
  line-height: 1.04;
  letter-spacing: -0.015em;
  color: var(--t1);
  animation: dp-rise 0.55s var(--ease-out) 0.05s backwards;
}
.dp-hero-lead {
  position: relative;
  max-width: 560px;
  font-size: var(--fs-lg);
  line-height: 1.6;
  color: var(--t2);
  animation: dp-rise 0.55s var(--ease-out) 0.1s backwards;
}
@keyframes dp-rise {
  from {
    opacity: 0;
    transform: translateY(10px);
  }
}
.dp-continue {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 12px;
  margin-top: 22px;
  padding: 10px 16px 10px 10px;
  border: 1px solid rgba(var(--accent-rgb), 0.35);
  border-radius: var(--r-lg);
  background:
    linear-gradient(110deg, rgba(var(--accent-rgb), 0.12), transparent 70%), var(--surface);
  color: var(--t1);
  cursor: pointer;
  text-align: left;
  box-shadow: var(--shadow-sm);
  animation: dp-rise 0.55s var(--ease-out) 0.16s backwards;
  transition:
    transform 0.3s var(--ease-spring),
    box-shadow 0.3s ease;
}
.dp-continue:hover {
  transform: translateY(-2px);
  box-shadow: var(--shadow);
}
.dp-continue-ic {
  display: grid;
  place-items: center;
  width: 40px;
  height: 40px;
  border-radius: 12px;
  color: var(--on-accent);
  background: var(--accent-strong);
}
.dp-continue-text {
  display: flex;
  flex-direction: column;
}
.dp-continue-eyebrow {
  font-size: var(--fs-xs);
  color: var(--t3);
  font-weight: 600;
}
.dp-continue-title {
  font-size: var(--fs-md);
  font-weight: 700;
}
.dp-continue-go {
  color: var(--accent-text);
  transition: transform 0.3s var(--ease-spring);
}
.dp-continue:hover .dp-continue-go {
  transform: translateX(4px);
}

.dp-chapters {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(290px, 1fr));
  gap: 16px;
}
.dp-ch-card {
  --mx: 50%;
  --my: 0%;
  position: relative;
  padding: 18px 18px 16px;
  border-radius: var(--r-xl);
  border: 1px solid var(--border);
  background:
    radial-gradient(
      320px circle at var(--mx) var(--my),
      rgba(var(--accent-rgb), 0.09),
      transparent 60%
    ),
    var(--surface);
  box-shadow: var(--shadow-sm);
  animation: dp-card-in 0.55s var(--ease-out) backwards;
  animation-delay: calc(0.12s + var(--i) * 0.06s);
  transition:
    transform 0.35s var(--ease-spring),
    box-shadow 0.35s ease,
    border-color 0.25s ease;
}
.dp-ch-card:hover {
  transform: translateY(-3px);
  box-shadow: var(--shadow);
  border-color: rgba(var(--accent-rgb), 0.3);
}
@keyframes dp-card-in {
  from {
    opacity: 0;
    transform: translateY(16px) scale(0.98);
  }
}
.dp-ch-head {
  display: flex;
  align-items: center;
  gap: 12px;
}
.dp-ch-ic {
  display: grid;
  place-items: center;
  width: 40px;
  height: 40px;
  flex-shrink: 0;
  border-radius: 12px;
  color: var(--accent-text);
  background: var(--adim);
  transition: transform 0.45s var(--ease-spring);
}
.dp-ch-card:hover .dp-ch-ic {
  transform: rotate(-8deg) scale(1.08);
}
.dp-ch-title {
  margin: 0;
  font-family: var(--dp-display);
  font-size: 19px;
  font-weight: 600;
  color: var(--t1);
}
.dp-ch-count {
  font-size: var(--fs-xs);
  color: var(--t3);
}
.dp-ch-desc {
  margin: 10px 0 12px;
  font-size: var(--fs-md);
  line-height: 1.55;
  color: var(--t2);
}
.dp-ch-topics {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.dp-ch-topic {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-height: 26px;
  padding: 3px 9px;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: var(--elevated);
  color: var(--t2);
  font-size: var(--fs-sm);
  font-weight: 600;
  cursor: pointer;
  transition:
    color var(--dur) ease,
    border-color var(--dur) ease,
    background var(--dur) ease,
    transform 0.3s var(--ease-spring);
}
.dp-ch-topic:hover {
  color: var(--accent-text);
  border-color: rgba(var(--accent-rgb), 0.45);
  background: var(--adim);
  transform: translateY(-1px);
}

/* ── Article ──────────────────────────────────────────────────────────────── */
.dp-crumbs {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: var(--fs-sm);
  color: var(--t3);
}
.dp-crumb {
  padding: 2px 4px;
  border: none;
  border-radius: 4px;
  background: none;
  color: var(--t2);
  font: inherit;
  font-weight: 600;
  cursor: pointer;
}
.dp-crumb:hover {
  color: var(--accent-text);
}
.dp-head {
  display: flex;
  gap: 20px;
  align-items: flex-start;
  margin: 18px 0 18px;
  padding-bottom: 22px;
  border-bottom: 1px solid var(--border);
}
.dp-badge {
  position: relative;
  flex-shrink: 0;
  display: grid;
  place-items: center;
  width: 64px;
  height: 64px;
  border-radius: 18px;
  color: var(--accent-text);
  background:
    radial-gradient(circle at 30% 25%, rgba(255, 255, 255, 0.22), transparent 55%),
    linear-gradient(140deg, rgba(var(--accent-rgb), 0.24), rgba(var(--accent-rgb), 0.06));
  animation: dp-badge-in 0.6s var(--ease-spring) backwards;
}
@keyframes dp-badge-in {
  from {
    opacity: 0;
    transform: scale(0.5) rotate(-18deg);
  }
}
.dp-badge-ring {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  overflow: visible;
}
.dp-badge-ring rect {
  fill: none;
  stroke: var(--accent);
  stroke-width: 1.6;
  stroke-dasharray: 240;
  stroke-dashoffset: 240;
  animation: dp-draw 1s var(--ease-out) 0.15s forwards;
}
.dp-head-text {
  min-width: 0;
  animation: dp-rise 0.5s var(--ease-out) 0.06s backwards;
}
.dp-title {
  margin: 0;
  font-family: var(--dp-display);
  font-size: clamp(30px, 3.6vw, 42px);
  font-weight: 600;
  line-height: 1.08;
  letter-spacing: -0.01em;
  color: var(--t1);
}
.dp-summary {
  margin: 8px 0 12px;
  font-size: var(--fs-lg);
  line-height: 1.55;
  color: var(--t2);
}
.dp-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.dp-meta-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: var(--ctl-sm);
  padding: 0 10px;
  border-radius: 999px;
  background: var(--elevated);
  border: 1px solid var(--border);
  color: var(--t2);
  font-size: var(--fs-sm);
  font-weight: 600;
}
.dp-meta-chip.lab {
  color: var(--warning);
}
.dp-try {
  height: var(--ctl-sm);
  gap: 6px;
}

.dp-sec {
  position: relative;
  margin: 0 -18px;
  padding: 18px 18px 6px;
  border-radius: var(--r-lg);
  animation: dp-rise 0.5s var(--ease-out) backwards;
  animation-delay: calc(0.1s + var(--i) * 0.05s);
}
.dp-sec.flash {
  animation: dp-flash 1.3s ease;
}
@keyframes dp-flash {
  0%,
  30% {
    background: rgba(var(--accent-rgb), 0.12);
    box-shadow: inset 3px 0 0 var(--accent-strong);
  }
  100% {
    background: transparent;
    box-shadow: inset 3px 0 0 transparent;
  }
}
.dp-sec-title {
  position: relative;
  display: flex;
  align-items: center;
  gap: 4px;
  margin: 0 0 10px -30px;
  font-size: 21px;
  font-weight: 700;
  color: var(--t1);
  letter-spacing: -0.005em;
}
.dp-anchor {
  display: grid;
  place-items: center;
  width: 26px;
  height: 26px;
  border: none;
  border-radius: 6px;
  background: none;
  color: var(--t3);
  opacity: 0;
  cursor: pointer;
  transition:
    opacity var(--dur) ease,
    color var(--dur) ease;
}
.dp-sec:hover .dp-anchor,
.dp-anchor:focus-visible {
  opacity: 1;
}
.dp-anchor:hover {
  color: var(--accent-text);
}
.dp-p {
  margin: 0 0 12px;
  font-size: 15px;
  line-height: 1.72;
  color: var(--t2);
}

.dp-steps {
  position: relative;
  margin: 4px 0 14px;
  padding: 0;
  list-style: none;
}
.dp-steps::before {
  content: '';
  position: absolute;
  left: 13px;
  top: 14px;
  bottom: 14px;
  width: 2px;
  border-radius: 2px;
  background: linear-gradient(rgba(var(--accent-rgb), 0.45), rgba(var(--accent-rgb), 0.08));
}
.dp-step {
  position: relative;
  display: flex;
  gap: 14px;
  align-items: flex-start;
  padding: 5px 0;
}
.dp-step-n {
  position: relative;
  flex-shrink: 0;
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  border-radius: 50%;
  background: var(--surface);
  border: 2px solid rgba(var(--accent-rgb), 0.55);
  color: var(--accent-text);
  font-size: var(--fs-sm);
  font-weight: 800;
  font-variant-numeric: tabular-nums;
}
.dp-step-text {
  padding-top: 3px;
  font-size: 15px;
  line-height: 1.65;
  color: var(--t2);
}

.dp-keys {
  margin: 4px 0 14px;
  border: 1px solid var(--border);
  border-radius: var(--r-lg);
  overflow: hidden;
  background: var(--surface);
}
.dp-key-row {
  display: grid;
  grid-template-columns: minmax(150px, 38%) 1fr;
  gap: 14px;
  align-items: center;
  padding: 9px 14px;
  font-size: var(--fs-md);
  color: var(--t2);
  transition: background var(--dur) ease;
}
.dp-key-row + .dp-key-row {
  border-top: 1px solid var(--border);
}
.dp-key-row:hover {
  background: var(--hover);
}
.dp-key-caps {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 5px;
}
.dp-key-caps kbd {
  font-size: var(--fs-sm);
}
.dp-key-or {
  color: var(--t3);
}

.dp-tip {
  display: flex;
  gap: 12px;
  margin: 6px 0 14px;
  padding: 12px 14px;
  border-radius: var(--r-md);
  border: 1px solid rgba(var(--accent-rgb), 0.22);
  background: linear-gradient(100deg, rgba(var(--accent-rgb), 0.1), rgba(var(--accent-rgb), 0.03));
  font-size: 14px;
  line-height: 1.6;
  color: var(--t2);
}
.dp-tip-ic {
  flex-shrink: 0;
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  border-radius: 50%;
  color: var(--accent-text);
  background: var(--adim);
  animation: dp-glow 2.4s ease-in-out 0.6s 2;
}
@keyframes dp-glow {
  50% {
    box-shadow: 0 0 0 6px rgba(var(--accent-rgb), 0.12);
  }
}
.dp-tip-label {
  display: block;
  font-size: var(--fs-xs);
  font-weight: 800;
  letter-spacing: 0.07em;
  text-transform: uppercase;
  color: var(--accent-text);
}

.dp-related {
  margin-top: 28px;
}
.dp-related-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: 10px;
  margin-top: 10px;
}
.dp-rel {
  --mx: 50%;
  --my: 0%;
  display: flex;
  gap: 11px;
  align-items: flex-start;
  padding: 12px;
  border-radius: var(--r-lg);
  border: 1px solid var(--border);
  background:
    radial-gradient(
      220px circle at var(--mx) var(--my),
      rgba(var(--accent-rgb), 0.1),
      transparent 60%
    ),
    var(--surface);
  color: inherit;
  text-align: left;
  cursor: pointer;
  transition:
    transform 0.3s var(--ease-spring),
    border-color 0.25s ease;
}
.dp-rel:hover {
  transform: translateY(-2px);
  border-color: rgba(var(--accent-rgb), 0.35);
}
.dp-rel-ic {
  display: grid;
  place-items: center;
  flex-shrink: 0;
  width: 32px;
  height: 32px;
  border-radius: 10px;
  color: var(--accent-text);
  background: var(--adim);
}
.dp-rel-text {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}
.dp-rel-title {
  font-size: var(--fs-md);
  font-weight: 700;
  color: var(--t1);
}
.dp-rel-sum {
  font-size: var(--fs-sm);
  line-height: 1.45;
  color: var(--t3);
}

.dp-pager {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
  margin-top: 34px;
}
.dp-pg {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 14px 16px;
  border-radius: var(--r-lg);
  border: 1px solid var(--border);
  background: var(--surface);
  color: inherit;
  cursor: pointer;
  transition:
    border-color 0.25s ease,
    transform 0.3s var(--ease-spring);
}
.dp-pg.prev {
  text-align: left;
  grid-column: 1;
}
.dp-pg.next {
  text-align: right;
  align-items: flex-end;
  grid-column: 2;
}
.dp-pg:hover {
  border-color: rgba(var(--accent-rgb), 0.4);
}
.dp-pg.prev:hover {
  transform: translateX(-3px);
}
.dp-pg.next:hover {
  transform: translateX(3px);
}
.dp-pg-dir {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: var(--fs-xs);
  font-weight: 700;
  color: var(--t3);
  text-transform: uppercase;
  letter-spacing: 0.06em;
}
.dp-pg-title {
  font-family: var(--dp-display);
  font-size: 17px;
  font-weight: 600;
  color: var(--t1);
}
.dp-feedback {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-top: 26px;
  font-size: var(--fs-sm);
  color: var(--t3);
}

/* ── Search results ───────────────────────────────────────────────────────── */
.dp-results-count {
  margin-bottom: 10px;
}
.dp-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  padding: 60px 0;
  font-size: var(--fs-lg);
  color: var(--t3);
}
.dp-hits {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.dp-hits li {
  animation: dp-rise 0.4s var(--ease-out) backwards;
  animation-delay: calc(var(--i) * 0.035s);
}
.dp-hit {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  width: 100%;
  padding: 12px 14px;
  border-radius: var(--r-lg);
  border: 1px solid var(--border);
  background: var(--surface);
  color: inherit;
  text-align: left;
  cursor: pointer;
  transition:
    border-color var(--dur) ease,
    background var(--dur) ease,
    transform 0.3s var(--ease-spring);
}
.dp-hit.focus {
  border-color: rgba(var(--accent-rgb), 0.5);
  background:
    linear-gradient(100deg, rgba(var(--accent-rgb), 0.1), transparent 70%), var(--surface);
  transform: translateX(3px);
}
.dp-hit-ic {
  display: grid;
  place-items: center;
  flex-shrink: 0;
  width: 36px;
  height: 36px;
  border-radius: 10px;
  color: var(--accent-text);
  background: var(--adim);
}
.dp-hit-text {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}
.dp-hit-title {
  font-size: var(--fs-lg);
  font-weight: 700;
  color: var(--t1);
}
.dp-hit-sec {
  font-weight: 600;
  color: var(--t3);
}
.dp-hit-ex {
  font-size: var(--fs-md);
  line-height: 1.5;
  color: var(--t2);
}
.dp-hit mark {
  padding: 0 2px;
  border-radius: 3px;
  background: rgba(var(--accent-rgb), 0.22);
  color: var(--t1);
}
.dp-hit-go {
  align-self: center;
  color: var(--t3);
  opacity: 0;
  transition: opacity var(--dur) ease;
}
.dp-hit.focus .dp-hit-go {
  opacity: 1;
}

/* ── On this page ─────────────────────────────────────────────────────────── */
.dp-toc {
  min-height: 0;
  overflow-y: auto;
  padding: 34px 18px 40px 8px;
}
.dp-toc .eyebrow {
  margin-bottom: 10px;
}
.dp-toc-list {
  position: relative;
  border-left: 1px solid var(--border);
}
.dp-toc-bar {
  position: absolute;
  left: -1px;
  top: 0;
  width: 2px;
  height: 30px;
  border-radius: 2px;
  background: var(--accent-strong);
  transition: transform 0.35s cubic-bezier(0.3, 1.3, 0.45, 1);
}
.dp-toc-item {
  display: block;
  width: 100%;
  height: 30px;
  padding: 0 12px;
  border: none;
  background: none;
  color: var(--t3);
  font-family: var(--font);
  font-size: var(--fs-sm);
  font-weight: 500;
  text-align: left;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  cursor: pointer;
  transition:
    color var(--dur) ease,
    padding var(--dur-slow) var(--ease-out);
}
.dp-toc-item:hover {
  color: var(--t1);
}
.dp-toc-item.active {
  color: var(--accent-text);
  font-weight: 700;
  padding-left: 15px;
}

/* ── Page enter / leave ───────────────────────────────────────────────────── */
.dpage-enter-active {
  transition:
    opacity 0.24s ease,
    transform 0.36s var(--ease-out);
}
.dpage-leave-active {
  transition:
    opacity 0.16s ease,
    transform 0.16s ease;
}
.dpage-enter-from {
  opacity: 0;
  transform: translateY(14px) scale(0.995);
}
.dpage-leave-to {
  opacity: 0;
  transform: translateY(6px);
}

/* ── Narrow windows ───────────────────────────────────────────────────────── */
@media (max-width: 1180px) {
  .dp-body {
    grid-template-columns: 260px minmax(0, 1fr);
  }
  .dp-toc {
    display: none;
  }
}
@media (max-width: 820px) {
  .dp-body {
    grid-template-columns: minmax(0, 1fr);
  }
  .dp-menu-btn {
    display: grid;
  }
  .dp-brand-sub,
  .dp-back-label {
    display: none;
  }
  .dp-nav {
    position: absolute;
    inset: 0 auto 0 0;
    z-index: 4;
    width: min(300px, 86vw);
    background: var(--surface);
    box-shadow: var(--shadow-lg);
    transform: translateX(-104%);
    transition: transform 0.34s var(--ease-out);
  }
  .dp-nav.open {
    transform: none;
  }
  .dp-nav-scrim {
    display: block;
    position: absolute;
    inset: 0;
    z-index: 3;
    background: rgba(8, 10, 18, 0.4);
    animation: dp-fade 0.2s ease;
  }
  .dp-page {
    padding: 22px 18px 60px;
  }
  .dp-sec-title {
    margin-left: 0;
  }
  .dp-anchor {
    display: none;
  }
  .dp-head {
    flex-direction: column;
    gap: 14px;
  }
}
@keyframes dp-fade {
  from {
    opacity: 0;
  }
}

/* ── 水墨 ink: paper, brush titles, an ink-wash pill ───────────────────────── */
:root[data-theme='ink'] .dp-root {
  --dp-display: var(--font-brush);
}
:root[data-theme='ink'] .dp-topbar,
:root[data-theme='ink'] .dp-nav {
  background: transparent;
}
:root[data-theme='ink'] .dp-ch-card,
:root[data-theme='ink'] .dp-rel,
:root[data-theme='ink'] .dp-pg,
:root[data-theme='ink'] .dp-hit,
:root[data-theme='ink'] .dp-keys {
  border-radius: 2px;
  background: rgba(255, 251, 240, 0.55);
  border-color: rgba(48, 36, 20, 0.18);
  box-shadow: none;
}
:root[data-theme='ink'] .dp-nav-pill {
  border-radius: 2px;
  background: radial-gradient(closest-side, rgba(40, 30, 18, 0.14), rgba(40, 30, 18, 0.03));
  box-shadow: inset 2px 0 0 var(--accent);
}
:root[data-theme='ink'] .dp-badge,
:root[data-theme='ink'] .dp-ch-ic,
:root[data-theme='ink'] .dp-rel-ic,
:root[data-theme='ink'] .dp-hit-ic,
:root[data-theme='ink'] .dp-continue-ic,
:root[data-theme='ink'] .dp-mark {
  border-radius: 46% 54% 40% 60% / 55% 42% 58% 45%;
}
:root[data-theme='ink'] .dp-thread {
  stroke: rgba(28, 24, 18, 0.45);
}

/* ── Medieval: gilt rules and rubricated eyebrows ─────────────────────────── */
:root[data-theme='medieval'] .dp-topbar,
:root[data-theme='medieval'] .dp-nav {
  background: transparent;
}
:root[data-theme='medieval'] .dp-ch-card,
:root[data-theme='medieval'] .dp-rel,
:root[data-theme='medieval'] .dp-pg,
:root[data-theme='medieval'] .dp-keys {
  border-radius: 3px;
  box-shadow:
    inset 0 0 0 1px rgba(176, 132, 46, 0.35),
    var(--shadow-sm);
}
:root[data-theme='medieval'] .dp-step-n {
  border-color: rgba(176, 132, 46, 0.7);
}
</style>
