<template>
  <Teleport to="body">
    <Transition name="bpage">
      <div
        v-if="store.browsePageOpen && store.authUser"
        class="bp-root"
        role="dialog"
        aria-modal="true"
        :aria-label="t('browse.brand')"
      >
        <!-- 水墨 ink theme: a paper forest — 山林 brushed down the side -->
        <InkBackdrop watermark="山林" />

        <header class="bp-topbar" :inert="overlayOpen ? '' : undefined">
          <button type="button" class="bp-back" @click="close">
            <UiIcon class="bp-back-arrow" name="arrow-left" :size="16" />
            {{ t('browse.back') }}
          </button>
          <span class="bp-sep" aria-hidden="true"></span>
          <span class="bp-brand">
            <!-- a little pedigree for a logo: one root, two lines down -->
            <svg class="bp-mark" viewBox="0 0 20 20" aria-hidden="true">
              <path d="M10 5v4M10 9 5 14M10 9l5 5" />
              <circle cx="10" cy="4" r="2.4" />
              <circle cx="5" cy="15" r="2.4" />
              <circle cx="15" cy="15" r="2.4" />
            </svg>
            <span class="bp-brand-name">{{ t('browse.brand') }}</span>
            <span class="bp-brand-sub">{{ t('browse.eyebrow') }}</span>
          </span>
          <button type="button" class="bp-surprise" @click="surprise">
            <UiIcon name="shuffle" :size="14" />
            {{ t('browse.surprise') }}
          </button>
        </header>

        <main ref="scrollRef" class="bp-scroll" :inert="overlayOpen ? '' : undefined">
          <div class="bp-content">
            <!-- ── Masthead: title + search ────────────────────────────────── -->
            <section class="bp-mast">
              <div class="bp-mast-text">
                <h1 class="bp-title">{{ t('browse.title') }}</h1>
                <p class="bp-subtitle">{{ t('browse.subtitle') }}</p>
              </div>
              <div class="bp-mast-search">
                <div class="bp-search">
                  <SearchField
                    ref="searchRef"
                    v-model="query"
                    class="bp-search-field"
                    size="lg"
                    :placeholder="t('browse.searchPh')"
                    :aria-label="t('browse.searchPh')"
                  />
                  <kbd v-if="!query" class="bp-kbd">/</kbd>
                </div>
                <p class="bp-try">
                  <span>{{ t('browse.try') }}</span>
                  <span v-for="s in SUGGESTIONS" :key="s" class="bp-try-item">
                    <button type="button" class="bp-try-link" @click="query = s">{{ s }}</button>
                  </span>
                </p>
              </div>
            </section>

            <!-- ── Featured plate (the signature moment) ───────────────────── -->
            <section v-if="!filtering" class="bp-feature" :style="{ '--h': featured.hue }">
              <div class="bp-feature-text">
                <div class="bp-kicker">
                  <span class="bp-kicker-label">{{ t('browse.featured') }}</span>
                  <span class="bp-kicker-count">
                    {{ pad(featIdx + 1) }}<i>/</i>{{ pad(FEATURED.length) }}
                  </span>
                  <span class="bp-kicker-nav">
                    <button
                      type="button"
                      class="bp-nav-btn"
                      :aria-label="t('browse.prevFeatured')"
                      :title="t('browse.prevFeatured')"
                      @click="stepFeatured(-1)"
                    >
                      <UiIcon name="chevron-left" :size="16" />
                    </button>
                    <button
                      type="button"
                      class="bp-nav-btn"
                      :aria-label="t('browse.nextFeatured')"
                      :title="t('browse.nextFeatured')"
                      @click="stepFeatured(1)"
                    >
                      <UiIcon name="chevron-right" :size="16" />
                    </button>
                  </span>
                </div>
                <Transition :name="featDir > 0 ? 'feat-next' : 'feat-prev'" mode="out-in">
                  <div :key="featured.id" class="bp-feature-copy">
                    <h2 class="bp-feature-title">{{ featured.title }}</h2>
                    <p class="bp-feature-era">{{ featured.era }}</p>
                    <p class="bp-feature-blurb">{{ featured.blurb }}</p>
                    <button
                      v-if="featuredAuthor"
                      type="button"
                      class="bp-feature-author"
                      @click="openProfile(featuredAuthor.id)"
                    >
                      <span class="bp-av" :style="{ '--ah': featuredAuthor.hue }">
                        <UiIcon :name="featuredAuthor.avatar" :size="13" />
                      </span>
                      {{ featuredAuthor.displayName }}
                      <span class="bp-handle">@{{ featuredAuthor.username }}</span>
                    </button>
                    <dl class="bp-feature-stats">
                      <div>
                        <dt>{{ t('browse.stats.people') }}</dt>
                        <dd>{{ featured.people.length }}</dd>
                      </div>
                      <div>
                        <dt>{{ t('browse.stats.gens') }}</dt>
                        <dd>{{ featuredTree.generations }}</dd>
                      </div>
                      <div>
                        <dt>{{ t('browse.stats.likes') }}</dt>
                        <dd>{{ compactNum(featuredLikes) }}</dd>
                      </div>
                      <div v-if="featured.forks">
                        <dt>{{ t('browse.stats.forks') }}</dt>
                        <dd>{{ compactNum(featured.forks) }}</dd>
                      </div>
                    </dl>
                    <div class="bp-feature-actions">
                      <button type="button" class="bp-open-btn" @click="openProject(featured.id)">
                        {{ t('browse.openTree') }}
                        <UiIcon class="bp-open-arrow" name="arrow-right" :size="16" />
                      </button>
                      <button
                        type="button"
                        class="bp-icon-btn like"
                        :class="{ on: featuredLiked }"
                        :aria-pressed="featuredLiked"
                        :aria-label="
                          featuredLiked ? t('browse.card.unlike') : t('browse.card.like')
                        "
                        :title="featuredLiked ? t('browse.card.unlike') : t('browse.card.like')"
                        @click="signals.toggleLike(featured.id)"
                      >
                        <UiIcon name="heart" :size="16" />
                      </button>
                      <button
                        type="button"
                        class="bp-icon-btn save"
                        :class="{ on: featuredSaved }"
                        :aria-pressed="featuredSaved"
                        :aria-label="
                          featuredSaved ? t('browse.card.unsave') : t('browse.card.save')
                        "
                        :title="featuredSaved ? t('browse.card.unsave') : t('browse.card.save')"
                        @click="signals.toggleSave(featured.id)"
                      >
                        <UiIcon name="bookmark" :size="16" />
                      </button>
                    </div>
                  </div>
                </Transition>
              </div>
              <figure class="bp-feature-art">
                <button
                  type="button"
                  class="bp-feature-hit"
                  :aria-label="featured.title"
                  @click="openProject(featured.id)"
                ></button>
                <div class="bp-feature-plate">
                  <MiniTree :key="featured.id" variant="hero" :layout="featuredTree" />
                </div>
                <figcaption>
                  {{
                    t('browse.figCaption', {
                      n: featIdx + 1,
                      title: featured.title,
                      people: featured.people.length,
                      gens: featuredTree.generations
                    })
                  }}
                </figcaption>
              </figure>
            </section>

            <!-- ── Access staircase + activity log ─────────────────────────── -->
            <div class="bp-pair">
              <section class="bp-access">
                <div class="bp-block-head">
                  <h2>{{ t('browse.ladderTitle') }}</h2>
                  <p>{{ t('browse.ladderHint') }}</p>
                </div>
                <div class="bp-stair">
                  <div class="bp-stair-labels" aria-hidden="true">
                    <span class="bp-stair-corner"></span>
                    <span v-for="c in CAPS_UP" :key="c" class="bp-stair-label">{{
                      t('browse.caps.' + c)
                    }}</span>
                  </div>
                  <button
                    v-for="(m, i) in ACCESS_MODES"
                    :key="m"
                    type="button"
                    class="bp-stair-col"
                    :class="{ on: filters.access.includes(m) }"
                    :style="{ '--i': i }"
                    :aria-pressed="filters.access.includes(m)"
                    @click="toggleAccess(m)"
                  >
                    <span class="bp-stair-head">
                      <UiIcon :name="ACCESS_ICONS[m]" :size="16" />
                      <span class="bp-stair-name">{{ t('browse.modes.' + m + '.name') }}</span>
                      <span class="bp-stair-count">{{ modeCounts.get(m) }}</span>
                    </span>
                    <span
                      v-for="c in CAPS_UP"
                      :key="c"
                      class="bp-stair-cell"
                      :class="{ ok: can(m, c) }"
                    >
                      <UiIcon v-if="can(m, c)" name="check" :size="13" />
                    </span>
                    <span class="bp-stair-short">{{ t('browse.modes.' + m + '.short') }}</span>
                  </button>
                </div>
              </section>

              <aside class="bp-log">
                <div class="bp-block-head">
                  <h2>{{ t('browse.recent') }}</h2>
                </div>
                <ol class="bp-log-list">
                  <li v-for="a in activity" :key="a.key">
                    <span class="bp-av" :style="{ '--ah': a.hue }">
                      <UiIcon :name="a.avatar" :size="12" />
                    </span>
                    <span class="bp-log-text">
                      <button type="button" class="bp-log-who" @click="openProfile(a.who)">
                        {{ a.name }}
                      </button>
                      {{ a.verb }}
                      <button type="button" class="bp-log-what" @click="openProject(a.projectId)">
                        {{ a.title }}
                      </button>
                    </span>
                  </li>
                </ol>
              </aside>
            </div>

            <p class="bp-mock-note">
              <UiIcon name="info" :size="14" />
              <span>{{ t('browse.mockNote') }}</span>
            </p>

            <!-- ── Filter bar ──────────────────────────────────────────────── -->
            <div class="bp-filters">
              <div class="bp-genres">
                <button
                  v-for="g in GENRES"
                  :key="g"
                  type="button"
                  class="bp-genre"
                  :class="{ on: filters.genre === g }"
                  :aria-pressed="filters.genre === g"
                  @click="filters.genre = g"
                >
                  {{ t('browse.genres.' + g) }}
                  <span class="bp-genre-n">{{ genreCounts.get(g) }}</span>
                </button>
              </div>
              <div class="bp-filter-right">
                <div class="bp-seg" role="group" :aria-label="t('browse.sizeLabel')">
                  <button
                    v-for="s in SIZES"
                    :key="s"
                    type="button"
                    class="bp-seg-btn"
                    :class="{ on: filters.size === s }"
                    :aria-pressed="filters.size === s"
                    :title="t('browse.sizesHint.' + s)"
                    @click="filters.size = s"
                  >
                    {{ t('browse.sizes.' + s) }}
                  </button>
                </div>
                <select
                  v-model="filters.lang"
                  class="bp-select"
                  :aria-label="t('browse.langs.any')"
                >
                  <option v-for="l in LANGS" :key="l" :value="l">
                    {{ t('browse.langs.' + l) }}
                  </option>
                </select>
                <label class="bp-sort">
                  <UiIcon name="arrow-up-down" :size="13" />
                  <select
                    v-model="sortBy"
                    class="bp-select bare"
                    :aria-label="t('browse.sortLabel')"
                  >
                    <option v-for="s in SORT_KEYS" :key="s" :value="s">
                      {{
                        s === 'forYou' && query.trim()
                          ? t('browse.sort.relevance')
                          : t('browse.sort.' + s)
                      }}
                    </option>
                  </select>
                </label>
              </div>
            </div>

            <!-- ── Discovery shelves (only when not searching) ─────────────── -->
            <template v-if="!filtering">
              <section class="bp-shelf">
                <div class="bp-shelf-head">
                  <span class="bp-shelf-no">01</span>
                  <h2>{{ t('browse.shelves.forYou') }}</h2>
                  <p>{{ t('browse.shelves.forYouHint') }}</p>
                  <span class="bp-shelf-rule" aria-hidden="true"></span>
                  <span class="bp-shelf-nav">
                    <button
                      type="button"
                      class="bp-nav-btn"
                      :aria-label="t('browse.scrollLeft')"
                      :title="t('browse.scrollLeft')"
                      @click="scrollRow(-1)"
                    >
                      <UiIcon name="chevron-left" :size="16" />
                    </button>
                    <button
                      type="button"
                      class="bp-nav-btn"
                      :aria-label="t('browse.scrollRight')"
                      :title="t('browse.scrollRight')"
                      @click="scrollRow(1)"
                    >
                      <UiIcon name="chevron-right" :size="16" />
                    </button>
                  </span>
                </div>
                <div ref="rowRef" class="bp-row">
                  <BrowseCard
                    v-for="r in recs"
                    :key="r.project.id"
                    :project="r.project"
                    :author="profileById.get(r.project.authorId)"
                    :liked="signals.isLiked(r.project.id)"
                    :saved="signals.isSaved(r.project.id)"
                    :reason="reasonText(r.reason)"
                    compact
                    @open="openProject"
                    @like="signals.toggleLike"
                    @save="signals.toggleSave"
                    @author="openProfile"
                  />
                </div>
              </section>

              <section class="bp-shelf">
                <div class="bp-shelf-head">
                  <span class="bp-shelf-no">02</span>
                  <h2>{{ t('browse.shelves.collections') }}</h2>
                  <p>{{ t('browse.shelves.collectionsHint') }}</p>
                  <span class="bp-shelf-rule" aria-hidden="true"></span>
                </div>
                <div class="bp-collections">
                  <button
                    v-for="c in COLLECTIONS"
                    :key="c.id"
                    type="button"
                    class="bp-coll"
                    :style="{ '--h': c.hue }"
                    @click="openCollection(c.id)"
                  >
                    <span class="bp-coll-top">
                      <UiIcon class="bp-coll-icon" :name="c.icon" :size="18" />
                      <span class="bp-coll-n">{{
                        t('browse.results', { n: c.projectIds.length })
                      }}</span>
                    </span>
                    <span class="bp-coll-title">{{ collTitle(c) }}</span>
                    <!-- the collection's trees as a strip of their own colours -->
                    <span class="bp-coll-strip" aria-hidden="true">
                      <i
                        v-for="pid in c.projectIds"
                        :key="pid"
                        :style="{ '--ch': projectById.get(pid).hue }"
                      ></i>
                    </span>
                  </button>
                </div>
              </section>

              <AdSlot class="bp-ad-banner" placement="banner" :seed="0" :exclude="['browse']" />

              <section class="bp-shelf">
                <div class="bp-shelf-head">
                  <span class="bp-shelf-no">03</span>
                  <h2>{{ t('browse.shelves.creators') }}</h2>
                  <p>{{ t('browse.shelves.creatorsHint') }}</p>
                  <span class="bp-shelf-rule" aria-hidden="true"></span>
                </div>
                <div class="bp-creators">
                  <div
                    v-for="p in creators"
                    :key="p.id"
                    class="bp-creator"
                    :style="{ '--h': p.hue }"
                  >
                    <button
                      type="button"
                      class="bp-creator-open"
                      :aria-label="p.displayName"
                      @click="openProfile(p.id)"
                    ></button>
                    <span class="bp-creator-av"><UiIcon :name="p.avatar" :size="20" /></span>
                    <span class="bp-creator-id">
                      <span class="bp-creator-name">{{ p.displayName }}</span>
                      <span class="bp-creator-meta">
                        @{{ p.username }} ·
                        {{ compactNum(p.followers + (signals.isFollowing(p.id) ? 1 : 0)) }}
                        {{ t('browse.profile.followers') }}
                      </span>
                      <span class="bp-creator-trees" aria-hidden="true">
                        <i
                          v-for="tr in treesBy.get(p.id) || []"
                          :key="tr.id"
                          :style="{ '--ch': tr.hue }"
                        ></i>
                      </span>
                    </span>
                    <button
                      type="button"
                      class="bp-creator-follow"
                      :class="{ on: signals.isFollowing(p.id) }"
                      :aria-pressed="signals.isFollowing(p.id)"
                      @click.stop="signals.toggleFollow(p.id)"
                    >
                      <UiIcon :name="signals.isFollowing(p.id) ? 'check' : 'plus'" :size="13" />
                      {{
                        signals.isFollowing(p.id)
                          ? t('browse.profile.following')
                          : t('browse.profile.follow')
                      }}
                    </button>
                  </div>
                </div>
              </section>

              <section class="bp-shelf">
                <div class="bp-shelf-head">
                  <span class="bp-shelf-no">04</span>
                  <h2>{{ t('browse.shelves.yours') }}</h2>
                  <p>{{ t('browse.shelves.yoursHint') }}</p>
                  <span class="bp-shelf-rule" aria-hidden="true"></span>
                </div>
                <div class="bp-yours">
                  <button
                    v-for="p in myPublic"
                    :key="p.id"
                    type="button"
                    class="bp-mine"
                    :style="{ '--h': hueOf(p) }"
                    @click="manageMine"
                  >
                    <span class="bp-mine-mode">
                      <UiIcon :name="ACCESS_ICONS[p.access || 'glasshouse']" :size="16" />
                    </span>
                    <span class="bp-mine-name">{{ defaultNameLabel(p.name) }}</span>
                    <span class="bp-mine-sub">
                      {{ t('browse.modes.' + (p.access || 'glasshouse') + '.name') }} ·
                      {{ t('browse.modes.' + (p.access || 'glasshouse') + '.short') }}
                    </span>
                  </button>
                  <button type="button" class="bp-mine add" @click="manageMine">
                    <span class="bp-mine-mode"><UiIcon name="plus" :size="16" /></span>
                    <span class="bp-mine-name">{{
                      myPublic.length ? t('browse.yoursManage') : t('browse.yoursEmpty')
                    }}</span>
                    <span class="bp-mine-sub">{{
                      t('browse.yoursPrivate', { n: store.projects.length - myPublic.length })
                    }}</span>
                  </button>
                </div>
              </section>
            </template>

            <!-- ── Results ─────────────────────────────────────────────────── -->
            <section class="bp-results">
              <div class="bp-shelf-head">
                <span v-if="!filtering" class="bp-shelf-no">05</span>
                <h2>
                  <template v-if="!filtering">{{ t('browse.shelves.all') }}</template>
                  <template v-else-if="query.trim()">{{
                    t('browse.resultsFor', { n: results.length, q: query.trim() })
                  }}</template>
                  <template v-else>{{ t('browse.results', { n: results.length }) }}</template>
                </h2>
                <span v-if="activeCollection" class="bp-active-coll">
                  {{ collTitle(activeCollection) }}
                  <button
                    type="button"
                    :title="t('browse.clear')"
                    :aria-label="t('browse.clear')"
                    @click="collectionId = null"
                  >
                    <UiIcon name="x" :size="12" />
                  </button>
                </span>
                <span class="bp-shelf-rule" aria-hidden="true"></span>
                <button v-if="filtering" type="button" class="bp-clear" @click="clearAll">
                  <UiIcon name="x" :size="13" />
                  {{ t('browse.clear') }}
                </button>
              </div>
              <div v-if="results.length" class="bp-grid" :class="{ intro }">
                <template v-for="item in gridItems" :key="item.key">
                  <!-- Sponsored slot (free plans only) — card-shaped, in the flow -->
                  <AdSlot v-if="item.ad" placement="card" :seed="2" :exclude="['browse']" />
                  <BrowseCard
                    v-else
                    class="bp-grid-card"
                    :style="{ '--i': Math.min(item.i, 11) }"
                    :project="item.h.project"
                    :author="profileById.get(item.h.project.authorId)"
                    :liked="signals.isLiked(item.h.project.id)"
                    :saved="signals.isSaved(item.h.project.id)"
                    :hits="item.h.people"
                    @open="openProject($event, item.h.people)"
                    @like="signals.toggleLike"
                    @save="signals.toggleSave"
                    @author="openProfile"
                  />
                </template>
              </div>
              <div v-else class="bp-empty">
                <svg class="bp-empty-art" viewBox="0 0 120 70" aria-hidden="true">
                  <path d="M60 14v14M60 28 32 50M60 28l28 22" />
                  <circle cx="60" cy="12" r="6" />
                  <circle cx="30" cy="54" r="6" class="ghost" />
                  <circle cx="90" cy="54" r="6" class="ghost" />
                </svg>
                <h3>{{ t('browse.emptyTitle') }}</h3>
                <p>{{ t('browse.emptyBody') }}</p>
                <button type="button" class="bp-open-btn" @click="clearAll">
                  {{ t('browse.clear') }}
                </button>
              </div>
            </section>
          </div>
        </main>

        <Transition name="bd-modal">
          <BrowseDetail
            v-if="detailProject"
            :project="detailProject"
            :signals="signals"
            :highlight="detailHits"
            @close="detailId = null"
            @author="openProfile"
            @open="openProject"
            @search="searchTag"
          />
        </Transition>
        <Transition name="cp-drawer">
          <CreatorProfile
            v-if="profile"
            :profile="profile"
            :signals="signals"
            @close="profileId = null"
            @open="openProject"
          />
        </Transition>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup>
import { computed, reactive, ref, watch, onMounted, onUnmounted, nextTick } from 'vue'
import { useMainStore } from '../store/index.js'
import { useI18n } from '../i18n'
import { defaultNameLabel } from '../lib/dataLabels'
import BrowseCard from './browse/BrowseCard.vue'
import BrowseDetail from './browse/BrowseDetail.vue'
import CreatorProfile from './browse/CreatorProfile.vue'
import MiniTree from './browse/MiniTree.vue'
import AdSlot from './billing/AdSlot.vue'
import InkBackdrop from './ui/InkBackdrop.vue'
import SearchField from './ui/SearchField.vue'
import UiIcon from './ui/UiIcon.js'
import { singleKeyAllowed } from '../lib/shortcuts'
import { ACTIVITY, COLLECTIONS, PROFILES, PROJECTS } from './browse/browseData'
import {
  ACCESS_ICONS,
  ACCESS_MODES,
  CAPABILITIES,
  EMPTY_FILTERS,
  SORT_KEYS,
  can,
  matchesFilters,
  recommend,
  searchProjects,
  sortProjects,
  treeOf
} from './browse/browseModel'
import { useBrowseSignals } from './browse/browseSignals'

const store = useMainStore()
const { t, locale } = useI18n()

const GENRES = ['all', 'anime', 'tv', 'history', 'dynasty', 'sitcom', 'myth']
const SIZES = ['any', 'cozy', 'clan', 'dynasty']
const LANGS = ['any', 'en', 'zh-Hans', 'zh-Hant', 'ja']
const SUGGESTIONS = ['Uchiha', '唐朝', 'Henry VIII', '@tudor_rose', '皆大歡喜', '慈禧', 'Zeus']
// Capabilities bottom-up, so the filled cells climb left → right like stairs.
const CAPS_UP = [...CAPABILITIES].reverse()

const profileById = new Map(PROFILES.map((p) => [p.id, p]))
const projectById = new Map(PROJECTS.map((p) => [p.id, p]))
const treesBy = new Map()
for (const p of PROJECTS) {
  const list = treesBy.get(p.authorId)
  if (list) list.push(p)
  else treesBy.set(p.authorId, [p])
}

// The featured plate: staff picks first, then the trending trees, by likes.
const FEATURED = [
  ...PROJECTS.filter((p) => p.badge === 'staff').sort((a, b) => b.likes - a.likes),
  ...PROJECTS.filter((p) => p.badge === 'trending').sort((a, b) => b.likes - a.likes)
]
if (!FEATURED.length) FEATURED.push(...PROJECTS.slice(0, 5))

// ── Viewer signals ───────────────────────────────────────────────────────────
// One store per account; follows sign-out / sign-in as a different user.
const signals = computed(() => useBrowseSignals(store.authUser?.id || 'guest'))

// ── Featured ─────────────────────────────────────────────────────────────────
const featIdx = ref(0)
const featDir = ref(1)
const featured = computed(() => FEATURED[featIdx.value])
const featuredTree = computed(() => treeOf(featured.value))
const featuredAuthor = computed(() => profileById.get(featured.value.authorId) || null)
const featuredLiked = computed(() => signals.value.isLiked(featured.value.id))
const featuredSaved = computed(() => signals.value.isSaved(featured.value.id))
const featuredLikes = computed(() => featured.value.likes + (featuredLiked.value ? 1 : 0))
function stepFeatured(d) {
  featDir.value = d
  featIdx.value = (featIdx.value + d + FEATURED.length) % FEATURED.length
}
const pad = (n) => String(n).padStart(2, '0')

// ── Query, filters, sort ─────────────────────────────────────────────────────
const query = ref('')
const filters = reactive({ ...EMPTY_FILTERS, access: [] })
const collectionId = ref(null)
const sortBy = ref(readPref('browse:sort', 'forYou'))
watch(sortBy, (v) => writePref('browse:sort', v))

function readPref(key, fallback) {
  try {
    const v = localStorage.getItem(key)
    return v && SORT_KEYS.includes(v) ? v : fallback
  } catch {
    return fallback
  }
}
function writePref(key, v) {
  try {
    localStorage.setItem(key, v)
  } catch {
    /* ignore */
  }
}

const activeCollection = computed(
  () => COLLECTIONS.find((c) => c.id === collectionId.value) || null
)
const filtering = computed(
  () =>
    !!query.value.trim() ||
    filters.genre !== 'all' ||
    filters.access.length > 0 ||
    filters.size !== 'any' ||
    filters.lang !== 'any' ||
    !!collectionId.value
)

const ownText = computed(() =>
  store.projects.map((p) => `${p.name} ${p.description || ''}`).join(' ')
)
const signalInput = computed(() => ({
  liked: signals.value.state.liked,
  saved: signals.value.state.saved,
  viewed: signals.value.state.viewed,
  followed: signals.value.state.followed,
  grafted: Object.keys(signals.value.state.grafts),
  locale: locale.value,
  ownText: ownText.value
}))
const recs = computed(() => recommend(PROJECTS, signalInput.value, 8))
const forYouScores = computed(() => {
  const all = recommend(PROJECTS, { ...signalInput.value, liked: [], grafted: [] }, PROJECTS.length)
  return new Map(all.map((r) => [r.project.id, r.score]))
})

const searchHits = computed(() => searchProjects(PROJECTS, PROFILES, query.value))
const inCollection = (p) =>
  !activeCollection.value || activeCollection.value.projectIds.includes(p.id)

const results = computed(() => {
  const hits = searchHits.value.filter(
    (h) => matchesFilters(h.project, filters) && inCollection(h.project)
  )
  if (query.value.trim() && sortBy.value === 'forYou') return hits // relevance order
  const hitOf = new Map(hits.map((h) => [h.project.id, h]))
  return sortProjects(
    hits.map((h) => h.project),
    sortBy.value,
    forYouScores.value
  ).map((p) => hitOf.get(p.id))
})

// One sponsored card joins the grid after the 6th tree (free plans only).
const AD_AFTER = 6
const gridItems = computed(() => {
  const items = results.value.map((h, i) => ({ key: h.project.id, h, i }))
  if (!store.adFree && items.length > AD_AFTER) items.splice(AD_AFTER, 0, { key: '__ad', ad: true })
  return items
})

// Facet counts honour every other active filter. Computed once per change
// (not per render) — each is a pass over the search hits.
const genreCounts = computed(() => {
  const out = new Map()
  for (const g of GENRES) {
    out.set(
      g,
      searchHits.value.filter(
        (h) => matchesFilters(h.project, { ...filters, genre: g }) && inCollection(h.project)
      ).length
    )
  }
  return out
})
const modeCounts = computed(() => {
  const out = new Map()
  for (const m of ACCESS_MODES) {
    out.set(
      m,
      searchHits.value.filter(
        (h) => matchesFilters(h.project, { ...filters, access: [m] }) && inCollection(h.project)
      ).length
    )
  }
  return out
})
function toggleAccess(m) {
  const i = filters.access.indexOf(m)
  if (i === -1) filters.access.push(m)
  else filters.access.splice(i, 1)
}

function clearAll() {
  query.value = ''
  Object.assign(filters, { ...EMPTY_FILTERS, access: [] })
  collectionId.value = null
}

// ── Shelves ──────────────────────────────────────────────────────────────────
const creators = computed(() =>
  [...PROFILES].sort(
    (a, b) =>
      Number(signals.value.isFollowing(a.id)) - Number(signals.value.isFollowing(b.id)) ||
      b.followers - a.followers
  )
)
const myPublic = computed(() => store.projects.filter((p) => p.visibility === 'public'))
function hueOf(p) {
  if (p.hue != null) return p.hue
  let h = 0
  for (const ch of p.id) h = (h * 31 + ch.charCodeAt(0)) % 360
  return h
}
function collTitle(c) {
  return c.title[locale.value] || c.title.en
}
function reasonText(r) {
  switch (r.kind) {
    case 'because':
      return t('browse.reasons.because', { title: projectById.get(r.ref)?.title })
    case 'creator':
      return t('browse.reasons.creator', { name: profileById.get(r.ref)?.displayName })
    case 'yours':
      return t('browse.reasons.yours', { word: r.ref })
    case 'lang':
      return t('browse.reasons.lang')
    default:
      return t('browse.reasons.trending')
  }
}
const fmt = computed(
  () => new Intl.NumberFormat(locale.value, { notation: 'compact', maximumFractionDigits: 1 })
)
function compactNum(n) {
  return fmt.value.format(n)
}

const rowRef = ref(null)
function scrollRow(dir) {
  const el = rowRef.value
  if (el) el.scrollBy({ left: dir * el.clientWidth * 0.8, behavior: 'smooth' })
}

// Recent activity — a short static list (no timers, nothing animating).
const activity = computed(() =>
  ACTIVITY.slice(0, 6).map(([who, verb, pid], i) => {
    const p = profileById.get(who)
    return {
      key: i,
      who,
      avatar: p.avatar,
      hue: p.hue,
      name: p.displayName,
      verb: t('browse.activity.' + verb),
      title: projectById.get(pid).title,
      projectId: pid
    }
  })
)

// ── Dialogs ──────────────────────────────────────────────────────────────────
const detailId = ref(null)
const detailHits = ref([])
const profileId = ref(null)
const detailProject = computed(() => (detailId.value ? projectById.get(detailId.value) : null))
const profile = computed(() => (profileId.value ? profileById.get(profileId.value) : null))

function openProject(id, hits = []) {
  profileId.value = null
  detailHits.value = Array.isArray(hits) ? hits : []
  detailId.value = id
}
function openProfile(id) {
  profileId.value = id
}
function openCollection(id) {
  collectionId.value = id
  nextTick(() =>
    document.querySelector('.bp-results')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  )
}
function searchTag(tag) {
  detailId.value = null
  query.value = tag
  scrollRef.value?.scrollTo({ top: 0, behavior: 'smooth' })
}

// Sharing settings live on the Projects page (edit details → visibility).
function manageMine() {
  store.toggleBrowsePage(false)
  store.toggleProjectsPage(true)
}

// Detail / creator overlays sit on top: the page behind them is inert.
const overlayOpen = computed(() => !!detailProject.value || !!profile.value)

function surprise() {
  const pool = (results.value.length ? results.value.map((h) => h.project) : PROJECTS).filter(
    (p) => p.id !== detailId.value
  )
  const pick = pool[Math.floor(Math.random() * pool.length)]
  if (pick) openProject(pick.id)
}

function close() {
  store.toggleBrowsePage(false)
}

// ── Open / close & keys ──────────────────────────────────────────────────────
const scrollRef = ref(null)
const searchRef = ref(null)
// The grid's staggered entrance plays once per opening, not on every filter.
const intro = ref(false)
let introTimer = null
function endIntro() {
  intro.value = false
}
watch(
  () => store.browsePageOpen,
  async (open) => {
    clearTimeout(introTimer)
    if (!open) return
    // Back from a visit (Open tree → Back to Browse): reopen that tree's page.
    const back = store.browseReturnId
    store.browseReturnId = null
    detailId.value = back && projectById.has(back) ? back : null
    profileId.value = null
    intro.value = true
    introTimer = setTimeout(endIntro, 1200)
    await nextTick()
    scrollRef.value?.scrollTo({ top: 0 })
  },
  { immediate: true }
)

function onKeydown(e) {
  if (!store.browsePageOpen || store.curtain.active) return
  const el = e.target
  const typing =
    el &&
    (el.tagName === 'INPUT' ||
      el.tagName === 'TEXTAREA' ||
      el.tagName === 'SELECT' ||
      el.isContentEditable)
  if (e.key === 'Escape') {
    if (profileId.value) profileId.value = null
    else if (detailId.value) detailId.value = null
    else if (!typing) close()
    return
  }
  if (e.key === '/' && !typing && singleKeyAllowed(e) && !detailId.value && !profileId.value) {
    e.preventDefault()
    searchRef.value?.focus()
  }
}
onMounted(() => window.addEventListener('keydown', onKeydown))
onUnmounted(() => {
  window.removeEventListener('keydown', onKeydown)
  clearTimeout(introTimer)
})
</script>

<style scoped>
/* An editorial archive: a serif display face, hairline rules, numbered
   sections, and the trees themselves as the artwork. Motion is one-shot
   (the featured plate inks in, the grid rises once) and transform/opacity
   only; nothing loops, so an idle page costs nothing. */
.bp-root {
  --bp-display: var(--font-ink-serif);
  /* The bundled serif has no italic face: never let the browser fake one
     (a slanted CJK title looks broken). Italic falls back to upright. */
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
.bp-topbar {
  position: relative;
  z-index: 2;
  display: flex;
  align-items: center;
  gap: 12px;
  height: 52px;
  padding: 0 22px;
  border-bottom: 1px solid var(--border);
  background: var(--surface);
}
.bp-back {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: var(--ctl-md);
  padding: 0 10px 0 6px;
  border: none;
  border-radius: var(--r-xs);
  background: transparent;
  color: var(--t2);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}
.bp-back:hover {
  color: var(--t1);
  background: var(--hover);
}
.bp-back-arrow {
  transition: transform var(--dur-slow) var(--ease-out);
}
.bp-back:hover .bp-back-arrow {
  transform: translateX(-3px);
}
.bp-sep {
  width: 1px;
  height: 20px;
  background: var(--border-strong);
}
.bp-brand {
  display: inline-flex;
  align-items: baseline;
  gap: 8px;
  min-width: 0;
  white-space: nowrap;
}
.bp-mark {
  width: 20px;
  height: 20px;
  align-self: center;
  fill: var(--accent-strong);
  stroke: var(--accent-text);
  stroke-width: 1.6;
  stroke-linecap: round;
}
.bp-mark circle {
  stroke: none;
}
.bp-brand-name {
  font-family: var(--bp-display);
  font-size: 19px;
  font-weight: 600;
  color: var(--t1);
}
.bp-brand-sub {
  font-family: var(--bp-display);
  font-style: italic;
  font-size: 14px;
  color: var(--t3);
  overflow: hidden;
  text-overflow: ellipsis;
}
.bp-surprise {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: var(--ctl-md);
  margin-left: auto;
  padding: 0 12px;
  border-radius: var(--r-xs);
  border: 1px solid var(--control-border);
  background: var(--surface);
  color: var(--t1);
  font-weight: 600;
  font-size: 13px;
  cursor: pointer;
  white-space: nowrap;
}
.bp-surprise:hover {
  background: var(--hover);
}
.bp-surprise .ui-icon {
  transition: transform var(--dur-slow) var(--ease-spring);
}
.bp-surprise:hover .ui-icon {
  transform: rotate(-12deg) scale(1.1);
}

/* ── Scroll + content ─────────────────────────────────────────────────────── */
.bp-scroll {
  position: relative;
  z-index: 1;
  flex: 1;
  overflow-y: auto;
  overflow-x: hidden;
}
.bp-content {
  max-width: 1260px;
  margin: 0 auto;
  padding: 0 28px 64px;
}

/* ── Masthead ─────────────────────────────────────────────────────────────── */
.bp-mast {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.05fr);
  gap: 40px;
  align-items: end;
  padding: 36px 0 24px;
}
.bp-title {
  margin: 0;
  font-family: var(--bp-display);
  font-size: clamp(32px, 4vw, 46px);
  font-weight: 600;
  line-height: 1.02;
  letter-spacing: -0.015em;
  color: var(--t1);
}
.bp-subtitle {
  max-width: 540px;
  margin: 10px 0 0;
  font-size: 14.5px;
  line-height: 1.55;
  color: var(--t2);
}
.bp-search {
  position: relative;
}
.bp-search .bp-search-field {
  --sf-h: 48px;
}
.bp-search .bp-search-field :deep(.sf-input) {
  padding-right: 44px;
  border-radius: var(--r-sm);
  background: var(--surface);
  border: 1px solid var(--control-border);
  box-shadow: var(--shadow-sm);
  color: var(--t1);
  font-size: 15px;
}
.bp-search .bp-search-field :deep(.sf-input:focus) {
  border-color: var(--accent);
  box-shadow:
    var(--shadow-sm),
    0 0 0 3px rgba(var(--accent-rgb), 0.2);
}
.bp-kbd {
  position: absolute;
  right: 14px;
  top: 50%;
  transform: translateY(-50%);
  pointer-events: none;
}
.bp-try {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 2px 6px;
  margin: 10px 0 0;
  font-size: 12.5px;
  color: var(--t3);
}
.bp-try > span:first-child {
  font-family: var(--bp-display);
  font-style: italic;
  font-size: 14px;
  margin-right: 2px;
}
.bp-try-link {
  padding: 0;
  border: none;
  background: none;
  color: var(--accent-text);
  font-size: 12.5px;
  cursor: pointer;
  text-decoration: underline;
  text-decoration-color: rgba(var(--accent-rgb), 0.35);
  text-underline-offset: 3px;
}
.bp-try-link:hover {
  text-decoration-color: currentColor;
}
.bp-try-item:not(:last-child)::after {
  content: ',';
}

/* ── Featured plate ───────────────────────────────────────────────────────── */
.bp-feature {
  /* the plate's palette — light ink on a night plate by default */
  --plate-hi: hsl(var(--h) 34% 20%);
  --plate-lo: hsl(var(--h) 32% 9%);
  --grid: rgba(255, 255, 255, 0.055);
  --mt-plate: hsl(var(--h) 30% 12%);
  --mt-line: hsl(var(--h) 55% 86% / 0.42);
  --mt-strong: hsl(var(--h) 70% 88% / 0.78);
  --mt-label: hsl(var(--h) 30% 92% / 0.82);
  --mt-rule: hsl(var(--h) 40% 90% / 0.12);
  --cap: hsl(var(--h) 30% 90% / 0.62);
  display: grid;
  grid-template-columns: minmax(300px, 5fr) 7fr;
  min-height: 400px;
  border: 1px solid var(--border);
  border-radius: var(--r-lg);
  background: var(--surface);
  box-shadow: var(--shadow-sm);
  overflow: hidden;
}
.bp-feature-text {
  display: flex;
  flex-direction: column;
  padding: 22px 28px 26px;
  border-right: 1px solid var(--border);
}
.bp-kicker {
  display: flex;
  align-items: center;
  gap: 12px;
  padding-bottom: 14px;
  margin-bottom: 18px;
  border-bottom: 1px solid var(--border);
}
.bp-kicker-label {
  font-size: 11.5px;
  font-weight: 700;
  letter-spacing: 0.14em;
  text-transform: uppercase;
  color: var(--accent-text);
}
.bp-kicker-count {
  font-family: var(--bp-display);
  font-size: 15px;
  color: var(--t2);
  font-variant-numeric: tabular-nums;
}
.bp-kicker-count i {
  margin: 0 3px;
  color: var(--t3);
}
.bp-kicker-nav,
.bp-shelf-nav {
  display: inline-flex;
  gap: 4px;
  margin-left: auto;
}
.bp-nav-btn {
  display: inline-grid;
  place-items: center;
  width: var(--ctl-sm);
  height: var(--ctl-sm);
  padding: 0;
  border: 1px solid var(--border-strong);
  border-radius: 50%;
  background: var(--surface);
  color: var(--t2);
  cursor: pointer;
  transition:
    background var(--dur) ease,
    color var(--dur) ease;
}
.bp-nav-btn:hover {
  background: var(--hover);
  color: var(--t1);
}
.bp-feature-copy {
  display: flex;
  flex-direction: column;
  flex: 1;
}
.bp-feature-title {
  margin: 0;
  font-family: var(--bp-display);
  font-size: clamp(28px, 3vw, 40px);
  font-weight: 600;
  line-height: 1.05;
  letter-spacing: -0.012em;
  color: var(--t1);
}
.bp-feature-era {
  margin: 8px 0 0;
  font-family: var(--bp-display);
  font-size: 16px;
  letter-spacing: 0.02em;
  color: var(--t2);
}
.bp-feature-blurb {
  margin: 12px 0 0;
  font-size: 14px;
  line-height: 1.6;
  color: var(--t2);
}
.bp-feature-author {
  align-self: flex-start;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  margin-top: 14px;
  padding: 0;
  border: none;
  background: none;
  color: var(--t1);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}
.bp-feature-author:hover {
  text-decoration: underline;
  text-underline-offset: 3px;
}
.bp-handle {
  font-weight: 400;
  color: var(--t3);
}
.bp-av {
  width: 24px;
  height: 24px;
  flex-shrink: 0;
  border-radius: 50%;
  display: grid;
  place-items: center;
  color: var(--t1);
  background: hsl(var(--ah, 220) 45% 50% / 0.2);
  box-shadow: inset 0 0 0 1px hsl(var(--ah, 220) 45% 50% / 0.35);
}
.bp-feature-stats {
  display: flex;
  margin: auto 0 0;
  padding-top: 20px;
}
.bp-feature-stats div {
  padding: 0 18px;
  border-left: 1px solid var(--border);
}
.bp-feature-stats div:first-child {
  padding-left: 0;
  border-left: none;
}
.bp-feature-stats dt {
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--t3);
}
.bp-feature-stats dd {
  margin: 2px 0 0;
  font-family: var(--bp-display);
  font-size: 30px;
  font-weight: 500;
  line-height: 1;
  color: var(--t1);
  font-variant-numeric: tabular-nums lining-nums;
}
.bp-feature-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 22px;
}
.bp-open-btn {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: var(--ctl-lg);
  padding: 0 18px;
  border: none;
  border-radius: var(--r-sm);
  background: var(--accent-strong);
  color: var(--on-accent);
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
  box-shadow: var(--shadow-sm);
}
.bp-open-btn:hover {
  filter: brightness(1.08);
}
.bp-open-arrow {
  transition: transform var(--dur-slow) var(--ease-spring);
}
.bp-open-btn:hover .bp-open-arrow {
  transform: translateX(4px);
}
.bp-icon-btn {
  display: inline-grid;
  place-items: center;
  width: var(--ctl-lg);
  height: var(--ctl-lg);
  padding: 0;
  border: 1px solid var(--control-border);
  border-radius: var(--r-sm);
  background: var(--surface);
  color: var(--t2);
  cursor: pointer;
}
.bp-icon-btn:hover {
  background: var(--hover);
  color: var(--t1);
}
.bp-icon-btn .ui-icon {
  transition: transform var(--dur-slow) var(--ease-spring);
}
.bp-icon-btn:active .ui-icon {
  transform: scale(0.8);
}
.bp-icon-btn.on .ui-icon {
  fill: currentColor;
}
.bp-icon-btn.like.on {
  color: var(--danger-text);
}
.bp-icon-btn.save.on {
  color: var(--accent-text);
}

.bp-feature-art {
  position: relative;
  margin: 0;
  min-height: 320px;
  background:
    radial-gradient(circle, var(--grid) 1px, transparent 1.5px) 0 0 / 18px 18px,
    radial-gradient(120% 110% at 30% 0%, var(--plate-hi), var(--plate-lo) 78%);
}
.bp-feature-hit {
  position: absolute;
  inset: 0;
  z-index: 1;
  padding: 0;
  border: none;
  background: transparent;
  cursor: zoom-in;
}
.bp-feature-hit:focus-visible {
  outline: 2px solid var(--focus-color);
  outline-offset: -4px;
}
.bp-feature-plate {
  position: absolute;
  inset: 34px 36px 52px;
}
.bp-feature-art figcaption {
  position: absolute;
  left: 22px;
  right: 22px;
  bottom: 16px;
  font-family: var(--bp-display);
  font-size: 14px;
  color: var(--cap);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
:root[data-theme='light'] .bp-feature,
:root[data-theme='medieval'] .bp-feature {
  --plate-hi: hsl(var(--h) 55% 98%);
  --plate-lo: hsl(var(--h) 38% 90%);
  --grid: hsl(var(--h) 30% 30% / 0.1);
  --mt-plate: hsl(var(--h) 50% 97%);
  --mt-line: hsl(var(--h) 30% 26% / 0.45);
  --mt-strong: hsl(var(--h) 40% 24% / 0.8);
  --mt-node: hsl(var(--h) 20% 26%);
  --mt-m: #3d68b8;
  --mt-f: #b8456f;
  --mt-hit: #c98200;
  --mt-label: hsl(var(--h) 30% 18% / 0.85);
  --mt-rule: hsl(var(--h) 30% 30% / 0.18);
  --cap: hsl(var(--h) 25% 25% / 0.7);
}

/* featured swap: the copy slides the way you stepped */
.feat-next-enter-active,
.feat-prev-enter-active {
  transition:
    opacity 0.28s ease,
    transform 0.36s var(--ease-out);
}
.feat-next-leave-active,
.feat-prev-leave-active {
  transition:
    opacity 0.14s ease,
    transform 0.14s ease;
}
.feat-next-enter-from,
.feat-prev-leave-to {
  opacity: 0;
  transform: translateX(18px);
}
.feat-next-leave-to,
.feat-prev-enter-from {
  opacity: 0;
  transform: translateX(-18px);
}

/* ── Access staircase + log ───────────────────────────────────────────────── */
.bp-pair {
  display: grid;
  grid-template-columns: minmax(0, 7fr) minmax(260px, 4fr);
  gap: 20px;
  margin-top: 20px;
}
.bp-access,
.bp-log {
  padding: 18px 20px 20px;
  border: 1px solid var(--border);
  border-radius: var(--r-lg);
  background: var(--surface);
}
.bp-block-head h2 {
  margin: 0;
  font-family: var(--bp-display);
  font-size: 21px;
  font-weight: 600;
  color: var(--t1);
}
.bp-block-head p {
  margin: 4px 0 0;
  font-size: 12.5px;
  line-height: 1.5;
  color: var(--t3);
}
.bp-stair {
  display: grid;
  grid-template-columns: auto repeat(4, minmax(0, 1fr));
  gap: 0 6px;
  margin-top: 14px;
}
.bp-stair-labels,
.bp-stair-col {
  display: grid;
  grid-template-rows: 46px repeat(4, 26px) auto;
  row-gap: 4px;
}
.bp-stair-labels {
  padding-right: 6px;
}
.bp-stair-label {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  font-size: 12px;
  color: var(--t3);
  white-space: nowrap;
}
.bp-stair-col {
  padding: 0 0 8px;
  border: 1px solid transparent;
  border-radius: var(--r-sm);
  background: transparent;
  color: var(--t1);
  cursor: pointer;
  text-align: left;
  transition:
    background var(--dur) ease,
    border-color var(--dur) ease;
}
.bp-stair-col:hover {
  background: var(--elevated);
}
.bp-stair-col.on {
  border-color: rgba(var(--accent-rgb), 0.55);
  background: rgba(var(--accent-rgb), 0.08);
}
.bp-stair-head {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 0 8px;
  min-width: 0;
  color: var(--accent-text);
}
.bp-stair-name {
  min-width: 0;
  font-family: var(--bp-display);
  font-size: 16px;
  font-weight: 600;
  color: var(--t1);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.bp-stair-count {
  margin-left: auto;
  font-size: 11.5px;
  color: var(--t3);
  font-variant-numeric: tabular-nums;
}
.bp-stair-cell {
  display: grid;
  place-items: center;
  margin: 0 8px;
  border-radius: 4px;
  border: 1px dashed var(--border-strong);
  color: var(--accent-text);
}
.bp-stair-cell.ok {
  border: none;
  background: rgba(var(--accent-rgb), calc(0.1 + var(--i) * 0.045));
  box-shadow: inset 0 -2px 0 rgba(var(--accent-rgb), 0.35);
}
.bp-stair-col.on .bp-stair-cell.ok {
  background: var(--accent-strong);
  color: var(--on-accent);
  box-shadow: none;
}
.bp-stair-short {
  padding: 4px 8px 0;
  font-size: 12px;
  line-height: 1.35;
  color: var(--t2);
}

.bp-log-list {
  position: relative;
  margin: 12px 0 0;
  padding: 0;
  list-style: none;
}
/* a thread down the left: the log reads as a timeline */
.bp-log-list::before {
  content: '';
  position: absolute;
  left: 11.5px;
  top: 10px;
  bottom: 10px;
  width: 1px;
  background: var(--border-strong);
}
.bp-log-list li {
  position: relative;
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 6px 0;
  font-size: 12.5px;
  line-height: 1.45;
  color: var(--t2);
}
.bp-log-list .bp-av {
  background: var(--surface);
  box-shadow:
    0 0 0 3px var(--surface),
    inset 0 0 0 1px hsl(var(--ah, 220) 45% 50% / 0.5);
  color: hsl(var(--ah, 220) 45% 50%);
}
.bp-log-text {
  min-width: 0;
  padding-top: 2px;
}
.bp-log-who,
.bp-log-what {
  padding: 0;
  border: none;
  background: none;
  font-size: 12.5px;
  cursor: pointer;
  text-align: left;
}
.bp-log-who {
  color: var(--t1);
  font-weight: 600;
}
.bp-log-what {
  font-family: var(--bp-display);
  font-size: 14px;
  color: var(--accent-text);
}
.bp-log-who:hover,
.bp-log-what:hover {
  text-decoration: underline;
  text-underline-offset: 2px;
}

.bp-mock-note {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  margin: 16px 0 0;
  font-size: 12.5px;
  line-height: 1.5;
  color: var(--t3);
}
.bp-mock-note .ui-icon {
  flex-shrink: 0;
  margin-top: 2px;
  color: var(--amber);
}

/* ── Filters: text tabs + controls, sticky ────────────────────────────────── */
.bp-filters {
  position: sticky;
  top: 0;
  z-index: 3;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 16px;
  margin: 18px -28px 0;
  padding: 0 28px;
  background: var(--bg);
  border-bottom: 1px solid var(--border-strong);
}
.bp-genres {
  display: flex;
  flex-wrap: wrap;
  align-self: stretch;
}
.bp-genre {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 46px;
  padding: 0 11px;
  border: none;
  background: transparent;
  color: var(--t2);
  font-size: 13.5px;
  font-weight: 600;
  cursor: pointer;
}
.bp-genre::after {
  content: '';
  position: absolute;
  left: 8px;
  right: 8px;
  bottom: -1px;
  height: 2px;
  border-radius: 2px 2px 0 0;
  background: var(--accent);
  transform: scaleX(0);
  transition: transform var(--dur-slow) var(--ease-out);
}
.bp-genre:hover {
  color: var(--t1);
}
.bp-genre.on {
  color: var(--t1);
}
.bp-genre.on::after {
  transform: scaleX(1);
}
.bp-genre-n {
  font-size: 11.5px;
  font-weight: 400;
  color: var(--t3);
  font-variant-numeric: tabular-nums;
}
.bp-filter-right {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  padding: 7px 0;
}
.bp-seg {
  display: inline-flex;
  align-items: stretch;
  height: var(--ctl-sm);
  border-radius: var(--r-xs);
  border: 1px solid var(--control-border);
  overflow: hidden;
}
.bp-seg-btn {
  display: inline-flex;
  align-items: center;
  padding: 0 10px;
  border: none;
  border-left: 1px solid var(--border);
  background: var(--surface);
  color: var(--t2);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}
.bp-seg-btn:first-child {
  border-left: none;
}
.bp-seg-btn:hover {
  color: var(--t1);
}
.bp-seg-btn.on {
  background: var(--accent-strong);
  color: var(--on-accent);
}
.bp-seg-btn:focus-visible {
  outline: 2px solid var(--focus-color);
  outline-offset: -2px;
}
.bp-select {
  width: auto;
  height: var(--ctl-sm);
  padding: 0 8px;
  border-radius: var(--r-xs);
  border: 1px solid var(--control-border);
  background: var(--surface);
  color: var(--t1);
  font-size: 12.5px;
  cursor: pointer;
}
.bp-select:focus-visible {
  outline: 2px solid var(--focus-color);
  outline-offset: 2px;
}
.bp-select.bare {
  height: 100%;
  border: none;
  background: transparent;
  padding-left: 0;
  font-weight: 600;
}
.bp-sort {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: var(--ctl-sm);
  padding-left: 8px;
  border-radius: var(--r-xs);
  border: 1px solid var(--control-border);
  background: var(--surface);
  color: var(--t3);
}

/* ── Shelves ──────────────────────────────────────────────────────────────── */
.bp-shelf,
.bp-ad-banner {
  margin-top: 34px;
}
.bp-shelf-head {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 4px 12px;
  margin-bottom: 14px;
}
.bp-shelf-no {
  font-family: var(--bp-display);
  font-style: italic;
  font-size: 15px;
  color: var(--accent-text);
  font-variant-numeric: tabular-nums;
}
.bp-shelf-head h2 {
  margin: 0;
  font-family: var(--bp-display);
  font-size: 24px;
  font-weight: 600;
  letter-spacing: -0.01em;
  color: var(--t1);
}
.bp-shelf-head p {
  margin: 0;
  font-size: 12.5px;
  color: var(--t3);
}
.bp-shelf-rule {
  flex: 1;
  min-width: 24px;
  align-self: center;
  height: 1px;
  background: var(--border-strong);
}
.bp-shelf-nav {
  align-self: center;
  margin-left: 0;
}
.bp-row {
  display: grid;
  grid-auto-flow: column;
  grid-auto-columns: 232px;
  gap: 16px;
  overflow-x: auto;
  padding: 2px 2px 14px;
  margin: 0 -2px;
  scroll-snap-type: x proximity;
  scrollbar-width: thin;
}
.bp-row > * {
  scroll-snap-align: start;
}

/* Collections: index folders — a tab, a title, and the trees as colour chips */
.bp-collections {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
  gap: 22px 14px;
  padding-top: 10px;
}
.bp-coll {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 6px;
  min-height: 112px;
  padding: 14px 14px 12px;
  border: 1px solid var(--border);
  border-radius: 0 var(--r-md) var(--r-md) var(--r-md);
  background: var(--surface);
  color: var(--t1);
  cursor: pointer;
  text-align: left;
  box-shadow: var(--shadow-sm);
  transition: transform var(--dur-slow) var(--ease-out);
}
/* the folder tab */
.bp-coll::before {
  content: '';
  position: absolute;
  left: -1px;
  top: -10px;
  width: 64px;
  height: 10px;
  border: 1px solid var(--border);
  border-bottom: none;
  border-radius: var(--r-xs) var(--r-xs) 0 0;
  background: hsl(var(--h) 50% 50%);
}
.bp-coll:hover {
  transform: translateY(-3px);
}
.bp-coll-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
}
.bp-coll-icon {
  color: hsl(var(--h) 45% 50%);
}
.bp-coll-n {
  font-size: 11.5px;
  color: var(--t3);
}
.bp-coll-title {
  font-family: var(--bp-display);
  font-size: 18px;
  font-weight: 600;
  line-height: 1.15;
}
.bp-coll-strip {
  display: flex;
  gap: 3px;
  margin-top: auto;
  width: 100%;
}
.bp-coll-strip i {
  flex: 1;
  max-width: 28px;
  height: 6px;
  border-radius: 2px;
  background: hsl(var(--ch) 45% 50%);
}

/* Creators */
.bp-creators {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(340px, 100%), 1fr));
  gap: 12px;
}
.bp-creator {
  position: relative;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 14px;
  border: 1px solid var(--border);
  border-radius: var(--r-md);
  background: var(--surface);
  transition: border-color var(--dur) ease;
}
.bp-creator:hover {
  border-color: hsl(var(--h) 45% 50% / 0.6);
}
.bp-creator-open {
  position: absolute;
  inset: 0;
  z-index: 1;
  padding: 0;
  border: none;
  border-radius: inherit;
  background: transparent;
  cursor: pointer;
}
.bp-creator-open:focus-visible {
  outline: 2px solid var(--focus-color);
  outline-offset: -2px;
}
.bp-creator-av {
  width: 44px;
  height: 44px;
  flex-shrink: 0;
  border-radius: 50%;
  display: grid;
  place-items: center;
  color: hsl(var(--h) 50% 45%);
  background: hsl(var(--h) 45% 50% / 0.12);
  box-shadow:
    0 0 0 2px var(--surface),
    0 0 0 3.5px hsl(var(--h) 50% 50% / 0.55);
  transition: transform var(--dur-slow) var(--ease-spring);
}
.bp-creator:hover .bp-creator-av {
  transform: rotate(-8deg);
}
.bp-creator-id {
  display: flex;
  flex-direction: column;
  min-width: 0;
  flex: 1;
}
.bp-creator-name {
  font-family: var(--bp-display);
  font-size: 17px;
  font-weight: 600;
  line-height: 1.2;
  color: var(--t1);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.bp-creator-meta {
  font-size: 12px;
  color: var(--t3);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.bp-creator-trees {
  display: flex;
  gap: 3px;
  margin-top: 5px;
}
.bp-creator-trees i {
  width: 16px;
  height: 4px;
  border-radius: 2px;
  background: hsl(var(--ch) 45% 50%);
}
.bp-creator-follow {
  position: relative;
  z-index: 2;
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: var(--ctl-sm);
  padding: 0 10px;
  border-radius: var(--r-xs);
  border: 1px solid var(--control-border);
  background: var(--surface);
  color: var(--t1);
  font-weight: 600;
  font-size: 12px;
  cursor: pointer;
}
.bp-creator-follow:hover {
  background: var(--elevated);
}
.bp-creator-follow.on {
  border-color: transparent;
  color: var(--t2);
  background: var(--elevated);
}

.bp-yours {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
  gap: 12px;
}
.bp-mine {
  display: grid;
  grid-template-columns: 34px 1fr;
  grid-template-rows: auto auto;
  column-gap: 10px;
  align-items: center;
  padding: 11px 14px;
  border-radius: var(--r-md);
  border: 1px solid var(--border);
  border-left: 3px solid hsl(var(--h, 220) 45% 50%);
  background: var(--surface);
  color: var(--t1);
  cursor: pointer;
  text-align: left;
}
.bp-mine:hover {
  background: var(--hover);
}
.bp-mine.add {
  border: 1px dashed var(--border-strong);
  background: transparent;
}
.bp-mine-mode {
  grid-row: span 2;
  width: 34px;
  height: 34px;
  border-radius: var(--r-xs);
  display: grid;
  place-items: center;
  color: var(--accent-text);
  background: var(--elevated);
}
.bp-mine-name {
  font-family: var(--bp-display);
  font-weight: 600;
  font-size: 16px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.bp-mine-sub {
  font-size: 12px;
  color: var(--t3);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* ── Results ──────────────────────────────────────────────────────────────── */
.bp-results {
  margin-top: 38px;
  scroll-margin-top: 64px;
}
.bp-active-coll {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  align-self: center;
  height: var(--ctl-xs);
  padding: 0 4px 0 9px;
  border-radius: var(--r-xs);
  background: rgba(var(--accent-rgb), 0.12);
  color: var(--t1);
  font-size: 12.5px;
  font-weight: 600;
}
.bp-active-coll button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 18px;
  height: 18px;
  padding: 0;
  border-radius: 3px;
  border: none;
  background: transparent;
  color: var(--t2);
  cursor: pointer;
}
.bp-active-coll button:hover {
  background: var(--hover);
  color: var(--t1);
}
.bp-clear {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  align-self: center;
  height: var(--ctl-sm);
  padding: 0 10px;
  border: 1px solid var(--control-border);
  border-radius: var(--r-xs);
  background: var(--surface);
  color: var(--t1);
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
}
.bp-clear:hover {
  background: var(--hover);
}
.bp-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(268px, 100%), 1fr));
  gap: 20px 18px;
}
/* Off-screen cards skip style, layout and paint until scrolled near. */
.bp-grid-card {
  content-visibility: auto;
  contain-intrinsic-size: auto 310px;
}
.bp-grid.intro > .bp-grid-card {
  animation: bp-rise 0.5s var(--ease-out) backwards;
  animation-delay: calc(var(--i) * 45ms + 120ms);
}
@keyframes bp-rise {
  from {
    opacity: 0;
    transform: translateY(14px);
  }
}
.bp-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 44px 20px 52px;
  border: 1px dashed var(--border-strong);
  border-radius: var(--r-lg);
  text-align: center;
  color: var(--t2);
}
.bp-empty-art {
  width: 120px;
  height: 70px;
  fill: var(--accent-strong);
  stroke: var(--t3);
  stroke-width: 2;
  stroke-linecap: round;
}
.bp-empty-art circle {
  stroke: none;
}
.bp-empty-art circle.ghost {
  fill: none;
  stroke: var(--t3);
  stroke-dasharray: 3 3;
}
.bp-empty h3 {
  margin: 14px 0 0;
  font-family: var(--bp-display);
  font-size: 22px;
  font-weight: 600;
  color: var(--t1);
}
.bp-empty p {
  margin: 6px 0 16px;
  font-size: 13px;
}

/* ── Page & dialog transitions ────────────────────────────────────────────── */
.bpage-enter-active {
  transition:
    opacity 0.22s ease,
    transform 0.32s var(--ease-out);
}
.bpage-leave-active {
  transition: opacity 0.15s ease;
}
.bpage-enter-from {
  opacity: 0;
  transform: translateY(12px);
}
.bpage-leave-to {
  opacity: 0;
}
.bd-modal-enter-active,
.bd-modal-leave-active {
  transition: opacity 0.18s ease;
}
.bd-modal-enter-active :deep(.bd-panel),
.bd-modal-leave-active :deep(.bd-panel) {
  transition: transform 0.28s var(--ease-out);
}
.bd-modal-enter-from,
.bd-modal-leave-to {
  opacity: 0;
}
.bd-modal-enter-from :deep(.bd-panel) {
  transform: translateY(18px) scale(0.985);
}
.cp-drawer-enter-active,
.cp-drawer-leave-active {
  transition: opacity 0.2s ease;
}
.cp-drawer-enter-active :deep(.cp-drawer),
.cp-drawer-leave-active :deep(.cp-drawer) {
  transition: transform 0.3s var(--ease-out);
}
.cp-drawer-enter-from,
.cp-drawer-leave-to {
  opacity: 0;
}
.cp-drawer-enter-from :deep(.cp-drawer),
.cp-drawer-leave-to :deep(.cp-drawer) {
  transform: translateX(100%);
}

@media (max-width: 1020px) {
  .bp-mast {
    grid-template-columns: minmax(0, 1fr);
    gap: 18px;
  }
  .bp-feature {
    grid-template-columns: minmax(0, 1fr);
  }
  .bp-feature-text {
    border-right: none;
    border-bottom: 1px solid var(--border);
  }
  .bp-pair {
    grid-template-columns: minmax(0, 1fr);
  }
}
@media (max-width: 640px) {
  .bp-topbar {
    padding: 0 14px;
  }
  .bp-brand-sub {
    display: none;
  }
  .bp-content {
    padding: 0 16px 40px;
  }
  .bp-mast {
    padding-top: 22px;
  }
  .bp-feature-text {
    padding: 18px 18px 20px;
  }
  .bp-feature-stats div {
    padding: 0 12px;
  }
  .bp-feature-stats dd {
    font-size: 24px;
  }
  /* the row labels go; each column still reads as a little stack of ticks */
  .bp-stair {
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 0 4px;
  }
  .bp-stair-labels {
    display: none;
  }
  .bp-stair-col {
    /* a fixed head row so every column's ticks line up */
    grid-template-rows: 76px repeat(4, 22px) auto;
  }
  .bp-stair-head {
    flex-wrap: wrap;
    align-content: flex-start;
    gap: 2px 4px;
    padding: 6px 6px 4px;
  }
  .bp-stair-name {
    font-size: 13px;
    white-space: normal;
    line-height: 1.15;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
  }
  .bp-stair-count {
    margin-left: 0;
  }
  .bp-stair-cell {
    margin: 0 6px;
  }
  .bp-stair-short {
    padding: 4px 6px 0;
    font-size: 11.5px;
  }
  .bp-filters {
    margin: 16px -16px 0;
    padding: 0 16px;
  }
  .bp-genres {
    flex-wrap: nowrap;
    overflow-x: auto;
    width: 100%;
  }
  .bp-genre {
    flex-shrink: 0;
  }
  .bp-grid,
  .bp-creators {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media (prefers-reduced-motion: reduce) {
  .bp-grid.intro > .bp-grid-card {
    animation: none;
  }
  .bpage-enter-active,
  .bpage-leave-active,
  .feat-next-enter-active,
  .feat-prev-enter-active,
  .feat-next-leave-active,
  .feat-prev-leave-active,
  .bd-modal-enter-active,
  .bd-modal-leave-active,
  .cp-drawer-enter-active,
  .cp-drawer-leave-active {
    transition: none;
  }
  .bp-coll,
  .bp-creator-av {
    transition: none;
  }
  .bp-coll:hover,
  .bp-creator:hover .bp-creator-av {
    transform: none;
  }
}

/* ── Medieval: Roman capitals for the display face ──────────────────────── */
:root[data-theme='medieval'] .bp-root {
  --bp-display: var(--font-caps);
}

/* ── 水墨 ink theme ───────────────────────────────────────────────────────
   The community forest as an album of paintings on rice paper (<InkBackdrop>
   paints the backdrop). Panels sit in narrow silk mounts, titles are brushed;
   the featured plate becomes a painting on paper with the tree in ink. */
:root[data-theme='ink'] .bp-root {
  --bp-display: var(--font-brush);
}
:root[data-theme='ink'] .bp-topbar {
  background: color-mix(in srgb, var(--surface) 70%, transparent);
  border-bottom-color: rgba(48, 36, 20, 0.16);
}
:root[data-theme='ink'] .bp-title,
:root[data-theme='ink'] .bp-feature-title,
:root[data-theme='ink'] .bp-shelf-head h2,
:root[data-theme='ink'] .bp-block-head h2,
:root[data-theme='ink'] .bp-brand-name,
:root[data-theme='ink'] .bp-coll-title,
:root[data-theme='ink'] .bp-creator-name,
:root[data-theme='ink'] .bp-mine-name,
:root[data-theme='ink'] .bp-stair-name,
:root[data-theme='ink'] .bp-empty h3,
:root[data-theme='ink'] .bp-feature-stats dd {
  font-weight: 400;
}
:root[data-theme='ink'] .bp-brand-sub,
:root[data-theme='ink'] .bp-feature-era,
:root[data-theme='ink'] .bp-try > span:first-child,
:root[data-theme='ink'] .bp-log-what,
:root[data-theme='ink'] .bp-shelf-no,
:root[data-theme='ink'] .bp-kicker-count,
:root[data-theme='ink'] .bp-feature-stats dd,
:root[data-theme='ink'] .bp-feature-art figcaption {
  font-family: var(--font-ink-serif);
}
:root[data-theme='ink'] .bp-back,
:root[data-theme='ink'] .bp-surprise,
:root[data-theme='ink'] .bp-seg,
:root[data-theme='ink'] .bp-select,
:root[data-theme='ink'] .bp-sort,
:root[data-theme='ink'] .bp-clear,
:root[data-theme='ink'] .bp-active-coll,
:root[data-theme='ink'] .bp-creator-follow,
:root[data-theme='ink'] .bp-open-btn,
:root[data-theme='ink'] .bp-icon-btn,
:root[data-theme='ink'] .bp-mine {
  border-radius: 3px 5px 4px 6px / 5px 3px 6px 4px;
  font-family: var(--font-ink-label);
}
:root[data-theme='ink'] .bp-genre,
:root[data-theme='ink'] .bp-try-link,
:root[data-theme='ink'] .bp-kicker-label {
  font-family: var(--font-ink-label);
}
:root[data-theme='ink'] .bp-open-btn {
  background:
    var(--ink-paper-light, none) center / 256px 256px,
    var(--accent-strong);
  background-blend-mode: multiply, normal;
  box-shadow: inset 0 0 0 1px rgba(90, 15, 10, 0.3);
}
:root[data-theme='ink'] .bp-search .bp-search-field :deep(.sf-input) {
  border-radius: 3px;
  border-color: var(--ink-mount-line);
  background: rgba(255, 251, 240, 0.8);
  box-shadow:
    0 0 0 3px var(--ink-silk),
    0 0 0 4px rgba(58, 42, 22, 0.2);
}
:root[data-theme='ink'] .bp-search .bp-search-field :deep(.sf-input:focus) {
  box-shadow:
    0 0 0 3px var(--ink-silk),
    0 0 0 4px rgba(179, 53, 42, 0.45);
}
:root[data-theme='ink'] .bp-feature,
:root[data-theme='ink'] .bp-access,
:root[data-theme='ink'] .bp-log,
:root[data-theme='ink'] .bp-coll,
:root[data-theme='ink'] .bp-creator {
  border-radius: 2px;
  border-color: var(--ink-mount-line);
  background: var(--ink-sheet), var(--surface);
  background-size: 512px 512px;
  box-shadow:
    0 0 0 3px var(--ink-silk),
    0 0 0 4px rgba(58, 42, 22, 0.2);
}
:root[data-theme='ink'] .bp-feature {
  --mt-plate: #efe7d4;
  --mt-line: rgba(28, 26, 23, 0.45);
  --mt-strong: rgba(179, 53, 42, 0.7);
  --mt-node: #2b2722;
  --mt-m: #3d5a73;
  --mt-f: #a2496a;
  --mt-hit: #b3352a;
  --mt-label: rgba(28, 26, 23, 0.82);
  --mt-rule: rgba(28, 26, 23, 0.14);
  --cap: rgba(28, 26, 23, 0.6);
}
:root[data-theme='ink'] .bp-feature-art {
  background:
    radial-gradient(80% 70% at 30% 20%, hsl(var(--h) 35% 55% / 0.16), transparent 62%),
    var(--ink-landscape, none) center bottom / auto 55% repeat-x,
    #efe7d4;
}
:root[data-theme='ink'] .bp-feature-text {
  border-right-color: var(--ink-mount-line);
}
:root[data-theme='ink'] .bp-coll::before {
  border-radius: 2px 2px 0 0;
  border-color: var(--ink-mount-line);
  background: hsl(var(--h) 30% 45%);
}
:root[data-theme='ink'] .bp-stair-cell.ok {
  border-radius: 1px;
}
:root[data-theme='ink'] .bp-filters {
  background: color-mix(in srgb, var(--surface) 94%, transparent);
  border-color: rgba(48, 36, 20, 0.2);
}
:root[data-theme='ink'] .bp-creator-av {
  border-radius: 4px 6px 3px 7px / 6px 3px 7px 4px;
  color: var(--t1);
}
:root[data-theme='ink'] .bp-mine {
  background: rgba(255, 251, 240, 0.55);
}
</style>
