<template>
  <Transition
    :name="isScroll ? 'pvs' : 'pv'"
    :duration="isScroll ? { enter: 500, leave: 900 } : undefined"
  >
    <div
      v-if="store.modalOpen && person"
      ref="overlayEl"
      class="pv-overlay"
      :class="{ 'pv-ink': store.isInk, 'pv-is-scroll': isScroll }"
      :style="accentVars"
      role="dialog"
      :aria-label="person.name || t('personModal.them')"
      @pointermove="onOverlayMove"
      @dragenter="mediaDrop.enter"
      @dragover="mediaDrop.over"
      @dragleave="mediaDrop.leave"
      @drop="mediaDrop.drop"
    >
      <!-- ── The presentation: cinematic page or 卷 handscroll (store.profileStyle).
           Swapping cross-plays: the page dissolves into ink as the scroll unrolls. ── -->
      <Transition name="pv-swap" :duration="{ enter: 1300, leave: 900 }">
        <div v-if="!isScroll" key="cine" class="pv-cine">
          <!-- ── Ambient background: blurred portrait, aurora, giant monogram ── -->
          <div class="pv-bg" aria-hidden="true">
            <div
              v-if="portraitUrl"
              class="pv-bg-photo"
              :style="{ backgroundImage: `url('${portraitUrl}')` }"
            ></div>
            <div class="pv-aurora pv-aurora-a"></div>
            <div class="pv-aurora pv-aurora-b"></div>
            <div class="pv-aurora pv-aurora-c"></div>
            <div class="pv-bg-word">{{ initialsOf(person.name) }}</div>
            <div class="pv-vignette"></div>
          </div>

          <!-- Cursor-following light -->
          <div ref="spotEl" class="pv-spotlight" aria-hidden="true"></div>

          <!-- ── Person content (keyed → animated person-to-person travel) ── -->
          <div class="pv-stage">
            <Transition :name="navDir < 0 ? 'pv-nav-b' : 'pv-nav-f'">
              <main :key="person.id" class="pv-main">
                <!-- Identity column -->
                <aside class="pv-identity">
                  <div
                    ref="cardEl"
                    v-clickable="portraitIndex >= 0"
                    class="pv-card"
                    :data-lore-avatar="person.id"
                    :class="{ 'pv-card-tilting': tilt.on, 'pv-card-dead': deceased }"
                    :style="cardStyle"
                    :aria-label="portraitIndex >= 0 ? t('a11y.profile.openPortrait') : undefined"
                    @pointermove="onCardMove"
                    @pointerleave="onCardLeave"
                    @click="portraitIndex >= 0 && (lightbox = portraitIndex)"
                  >
                    <div class="pv-card-float">
                      <div class="pv-card-inner">
                        <img
                          v-if="portraitUrl"
                          class="pv-card-img"
                          :src="portraitUrl"
                          alt=""
                          draggable="false"
                          decoding="async"
                        />
                        <div v-else class="pv-monogram">
                          <div class="pv-monogram-halo"></div>
                          <span class="pv-monogram-text">{{ initialsOf(person.name) }}</span>
                        </div>
                        <div class="pv-card-glare"></div>
                        <div class="pv-card-rim"></div>
                        <div v-if="deceased" class="pv-memoriam">
                          <UiIcon name="bird" :size="13" />
                          {{ t('personModal.inMemoriam') }}
                        </div>
                      </div>
                    </div>
                  </div>

                  <h1 class="pv-name" tabindex="-1">
                    <span class="sr-only">{{ person.name || t('personModal.them') }}</span>
                    <span
                      v-for="(ch, i) in nameChars"
                      :key="i + '-' + ch"
                      class="pv-ch"
                      aria-hidden="true"
                      :style="{ '--d': Math.min(i, 24) * 0.032 + 's' }"
                      >{{ ch }}</span
                    >
                  </h1>
                  <div class="pv-name-rule"></div>

                  <div class="pv-lifespan">
                    <template v-if="person.birth?.year || person.death?.year">
                      <span class="pv-year">{{ fmtDate(person.birth) || '?' }}</span>
                      <CitationChips v-bind="slotCite('birth')" :numbers="footnotes" />
                      <span class="pv-life-line" aria-hidden="true">
                        <span class="pv-life-dot" :class="{ 'pv-alive': !deceased }"></span>
                      </span>
                      <span class="pv-year">{{
                        deceased ? fmtDate(person.death) || '?' : t('personModal.present')
                      }}</span>
                      <CitationChips
                        v-if="deceased"
                        v-bind="slotCite('death')"
                        :numbers="footnotes"
                      />
                      <span v-if="age !== null" class="pv-age">{{
                        t('personModal.ageYrs', { n: age })
                      }}</span>
                    </template>
                    <span v-else class="pv-dim">{{ t('personModal.noDates') }}</span>
                  </div>

                  <div class="pv-chips">
                    <span v-if="person.gender && person.gender !== 'unknown'" class="pv-chip">
                      <UiIcon :name="genderIcon" :size="14" />
                      {{ genderLabel(person.gender) }}
                    </span>
                    <span v-if="asOfText('occupation', person.occupation)" class="pv-chip">
                      <UiIcon name="briefcase" :size="14" />
                      {{ asOfText('occupation', person.occupation) }}
                    </span>
                    <span v-if="asOfText('location', person.location)" class="pv-chip">
                      <UiIcon name="map-pin" :size="14" />
                      {{ asOfText('location', person.location) }}
                    </span>
                  </div>

                  <div v-if="personTags.length" class="pv-tags">
                    <span
                      v-for="tag in personTags"
                      :key="tag.id"
                      class="pv-tag"
                      :style="{ '--tc': tag.color || 'var(--pa)' }"
                    >
                      <span class="pv-tag-dot"></span>
                      <UiIcon v-if="tag.icon" :name="tag.icon" :size="13" />
                      {{ defaultNameLabel(tag.label) }}
                      <SmartTagMark v-if="tag.source === 'derived'" :tag="tag" :size="11" />
                    </span>
                  </div>

                  <div class="pv-stats">
                    <div class="pv-stat" style="--i: 0">
                      <span class="pv-stat-val">{{ statsShown.bonds }}</span>
                      <span class="pv-stat-key">{{ t('personModal.stats.bonds') }}</span>
                    </div>
                    <div class="pv-stat" style="--i: 1">
                      <span class="pv-stat-val">{{ statsShown.circle }}</span>
                      <span class="pv-stat-key">{{ t('personModal.stats.circle') }}</span>
                    </div>
                    <div class="pv-stat" style="--i: 2">
                      <span class="pv-stat-val">{{ statsShown.traits }}</span>
                      <span class="pv-stat-key">{{ t('personModal.stats.traits') }}</span>
                    </div>
                    <div class="pv-stat" style="--i: 3">
                      <span class="pv-stat-val">{{ statsShown.photos }}</span>
                      <span class="pv-stat-key">{{ t('personModal.stats.photos') }}</span>
                    </div>
                  </div>
                </aside>

                <!-- Detail column -->
                <section class="pv-content">
                  <!-- Constellation -->
                  <section v-if="ring1.length" class="pv-section" style="--i: 0">
                    <h2 class="pv-h">
                      {{ t('personModal.constellation') }}
                      <span class="pv-h-sub">{{
                        t('personModal.withinTwo', { n: circleCount })
                      }}</span>
                    </h2>
                    <div class="pv-orbit" :class="{ 'pv-orbit-lg': ring2.length }">
                      <div v-if="ring2.length" class="pv-ring pv-ring-2"></div>
                      <div class="pv-ring pv-ring-1"></div>

                      <div class="pv-orbit-center">
                        <div class="pv-orbit-halo"></div>
                        <div class="pv-orbit-me">
                          <img v-if="portraitUrl" :src="portraitUrl" alt="" draggable="false" />
                          <span v-else>{{ initialsOf(person.name) }}</span>
                        </div>
                      </div>

                      <div class="pv-spinner pv-spin-1">
                        <button
                          v-for="(sat, i) in ring1"
                          :key="sat.otherId"
                          class="pv-sat pv-sat-1"
                          :class="{ 'pv-sat-ended': sat.ended }"
                          :style="satStyle(i, ring1.length, ring2.length ? 132 : 118)"
                          :title="sat.roles + ' — ' + sat.name"
                          @click="navigateTo(sat.otherId)"
                        >
                          <span class="pv-sat-inner pv-counter-1">
                            <span class="pv-sat-avatar">
                              <img
                                v-if="sat.img"
                                :src="imageUrl(sat.img)"
                                alt=""
                                draggable="false"
                              />
                              <span v-else>{{ initialsOf(sat.name) }}</span>
                            </span>
                            <span class="pv-sat-label">
                              <b>{{ sat.roles }}</b
                              >{{ sat.name }}
                            </span>
                          </span>
                        </button>
                      </div>

                      <div v-if="ring2.length" class="pv-spinner pv-spin-2">
                        <button
                          v-for="(sat, i) in ring2"
                          :key="sat.otherId"
                          class="pv-sat pv-sat-2"
                          :style="satStyle(i, ring2.length, 208, 14)"
                          :title="sat.name"
                          @click="navigateTo(sat.otherId)"
                        >
                          <span class="pv-sat-inner pv-counter-2">
                            <span class="pv-sat-avatar">
                              <img
                                v-if="sat.img"
                                :src="imageUrl(sat.img)"
                                alt=""
                                draggable="false"
                              />
                              <span v-else>{{ initialsOf(sat.name) }}</span>
                            </span>
                            <span class="pv-sat-label"
                              ><b>{{ t('personModal.twoHops') }}</b
                              >{{ sat.name }}</span
                            >
                          </span>
                        </button>
                      </div>
                    </div>
                  </section>

                  <!-- Kinship: the whole family, named, beside the ancestor fan -->
                  <section v-if="relationshipChips.length" class="pv-section" style="--i: 1">
                    <h2 class="pv-h pv-h-kin">
                      {{ t('personModal.kinship') }}
                      <span class="pv-h-sub">{{ t('personModal.kinshipSub') }}</span>
                      <KinLangPicker class="pv-kin-lang" />
                    </h2>
                    <KinshipSection :person-id="person.id" @navigate="navigateTo" />
                  </section>

                  <!-- Special status: the anomalies they belong to -->
                  <section
                    v-if="store.anomaliesOf.has(person.id)"
                    class="pv-section"
                    style="--i: 1"
                  >
                    <h2 class="pv-h">
                      {{ t('anomalies.profile.title') }}
                      <span class="pv-h-sub">{{ store.anomaliesOf.get(person.id).length }}</span>
                    </h2>
                    <ProfileAge :person-id="person.id" @navigate="navigateTo" />
                    <ProfileAnomalies :person-id="person.id" @navigate="navigateTo" />
                  </section>

                  <!-- Story -->
                  <section v-if="person.bio && !bioIsLore" class="pv-section" style="--i: 1">
                    <h2 class="pv-h">{{ t('personModal.story') }}</h2>
                    <p class="pv-bio" :class="{ 'pv-bio-cap': person.bio.length > 140 }">
                      {{ person.bio }}
                    </p>
                  </section>

                  <!-- Lore: their lore pages + who mentions them (components/lore/) -->
                  <section v-if="lore.show" class="pv-section" style="--i: 2">
                    <h2 class="pv-h">
                      {{ t('lore.section') }}
                      <span v-if="lore.mentions.length" class="pv-h-sub">{{
                        t('lore.mentionCount', { n: lore.mentions.length })
                      }}</span>
                    </h2>
                    <ProfileLore :person-id="person.id" @navigate="navigateTo" />
                  </section>

                  <!-- Traits -->
                  <section v-if="plainTraitRows.length" class="pv-section" style="--i: 2">
                    <h2 class="pv-h">
                      {{ t('personModal.traits') }}
                      <span class="pv-h-sub">{{ plainTraitRows.length }}</span>
                    </h2>
                    <div class="pv-traits">
                      <div
                        v-for="(trait, i) in plainTraitRows"
                        :key="trait.id"
                        class="pv-trait"
                        :class="{ 'pv-trait-wide': trait.kind === 'para' }"
                        :style="{ '--i': i }"
                      >
                        <div class="pv-trait-head">
                          <UiIcon
                            v-if="trait.icon"
                            class="pv-trait-icon"
                            :name="trait.icon"
                            :size="14"
                          />
                          {{ trait.label }}
                          <!-- citations + confidence (sources/) -->
                          <CitationChips v-bind="valueCite(trait.id)" :numbers="footnotes" />
                          <span v-if="!store.readOnly" class="pv-trait-cite">
                            <CiteControl
                              v-bind="valueCiteCtl(trait.id)"
                              :label="trait.label"
                              @update="store.citeValue(person.id, trait.id, $event)"
                            />
                          </span>
                        </div>
                        <div v-if="trait.kind === 'slider'" class="pv-trait-slider">
                          <div class="pv-bar">
                            <div class="pv-bar-fill" :style="{ width: trait.pct + '%' }"></div>
                            <div class="pv-bar-spark" :style="{ left: trait.pct + '%' }"></div>
                          </div>
                          <div v-if="trait.left || trait.right" class="pv-bar-labels">
                            <span>{{ trait.left }}</span>
                            <span>{{ trait.right }}</span>
                          </div>
                        </div>
                        <div v-else-if="trait.kind === 'select'" class="pv-trait-value">
                          <span
                            v-if="trait.color"
                            class="pv-select-dot"
                            :style="{ background: trait.color }"
                          ></span>
                          {{ trait.text }}
                        </div>
                        <div
                          v-else-if="trait.kind === 'bool'"
                          class="pv-trait-value"
                          :class="trait.bool ? 'pv-bool-yes' : 'pv-bool-no'"
                        >
                          <UiIcon :name="trait.bool ? 'check' : 'x'" :size="16" :stroke="2.4" />
                          {{ trait.bool ? t('personForm.input.yes') : t('personForm.input.no') }}
                        </div>
                        <div v-else-if="trait.kind === 'para'" class="pv-trait-para">
                          {{ trait.text }}
                        </div>
                        <div v-else class="pv-trait-value">{{ trait.text }}</div>
                      </div>
                    </div>
                  </section>

                  <!-- Through the years: traits with a history, as of the scrubbed year -->
                  <ProfileTimeframes :person="person" style="--i: 3" />

                  <!-- Chronicle: their life, their story events, the eras they lived through -->
                  <section
                    v-if="lifeEvents.length || livedEras.length"
                    class="pv-section"
                    style="--i: 3"
                  >
                    <h2 class="pv-h pv-h-chron">
                      {{ t('personModal.chronicle') }}
                      <button
                        class="pv-chron-add"
                        type="button"
                        :title="t('personModal.addEventHint')"
                        @click="addStoryEvent"
                      >
                        <UiIcon name="plus" :size="14" />
                        {{ t('personModal.addEvent') }}
                      </button>
                    </h2>
                    <div v-if="livedEras.length" class="pv-eras">
                      <span class="pv-eras-k">{{ t('personModal.livedThrough') }}</span>
                      <button
                        v-for="(e, i) in livedEras"
                        :key="e.id"
                        class="pv-era"
                        :style="{ '--ec': e.color, '--i': i }"
                        :title="e.description || defaultNameLabel(e.name)"
                        @click="store.openEraEditor({ id: e.id })"
                      >
                        <UiIcon class="pv-era-ic" :name="e.icon || 'diamond'" :size="13" />
                        {{ defaultNameLabel(e.name) }}
                      </button>
                    </div>
                    <div class="pv-chron">
                      <div
                        v-for="(ev, i) in lifeEvents"
                        :key="i"
                        v-clickable="!!ev.personId || !!ev.eventId"
                        class="pv-ev"
                        :class="{ 'pv-ev-link': !!ev.personId || !!ev.eventId }"
                        :style="{ '--i': i, '--ec': ev.color || null }"
                        @click="onChronicleClick(ev)"
                      >
                        <div class="pv-ev-year">{{ ev.when }}</div>
                        <div class="pv-ev-node">
                          <span class="pv-ev-dot" :class="'pv-ev-' + ev.kind"></span>
                        </div>
                        <div class="pv-ev-body">
                          <UiIcon v-if="ev.icon" class="pv-ev-glyph" :name="ev.icon" :size="14" />
                          <span class="pv-ev-title">{{ ev.title }}</span>
                          <span v-if="ev.sub" class="pv-ev-sub">{{ ev.sub }}</span>
                        </div>
                      </div>
                    </div>
                  </section>

                  <!-- Bonds -->
                  <section v-if="bondGroups.length" class="pv-section" style="--i: 4">
                    <h2 class="pv-h">
                      {{ t('personModal.bonds') }}
                      <span class="pv-h-sub">{{ relationshipChips.length }}</span>
                    </h2>
                    <div v-for="g in bondGroups" :key="g.key" class="pv-band">
                      <div class="pv-band-name">{{ g.label }}</div>
                      <div class="pv-band-chips">
                        <button
                          v-for="(c, i) in g.chips"
                          :key="c.id"
                          class="pv-bond"
                          :class="{ 'pv-bond-ended': c.ended, 'pv-bond-unsure': bondUnsure(c.id) }"
                          :style="{ '--bc': c.color, '--i': i }"
                          @click="navigateTo(c.otherId)"
                        >
                          <span class="pv-bond-avatar">
                            <img v-if="c.img" :src="imageUrl(c.img)" alt="" draggable="false" />
                            <span v-else>{{ initialsOf(c.name) }}</span>
                          </span>
                          <span class="pv-bond-text">
                            <span class="pv-bond-role">
                              <UiIcon v-if="c.icon" :name="c.icon" :size="12" />
                              {{ c.role }}
                              <CitationChips v-bind="bondCite(c.id)" :numbers="footnotes" inert />
                            </span>
                            <span class="pv-bond-name">{{ c.name }}</span>
                          </span>
                          <span v-if="c.endedYear" class="pv-bond-endtag">{{
                            t('personModal.endedYear', { year: c.endedYear })
                          }}</span>
                        </button>
                      </div>
                    </div>
                  </section>

                  <!-- Gallery -->
                  <section v-if="images.length" class="pv-section" style="--i: 5">
                    <h2 class="pv-h">
                      {{ t('personModal.gallery') }}
                      <span class="pv-h-sub">{{ images.length }}</span>
                    </h2>
                    <div class="pv-gallery">
                      <button
                        v-for="(img, i) in images"
                        :key="img.id"
                        type="button"
                        class="pv-photo"
                        :style="{ '--i': i }"
                        :aria-label="
                          t('a11y.profile.photoN', {
                            n: i + 1,
                            total: images.length,
                            role: img.role ? imageRoleLabel(img.role) : ''
                          })
                        "
                        @click="lightbox = i"
                      >
                        <img
                          :src="imageUrl(img.file_path)"
                          alt=""
                          loading="lazy"
                          decoding="async"
                        />
                        <span v-if="img.role" class="pv-photo-role">{{
                          imageRoleLabel(img.role)
                        }}</span>
                        <span
                          v-if="img.is_primary"
                          class="pv-photo-star"
                          :title="t('personModal.primaryPhoto')"
                        >
                          <UiIcon name="star" :size="13" :label="t('personModal.primaryPhoto')" />
                        </span>
                      </button>
                    </div>
                  </section>

                  <!-- Sources: what their facts and bonds cite, numbered like footnotes -->
                  <section v-if="footnotes.size" class="pv-section" style="--i: 6">
                    <h2 class="pv-h">
                      {{ t('sources.profile.title') }}
                      <span class="pv-h-sub">{{ footnotes.size }}</span>
                    </h2>
                    <ProfileSources :footnotes="footnotes" headless />
                  </section>

                  <!-- Media: recordings, films, letters (components/media/) -->
                  <section v-if="mediaCount || !store.readOnly" class="pv-section" style="--i: 5">
                    <h2 class="pv-h">
                      {{ t('media.section') }}
                      <span v-if="mediaCount" class="pv-h-sub">{{ mediaCount }}</span>
                    </h2>
                    <MediaSection :person-id="person.id" />
                  </section>

                  <!-- Blank slate -->
                  <section v-if="isBlank" class="pv-section pv-empty" style="--i: 0">
                    <div class="pv-empty-mark">
                      <UiIcon name="sparkles" :size="34" :stroke="1.6" />
                    </div>
                    <div class="pv-empty-title">{{ t('personModal.blankTitle') }}</div>
                    <div class="pv-empty-text">
                      {{
                        t('personModal.blankText', { name: person.name || t('personModal.them') })
                      }}
                    </div>
                    <button
                      v-if="!store.readOnly"
                      type="button"
                      class="pv-act pv-empty-cta"
                      @click="store.openForm(person)"
                    >
                      <UiIcon name="pencil" :size="16" />
                      {{ t('personModal.startEditing') }}
                    </button>
                  </section>

                  <div class="pv-content-tail"></div>
                </section>
              </main>
            </Transition>
          </div>
        </div>
        <ProfileScroll
          v-else
          key="scroll"
          :profile="profile"
          @navigate="navigateTo"
          @lightbox="openLightbox"
          @edit="store.openForm(person)"
        />
      </Transition>

      <!-- ── Chrome ── -->
      <header class="pv-chrome">
        <button type="button" class="pv-back" @click="goBack">
          <UiIcon class="pv-back-arrow" name="arrow-left" :size="16" />
          <span class="pv-back-label">{{ backLabel }}</span>
          <kbd class="pv-kbd">Esc</kbd>
        </button>
        <div class="pv-chrome-spacer"></div>
        <div
          class="pv-style"
          role="radiogroup"
          :aria-label="t('personModal.profileStyle')"
          :style="{ '--n': PROFILE_STYLE_META.length, '--at': styleIndex }"
        >
          <i class="pv-style-thumb" aria-hidden="true"></i>
          <button
            v-for="s in PROFILE_STYLE_META"
            :key="s.id"
            type="button"
            class="pv-style-btn"
            :class="{ 'pv-style-on': store.profileStyle === s.id }"
            role="radio"
            :aria-checked="store.profileStyle === s.id"
            :title="s.title"
            @click="store.setProfileStyle(s.id)"
          >
            <UiIcon class="pv-style-glyph" :name="s.icon" :size="16" />
            <span class="pv-style-label">{{ s.label }}</span>
          </button>
        </div>
        <button
          v-if="!store.readOnly"
          type="button"
          class="pv-act"
          :title="t('personModal.editNoun', { noun: nounLabel(store.noun).toLowerCase() })"
          @click="store.openForm(person)"
        >
          <UiIcon name="pencil" :size="16" />
          <span class="pv-act-label">{{ t('personModal.edit') }}</span>
        </button>
        <button
          v-if="!store.readOnly"
          type="button"
          class="pv-act pv-act-danger"
          :title="t('personModal.deleteNoun', { noun: nounLabel(store.noun).toLowerCase() })"
          @click="handleDelete"
        >
          <UiIcon name="trash-2" :size="16" />
          <span class="pv-act-label">{{ t('dialog.delete') }}</span>
        </button>
        <button
          type="button"
          class="pv-x"
          :title="t('personModal.closeProfile')"
          :aria-label="t('personModal.closeProfile')"
          @click="store.closeModal()"
        >
          <UiIcon name="x" :size="18" />
        </button>
      </header>

      <MediaDropVeil :active="mediaDrop.active.value" :name="person.name" />

      <!-- ── Lightbox ── -->
      <Transition name="pv-lb">
        <div
          v-if="lightbox !== null && images[lightbox]"
          ref="lightboxEl"
          class="pv-lightbox"
          :class="{ 'pv-lb-ink': isScroll || store.isInk }"
          role="dialog"
          aria-modal="true"
          :aria-label="t('a11y.profile.photoViewer')"
          @click.self="lightbox = null"
        >
          <button
            v-if="images.length > 1"
            type="button"
            class="pv-lb-nav pv-lb-prev"
            :title="t('personModal.prevPhoto')"
            :aria-label="t('personModal.prevPhoto')"
            @click="stepLightbox(-1)"
          >
            <UiIcon name="chevron-left" :size="24" />
          </button>
          <div class="pv-lb-frame">
            <img
              :key="images[lightbox].id"
              :src="imageUrl(images[lightbox].file_path)"
              :alt="person.name"
            />
            <div class="pv-lb-caption">
              {{ person.name }}
              <span v-if="images[lightbox].role" class="pv-lb-role">{{
                imageRoleLabel(images[lightbox].role)
              }}</span>
              <span class="pv-lb-count">{{ lightbox + 1 }} / {{ images.length }}</span>
            </div>
          </div>
          <button
            v-if="images.length > 1"
            type="button"
            class="pv-lb-nav pv-lb-next"
            :title="t('personModal.nextPhoto')"
            :aria-label="t('personModal.nextPhoto')"
            @click="stepLightbox(1)"
          >
            <UiIcon name="chevron-right" :size="24" />
          </button>
          <button
            type="button"
            class="pv-lb-x"
            :title="t('personForm.close')"
            :aria-label="t('personForm.close')"
            @click="lightbox = null"
          >
            <UiIcon name="x" :size="18" />
          </button>
        </div>
      </Transition>
    </div>
  </Transition>
</template>

<script setup>
import { ref, reactive, computed, watch, nextTick, onMounted, onUnmounted } from 'vue'
import { useModalA11y } from '../lib/a11y'
import { useMainStore } from '../store/index.js'
import { api } from '../api'
import { derivedSiblings, egoDistances } from './graph/graphInsights.js'
import { ageOf } from './people/peopleLayout.js'
import { confirmDialog } from '../lib/dialogs.js'
import { undoToast } from '../lib/undoToast.js'
import { translate as tr, useI18n } from '../i18n'
import {
  defaultNameLabel,
  fieldLabel,
  genderLabel,
  nounLabel,
  optionLabel,
  relRoleLabel,
  relTypeLabel
} from '../lib/dataLabels'
import KinshipSection from './kinship/KinshipSection.vue'
import ProfileAnomalies from './anomalies/ProfileAnomalies.vue'
import MediaSection from './media/MediaSection.vue'
import MediaDropVeil from './media/MediaDropVeil.vue'
import { useMediaDrop } from './media/mediaActions'
import ProfileAge from './physicalAge/ProfileAge.vue'
import CitationChips from './sources/CitationChips.vue'
import CiteControl from './sources/CiteControl.vue'
import ProfileSources from './sources/ProfileSources.vue'
import { usePersonCitations } from './sources/usePersonCitations.js'
import { isUncertain } from '../../../shared/sources'
import { eventsOf, eventKind, erasLivedThrough } from '../../../shared/chronicle'
import KinLangPicker from './kinship/KinLangPicker.vue'
import ProfileScroll from './profile/ProfileScroll.vue'
import ProfileLore from './lore/ProfileLore.vue'
import { useProfileLore } from './lore/useLore.js'
import { loreToPlain } from '../../../shared/lore'
import { fmtDate, dateOrd, initialsOf } from './profile/profileFormat'
import { INK, inkBlotMaskUrl } from '../lib/inkArt'
import UiIcon from './ui/UiIcon.js'
import SmartTagMark from './smartTags/SmartTagMark.vue'
import ProfileTimeframes from './timeframes/ProfileTimeframes.vue'
import { useAsOf } from './timeframes/useAsOf'
import { displayValue as asOfDisplay } from './timeframes/historyFormat'

// The full-canvas person profile: takes over the whole workspace like a view
// of its own (Esc / ← steps back through visited people, then closes back to
// whatever view was open). Everything animated runs on transform/opacity so
// the page stays smooth; the graph underneath idles at 0% CPU meanwhile.

const store = useMainStore()
const { t } = useI18n()

const person = computed(() => store.selectedPerson)

// ── Sources & confidence (components/sources/) ──────────────────────────────
const cites = usePersonCitations(computed(() => person.value?.id || null))
const footnotes = cites.footnotes
const citeProps = (row) => ({ ids: row?.source_ids || [], confidence: row?.confidence ?? null })
const valueCite = (fieldId) => citeProps(cites.valueRow(fieldId))
const valueCiteCtl = (fieldId) => {
  const row = cites.valueRow(fieldId)
  return { sourceIds: row?.source_ids || [], confidence: row?.confidence ?? null }
}
const slotCite = (slot) => {
  const def = store.fieldDefs.find((d) => d.slot === slot)
  return citeProps(def ? cites.valueRow(def.id) : null)
}
const bondCite = (relId) => citeProps(cites.bondRow(relId))
const bondUnsure = (relId) => isUncertain(cites.bondRow(relId)?.confidence)
const images = ref([])
const lightbox = ref(null)
const overlayEl = ref(null)
const lightboxEl = ref(null)
// The lightbox is a true modal over the profile; Esc is handled by this
// component's window listener, so no onClose. (The profile page itself is not
// trapped: the app's top bar stays reachable beside it.)
useModalA11y(lightboxEl)

// Focus moves into the profile when it opens and comes back when it closes;
// travelling to another person parks focus on the new name so it is announced.
let profileOpener = null
watch(
  () => !!(store.modalOpen && person.value),
  async (isOpen) => {
    if (isOpen) {
      profileOpener = document.activeElement instanceof HTMLElement ? document.activeElement : null
      await nextTick()
      overlayEl.value?.querySelector('.pv-back')?.focus()
    } else {
      const back = profileOpener
      profileOpener = null
      if (back && back.isConnected) back.focus()
    }
  },
  { flush: 'post' }
)
watch(
  () => person.value?.id,
  async (id, prev) => {
    if (!id || !prev || !store.modalOpen) return
    await nextTick()
    overlayEl.value?.querySelector('.pv-name')?.focus({ preventScroll: true })
  },
  { flush: 'post' }
)

const reduceMotion =
  typeof window !== 'undefined' &&
  window.matchMedia &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches

// ── Presentation style ──────────────────────────────────────────────────────
// Both styles render the same state below; only the template differs.
// label/title are getters so the switch re-translates on a language change.
const profileStyle = (id, icon) => ({
  id,
  icon,
  get label() {
    return t(`personModal.styles.${id}`)
  },
  get title() {
    return t(`personModal.styleTitles.${id}`)
  }
})
const PROFILE_STYLE_META = [
  profileStyle('cinematic', 'clapperboard'),
  profileStyle('scroll', 'scroll')
]
const isScroll = computed(() => store.profileStyle === 'scroll')
const styleIndex = computed(() =>
  Math.max(
    0,
    PROFILE_STYLE_META.findIndex((s) => s.id === store.profileStyle)
  )
)

// ── Helpers ─────────────────────────────────────────────────────────────────
function imageUrl(filePath) {
  return api.getImageUrl(filePath) || ''
}

/** A photo's named slot ('portrait' / 'fullbody' / 'background') as display text. */
function imageRoleLabel(role) {
  return ['portrait', 'fullbody', 'background'].includes(role)
    ? t(`personForm.imageSlots.${role}`)
    : role
}

function hexMix(a, b, k) {
  const pa = parseInt(a.slice(1), 16)
  const pb = parseInt(b.slice(1), 16)
  const ch = (sh) => Math.round(((pa >> sh) & 255) + (((pb >> sh) & 255) - ((pa >> sh) & 255)) * k)
  return `rgb(${ch(16)}, ${ch(8)}, ${ch(0)})`
}

// ── Identity ────────────────────────────────────────────────────────────────
const refYear = computed(() => store.currentDate?.year ?? new Date().getFullYear())
const deceased = computed(() => person.value?.death?.year != null)
// (in the display calendar's years when the project counts time its own way)
const age = computed(() =>
  person.value ? store.displayAge(ageOf(person.value, refYear.value)) : null
)
// Spaces become NBSP so the per-letter inline-block spans keep word gaps.
const nameChars = computed(() =>
  (person.value?.name || t('personForm.unnamed')).split('').map((ch) => (ch === ' ' ? ' ' : ch))
)
const genderIcon = computed(() =>
  person.value?.gender === 'male'
    ? 'mars'
    : person.value?.gender === 'female'
      ? 'venus'
      : 'non-binary'
)

// The profile's signature color: the same male↔female gradient position the
// graph uses for node tinting, falling back to the unknown color.
const personAccent = computed(() => {
  const g = store.graphSettings
  const gt = person.value?.gender_t
  if (gt == null) return g.unknownColor || '#5c6bc0'
  return hexMix(g.maleColor || '#3a7bd5', g.femaleColor || '#c95fa0', gt)
})
// In the ink theme the signature colour is ground into ink — a tinted wash,
// never a neon. The blot is the mask the page dissolves through on a swap.
const accentVars = computed(() => ({
  '--pa': store.isInk
    ? `color-mix(in srgb, ${personAccent.value} 52%, ${INK.ink2})`
    : personAccent.value,
  '--pv-blot': `url(${inkBlotMaskUrl()})`
}))

const personTags = computed(() => (person.value ? store.tagsOf.get(person.value.id) || [] : []))

// ── Portrait & gallery ──────────────────────────────────────────────────────
const portraitIndex = computed(() => {
  if (!images.value.length) return -1
  const byRole = images.value.findIndex((i) => i.role === 'portrait')
  if (byRole !== -1) return byRole
  const primary = images.value.findIndex((i) => i.is_primary)
  return primary !== -1 ? primary : 0
})
const portraitPath = computed(
  () => images.value[portraitIndex.value]?.file_path || person.value?.primary_image || null
)
const portraitUrl = computed(() => (portraitPath.value ? imageUrl(portraitPath.value) : ''))

let imagesToken = 0
watch(
  () => (store.modalOpen ? person.value?.id : null),
  async (pid) => {
    lightbox.value = null
    if (!pid) return
    images.value = []
    const mine = ++imagesToken
    const res = await api.invoke('images:getByPerson', { personId: pid })
    if (mine !== imagesToken) return
    images.value = res.success ? res.data : []
  },
  { immediate: true }
)

function stepLightbox(dir) {
  if (lightbox.value === null || !images.value.length) return
  lightbox.value = (lightbox.value + dir + images.value.length) % images.value.length
}

// ── Relationship chips (roles, colors, bands) ───────────────────────────────
const personById = computed(() => new Map(store.persons.map((p) => [p.id, p])))

const relationshipChips = computed(() => {
  const p = person.value
  if (!p) return []
  const pid = p.id
  const g = store.graphSettings
  const chips = []

  const legacyColor = {
    parent_child: g.parentChildColor,
    spouse: g.spouseColor,
    adopted: g.adoptedColor
  }

  store.relationships.forEach((r) => {
    if (r.person_a_id !== pid && r.person_b_id !== pid) return
    const otherId = r.person_a_id === pid ? r.person_b_id : r.person_a_id
    const other = personById.value.get(otherId)
    if (!other) return

    const def = store.relTypeByKey.get(r.type)
    let role = ''
    const kin = (key) => t(`personModal.kin.${key}`)
    if (r.type === 'spouse') {
      role =
        other.gender === 'male'
          ? kin('husband')
          : other.gender === 'female'
            ? kin('wife')
            : kin('spouse')
    } else if (r.type === 'parent_child') {
      role =
        r.person_a_id === pid
          ? other.gender === 'male'
            ? kin('son')
            : other.gender === 'female'
              ? kin('daughter')
              : kin('child')
          : other.gender === 'male'
            ? kin('father')
            : other.gender === 'female'
              ? kin('mother')
              : kin('parent')
    } else if (r.type === 'adopted') {
      role = r.person_a_id === pid ? kin('adoptedChild') : kin('adoptiveParent')
    } else if (def?.directed) {
      role = relRoleLabel(def, r.person_a_id === pid ? 'b' : 'a') || relTypeLabel(def)
    } else {
      role = r.label || relTypeLabel(def) || r.type
    }

    // Which side of the family sketch this tie sits on (scroll profile).
    const sym =
      def?.symmetryRole ||
      { parent_child: 'vertical', adopted: 'vertical', spouse: 'horizontal' }[r.type] ||
      'none'
    const side =
      sym === 'vertical'
        ? r.person_a_id === pid
          ? 'child'
          : 'parent'
        : sym === 'horizontal'
          ? 'spouse'
          : r.type === 'sibling'
            ? 'sibling'
            : null

    chips.push({
      id: r.id,
      otherId,
      side,
      name: other.name || t('personForm.unnamed'),
      img: other.primary_image || null,
      role,
      icon: def?.glyph || '',
      band: def?.band || 'custom',
      color: def?.color || legacyColor[r.type] || personAccent.value,
      formed: r.formed,
      ended: !!r.ended?.year,
      endedYear: r.ended?.year ?? null,
      isParentOfOther:
        r.type !== 'spouse' && def?.symmetryRole === 'vertical' && r.person_a_id === pid,
      type: r.type
    })
  })

  // Derived siblings (shared vertical-edge parents), unless an explicit row
  // to the same person already says so.
  const explicit = new Set(chips.map((c) => c.otherId + '~' + c.role))
  const sibDef = store.relTypeByKey.get('sibling')
  const sibs = derivedSiblings(
    store.relationships,
    store.relTypeRoles.size ? (ty) => store.relTypeRoles.get(ty) || 'none' : undefined
  )
  for (const otherId of sibs.get(pid) || []) {
    const other = personById.value.get(otherId)
    if (!other) continue
    const role = t(
      `personModal.kin.${other.gender === 'male' ? 'brother' : other.gender === 'female' ? 'sister' : 'sibling'}`
    )
    if (explicit.has(otherId + '~' + role)) continue
    chips.push({
      id: 'sib:' + otherId,
      otherId,
      side: 'sibling',
      name: other.name || t('personForm.unnamed'),
      img: other.primary_image || null,
      role,
      icon: sibDef?.glyph || '',
      band: 'family',
      color: sibDef?.color || personAccent.value,
      formed: null,
      ended: false,
      endedYear: null,
      type: 'sibling'
    })
  }

  return chips
})

const bondGroups = computed(() => {
  const order = ['family', 'social', 'power', 'custom']
  const byBand = new Map()
  for (const c of relationshipChips.value) {
    const key = order.includes(c.band) ? c.band : 'custom'
    if (!byBand.has(key)) byBand.set(key, [])
    byBand.get(key).push(c)
  }
  return order
    .filter((k) => byBand.has(k))
    .map((k) => ({ key: k, label: t(`personModal.bands.${k}`), chips: byBand.get(k) }))
})

// ── Constellation rings ─────────────────────────────────────────────────────
const RING1_CAP = 12
const RING2_CAP = 16

const ring1 = computed(() => {
  const seen = new Map()
  for (const c of relationshipChips.value) {
    const cur = seen.get(c.otherId)
    if (cur) {
      if (!cur.roles.includes(c.role)) cur.roles += ' · ' + c.role
      cur.ended = cur.ended && c.ended
    } else {
      seen.set(c.otherId, {
        otherId: c.otherId,
        name: c.name,
        img: c.img,
        roles: c.role,
        ended: c.ended
      })
    }
  }
  return [...seen.values()].slice(0, RING1_CAP)
})

const egoMap = computed(() =>
  person.value ? egoDistances(person.value.id, store.relationships, 2) : new Map()
)
const circleCount = computed(() => Math.max(0, egoMap.value.size - 1))

const ring2 = computed(() => {
  const out = []
  for (const [id, d] of egoMap.value) {
    if (d !== 2) continue
    const p = personById.value.get(id)
    if (!p) continue
    out.push({ otherId: id, name: p.name || t('personForm.unnamed'), img: p.primary_image || null })
    if (out.length >= RING2_CAP) break
  }
  return out
})

function satStyle(i, n, radius, offsetDeg = 0) {
  const angle = (360 / n) * i - 90 + offsetDeg
  return {
    transform: `rotate(${angle}deg) translate(${radius}px) rotate(${-angle}deg)`,
    '--i': i
  }
}

// ── Traits ──────────────────────────────────────────────────────────────────
// Trait timeframes: a system trait with a history (occupation, location)
// reads as of the Time slider's year in the fact chips.
const asOf = useAsOf()
function asOfText(sys, fallback) {
  const def = store.fieldDefs.find((d) => d.sys === sys)
  if (!person.value || !asOf.isAsOf(def)) return fallback
  return asOfDisplay(def, asOf.valueOf(person.value.id, def))
}
const traitRows = computed(() => {
  const p = person.value
  if (!p) return []
  const vals = store.fieldValuesOf.get(p.id)
  if (!vals) return []
  const rows = []
  for (const def of store.fieldDefs) {
    if (['name', 'birth', 'death', 'gender'].includes(def.slot)) continue
    // The identity column already owns these (Story section, fact chips).
    if (['bio', 'occupation', 'location'].includes(def.sys)) continue
    // traits with a history: ProfileTimeframes shows them (the scroll style
    // lists them here, as of the scrubbed year)
    if (def.has_timeframe && store.profileStyle !== 'scroll') continue
    const row = vals.get(def.id)
    const v = def.has_timeframe ? asOf.valueOf(p.id, def) : row?.value
    if (!row || v == null || v === '') continue
    const item = { id: def.id, label: fieldLabel(def), icon: def.icon, kind: 'text', text: '' }
    switch (def.type) {
      case 'slider': {
        const cfg = def.config || {}
        const min = cfg.min ?? 0
        const max = cfg.max ?? 100
        const num = Number(v)
        if (!Number.isFinite(num)) continue
        item.kind = 'slider'
        item.pct = Math.max(0, Math.min(100, ((num - min) / (max - min || 1)) * 100))
        item.left = cfg.leftLabel || ''
        item.right = cfg.rightLabel || ''
        break
      }
      case 'select': {
        const opt = (def.config?.options || []).find((o) => o.id === v)
        item.kind = 'select'
        item.text = opt ? optionLabel(opt) : String(v)
        item.color = opt?.color || ''
        break
      }
      case 'boolean':
        item.kind = 'bool'
        item.bool = !!v
        break
      case 'number':
        item.text = `${v}${def.unit ? ' ' + def.unit : ''}`
        break
      case 'number_range':
        item.text =
          v && typeof v === 'object'
            ? `${v.a ?? '?'} – ${v.b ?? '?'}${def.unit ? ' ' + def.unit : ''}`
            : String(v)
        break
      case 'date':
        item.text = fmtDate(v)
        break
      case 'date_range':
        item.text = `${fmtDate(v?.from) || '?'} – ${fmtDate(v?.to) || '?'}`
        break
      case 'markdown':
        // Lore pages read in the Lore section; the scroll profile gets plain text.
        item.kind = 'para'
        item.lore = true
        item.text = loreToPlain(v)
        break
      default:
        item.kind = def.config?.multiline ? 'para' : 'text'
        item.text = String(v)
    }
    if (item.kind !== 'slider' && item.kind !== 'bool' && !item.text) continue
    rows.push(item)
  }
  return rows
})
// The cinematic page shows lore in its own section, not as a trait card.
const plainTraitRows = computed(() => traitRows.value.filter((r) => !r.lore))
const lore = reactive(useProfileLore(() => person.value?.id))
// A Bio switched to a lore page is read there, not in the Story section.
const bioIsLore = computed(() =>
  store.fieldDefs.some((d) => d.sys === 'bio' && d.type === 'markdown')
)

// ── Chronicle (life events) ─────────────────────────────────────────────────
const lifeEvents = computed(() => {
  const p = person.value
  if (!p) return []
  const evs = []
  const push = (dv, ev) => {
    const ord = dateOrd(dv)
    if (ord == null) return
    evs.push({ ord, when: fmtDate(dv), ...ev })
  }

  push(p.birth, {
    title: t('personModal.ev.born'),
    sub: p.location || '',
    kind: 'birth',
    icon: 'sun'
  })

  for (const c of relationshipChips.value) {
    if (c.type === 'spouse') {
      push(c.formed, {
        title: t('personModal.ev.married', { name: c.name }),
        sub: '',
        kind: 'union',
        icon: c.icon,
        personId: c.otherId
      })
    } else if (c.isParentOfOther) {
      // Children arrive on their own birth dates — the richest chronicle rows.
      const child = personById.value.get(c.otherId)
      push(child?.birth, {
        title: t('personModal.ev.childBorn', { name: c.name }),
        sub: c.role,
        kind: 'child',
        icon: 'baby',
        personId: c.otherId
      })
    } else {
      push(c.formed, {
        title: t('personModal.ev.bond', { role: c.role, name: c.name }),
        sub: '',
        kind: 'bond',
        icon: c.icon,
        personId: c.otherId
      })
    }
    if (c.ended && c.endedYear) {
      push(
        { year: c.endedYear, month: null, day: null, precision: 'year' },
        {
          title: t('personModal.ev.bondEnded', { role: c.role, name: c.name }),
          sub: '',
          kind: 'ended',
          icon: 'unlink',
          personId: c.otherId
        }
      )
    }
  }

  // Story events they took part in (the chronicle) …
  for (const ev of eventsOf(store.events, p.id)) {
    const k = eventKind(ev.kind)
    const others = ev.person_ids
      .filter((id) => id !== p.id)
      .map((id) => personById.value.get(id)?.name?.split(' ')[0])
      .filter(Boolean)
    push(ev.date, {
      title: defaultNameLabel(ev.title),
      sub: [
        ev.place,
        others.length
          ? t('personModal.ev.with', {
              names:
                others.slice(0, 3).join(t('personModal.listSep')) + (others.length > 3 ? '…' : '')
            })
          : ''
      ]
        .filter(Boolean)
        .join(' · '),
      kind: 'story',
      icon: ev.icon || k.icon,
      color: ev.color || k.color,
      eventId: ev.id
    })
  }
  // … and the eras that dawned during their life.
  const born = dateOrd(p.birth)
  const until = dateOrd(p.death) ?? refYear.value
  for (const e of store.eras) {
    const a = dateOrd(e.start)
    if (a == null || born == null || a <= born || a > until) continue
    const at = ageOf(p, Math.floor(a))
    push(e.start, {
      title: t('personModal.ev.eraBegins', { name: defaultNameLabel(e.name) }),
      sub: at != null ? t('personModal.ev.aged', { n: at }) : '',
      kind: 'era',
      icon: e.icon || 'diamond',
      color: e.color,
      eraId: e.id
    })
  }

  if (deceased.value) {
    const at = ageOf(p, p.death.year)
    push(p.death, {
      title: t('personModal.ev.died'),
      sub: at != null ? t('personModal.ev.atAge', { n: at }) : '',
      kind: 'death',
      icon: 'moon'
    })
  }

  evs.sort((a, b) => a.ord - b.ord)
  return evs.slice(0, 40)
})

// Eras their life touched (birth → death, or → the present while alive).
const livedEras = computed(() => {
  const p = person.value
  if (!p) return []
  return erasLivedThrough(store.eras, p.birth, p.death, refYear.value)
})

function onChronicleClick(ev) {
  if (ev.eventId) store.openEventEditor({ id: ev.eventId })
  else if (ev.eraId) store.openEraEditor({ id: ev.eraId })
  else if (ev.personId) navigateTo(ev.personId)
}
function addStoryEvent() {
  if (person.value) store.openEventEditor({ person_ids: [person.value.id] })
}

const isBlank = computed(
  () =>
    !person.value?.bio &&
    !traitRows.value.length &&
    !relationshipChips.value.length &&
    !images.value.length &&
    !lifeEvents.value.length
)

// ── Animated stat counters ──────────────────────────────────────────────────
const statsShown = reactive({ bonds: 0, circle: 0, traits: 0, photos: 0 })
const statTargets = computed(() => ({
  bonds: relationshipChips.value.length,
  circle: circleCount.value,
  traits: traitRows.value.length,
  photos: images.value.length
}))
let statRaf = 0
watch(
  [statTargets, () => store.modalOpen],
  ([to, open]) => {
    cancelAnimationFrame(statRaf)
    if (!open) return
    if (reduceMotion) {
      Object.assign(statsShown, to)
      return
    }
    const from = { ...statsShown }
    const t0 = performance.now()
    const D = 750
    const step = (now) => {
      const k = Math.min(1, (now - t0) / D)
      const e = 1 - Math.pow(1 - k, 3)
      for (const key of Object.keys(to)) {
        statsShown[key] = Math.round(from[key] + (to[key] - from[key]) * e)
      }
      if (k < 1) statRaf = requestAnimationFrame(step)
    }
    statRaf = requestAnimationFrame(step)
  },
  { immediate: true }
)

// ── 3D tilt card ────────────────────────────────────────────────────────────
const cardEl = ref(null)
const tilt = reactive({ rx: 0, ry: 0, mx: 50, my: 40, on: false })
let tiltRaf = 0
function onCardMove(e) {
  if (reduceMotion) return
  const el = cardEl.value
  if (!el || tiltRaf) return
  const x = e.clientX
  const y = e.clientY
  tiltRaf = requestAnimationFrame(() => {
    tiltRaf = 0
    const el2 = cardEl.value
    if (!el2) return
    const r = el2.getBoundingClientRect()
    if (!r.width || !r.height) return
    const px = (x - r.left) / r.width
    const py = (y - r.top) / r.height
    tilt.rx = (0.5 - py) * 13
    tilt.ry = (px - 0.5) * 13
    tilt.mx = px * 100
    tilt.my = py * 100
    tilt.on = true
  })
}
function onCardLeave() {
  tilt.rx = 0
  tilt.ry = 0
  tilt.on = false
}
const cardStyle = computed(() => ({
  '--rx': tilt.rx.toFixed(2) + 'deg',
  '--ry': tilt.ry.toFixed(2) + 'deg',
  '--mx': tilt.mx.toFixed(1) + '%',
  '--my': tilt.my.toFixed(1) + '%'
}))

// ── Cursor spotlight ────────────────────────────────────────────────────────
const spotEl = ref(null)
let spotRaf = 0
let spotX = 0
let spotY = 0
function onOverlayMove(e) {
  spotX = e.clientX
  spotY = e.clientY
  if (spotRaf) return
  spotRaf = requestAnimationFrame(() => {
    spotRaf = 0
    const el = spotEl.value
    // The overlay sits below the 48px topbar, so shift into overlay space.
    if (el) el.style.transform = `translate(${spotX}px, ${spotY - 48}px)`
  })
}

// ── Navigation: travel between people, step back, close ────────────────────
const navStack = ref([])
const navDir = ref(0)
let popping = false

function navigateTo(id) {
  if (!id || id === person.value?.id) return
  store.selectPerson(id)
}

function goBack() {
  while (navStack.value.length) {
    const prev = navStack.value.pop()
    if (store.persons.some((p) => p.id === prev)) {
      popping = true
      store.selectPerson(prev)
      return
    }
  }
  store.closeModal()
}

watch(
  () => store.selectedPersonId,
  (nid, oid) => {
    if (!store.modalOpen || !nid || nid === oid) return
    if (popping) {
      popping = false
      navDir.value = -1
    } else {
      if (oid) navStack.value.push(oid)
      navDir.value = 1
    }
  }
)

watch(
  () => store.modalOpen,
  (open) => {
    if (open) {
      navStack.value = []
      navDir.value = 0
      popping = false
    } else {
      lightbox.value = null
    }
  }
)

const VIEW_KEYS = ['graph', 'directory', 'relationships', 'timeline', 'groups', 'character', 'map']
const backLabel = computed(() => {
  const prevId = navStack.value[navStack.value.length - 1]
  const prev = prevId ? personById.value.get(prevId) : null
  if (prev) return prev.name || t('personModal.back')
  const view = VIEW_KEYS.includes(store.activeView)
    ? t(`rail.${store.activeView}`)
    : t('personModal.view')
  return t('personModal.backTo', { view })
})

// ── Media attachments: drop files onto the profile (components/media/) ─────
const mediaDrop = useMediaDrop(() => person.value?.id)
const mediaCount = computed(() =>
  person.value ? store.mediaOf.get(person.value.id)?.length || 0 : 0
)

// ── Keyboard ────────────────────────────────────────────────────────────────
function onKeydown(e) {
  if (!store.modalOpen || !person.value) return
  // Yield to overlays stacked above the profile.
  if (store.formOpen || store.curtain.active || store.appSettingsOpen || store.fullPageOpen) return
  if (store.mediaViewer) return // the media viewer handles its own keys
  if (e.key === 'Escape') {
    e.preventDefault()
    if (lightbox.value !== null) lightbox.value = null
    else goBack()
  } else if (lightbox.value !== null && e.key === 'ArrowRight') {
    e.preventDefault()
    stepLightbox(1)
  } else if (lightbox.value !== null && e.key === 'ArrowLeft') {
    e.preventDefault()
    stepLightbox(-1)
  }
}

onMounted(() => window.addEventListener('keydown', onKeydown))
onUnmounted(() => {
  window.removeEventListener('keydown', onKeydown)
  cancelAnimationFrame(statRaf)
  cancelAnimationFrame(tiltRaf)
  cancelAnimationFrame(spotRaf)
})

// ── Delete ──────────────────────────────────────────────────────────────────
async function handleDelete() {
  if (!person.value) return
  const id = person.value.id
  const name = person.value.name || tr('dialog.areYouSure')
  const ok = await confirmDialog({
    title: tr('confirm.deletePerson', { name }),
    message: tr('confirm.deletePersonBody') + ' ' + tr('dialog.undoHint'),
    tone: 'danger'
  })
  if (!ok) return
  const res = await store.deletePerson(id)
  store.closeModal()
  if (res?.success) undoToast(tr('toasts.deletedPerson', { name }), 'persons:delete')
}

function openLightbox(i) {
  if (i >= 0 && images.value[i]) lightbox.value = i
}

// Everything an alternative presentation (ProfileScroll) needs, as one
// reactive bundle — refs unwrap, so it reads like plain props.
const profile = reactive({
  person,
  images,
  portraitUrl,
  portraitIndex,
  deceased,
  age,
  personTags,
  relationshipChips,
  bondGroups,
  traitRows,
  lifeEvents,
  isBlank,
  statsShown,
  circleCount,
  navDir,
  lightboxOpen: computed(() => lightbox.value !== null)
})
</script>

<style scoped>
/* ════════════════════════════ Overlay shell ═══════════════════════════════ */
.pv-overlay {
  position: fixed;
  top: 48px; /* below the topbar — the app chrome stays reachable */
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 100;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background: var(--bg);
  isolation: isolate;
}

/* ═══════════════════════════ Ambient background ═══════════════════════════ */
.pv-bg {
  position: absolute;
  inset: 0;
  z-index: 0;
  overflow: hidden;
  pointer-events: none;
}

/* Blurred portrait wash, slowly drifting (Ken Burns) */
.pv-bg-photo {
  position: absolute;
  inset: -12%;
  background-size: cover;
  background-position: center 30%;
  filter: blur(64px) saturate(1.35);
  opacity: 0.32;
  will-change: transform;
  animation: pv-kenburns 46s ease-in-out infinite alternate;
}
[data-theme='light'] .pv-bg-photo {
  opacity: 0.2;
}
@keyframes pv-kenburns {
  from {
    transform: scale(1) translate(0, 0);
  }
  to {
    transform: scale(1.14) translate(2.5%, -3%);
  }
}

/* Aurora blobs tinted by the person accent */
.pv-aurora {
  position: absolute;
  width: 46vw;
  height: 46vw;
  border-radius: 50%;
  filter: blur(90px);
  opacity: 0.16;
  will-change: transform;
}
[data-theme='light'] .pv-aurora {
  opacity: 0.11;
}
.pv-aurora-a {
  top: -18%;
  left: -8%;
  background: radial-gradient(circle, var(--pa), transparent 65%);
  animation: pv-drift-a 34s ease-in-out infinite alternate;
}
.pv-aurora-b {
  bottom: -24%;
  right: -6%;
  background: radial-gradient(circle, var(--accent), transparent 65%);
  animation: pv-drift-b 42s ease-in-out infinite alternate;
}
.pv-aurora-c {
  top: 30%;
  left: 46%;
  width: 30vw;
  height: 30vw;
  background: radial-gradient(circle, var(--pa), transparent 62%);
  opacity: 0.1;
  animation: pv-drift-c 52s ease-in-out infinite alternate;
}
@keyframes pv-drift-a {
  to {
    transform: translate(9vw, 7vh) scale(1.18);
  }
}
@keyframes pv-drift-b {
  to {
    transform: translate(-8vw, -6vh) scale(1.12);
  }
}
@keyframes pv-drift-c {
  to {
    transform: translate(-6vw, 8vh) scale(0.9);
  }
}

/* Giant editorial monogram behind everything */
.pv-bg-word {
  position: absolute;
  right: -2vw;
  bottom: -9vw;
  font-size: 30vw;
  font-weight: 900;
  letter-spacing: -0.05em;
  line-height: 1;
  color: transparent;
  -webkit-text-stroke: 1.5px color-mix(in srgb, var(--pa) 26%, transparent);
  opacity: 0.5;
  user-select: none;
  animation: pv-word-drift 60s ease-in-out infinite alternate;
}
@keyframes pv-word-drift {
  to {
    transform: translateX(-3vw);
  }
}

.pv-vignette {
  position: absolute;
  inset: 0;
  background: radial-gradient(120% 90% at 50% 30%, transparent 55%, rgba(0, 0, 0, 0.28));
}
[data-theme='light'] .pv-vignette {
  background: radial-gradient(120% 90% at 50% 30%, transparent 60%, rgba(30, 40, 80, 0.1));
}

/* Cursor-following light */
.pv-spotlight {
  position: absolute;
  top: 0;
  left: 0;
  z-index: 1;
  width: 760px;
  height: 760px;
  margin: -380px 0 0 -380px;
  border-radius: 50%;
  pointer-events: none;
  background: radial-gradient(
    closest-side,
    color-mix(in srgb, var(--pa) 9%, transparent),
    transparent 70%
  );
  will-change: transform;
}

/* ═══════════════════════════════ Chrome ═══════════════════════════════════ */
.pv-chrome {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  z-index: 6;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 14px 20px 6px;
  pointer-events: none;
  animation: pv-chrome-in 0.5s cubic-bezier(0.22, 1, 0.36, 1) 0.08s backwards;
}
.pv-chrome > * {
  pointer-events: auto;
}
.pv-chrome > .pv-chrome-spacer {
  pointer-events: none;
}

/* The cinematic presentation fills the overlay; the chrome floats above it. */
.pv-cine {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  padding-top: 56px;
  isolation: isolate;
}

/* ── Style switcher: a segmented control with a sliding thumb ── */
.pv-style {
  position: relative;
  display: grid;
  grid-template-columns: repeat(var(--n), 1fr);
  padding: 3px;
  margin-right: 6px;
  border: 1px solid var(--border);
  border-radius: 12px;
  background: var(--glass-strong);
  backdrop-filter: blur(12px);
}
.pv-style-thumb {
  position: absolute;
  top: 3px;
  bottom: 3px;
  left: 3px;
  width: calc((100% - 6px) / var(--n));
  border-radius: 9px;
  background: color-mix(in srgb, var(--pa) 20%, var(--elevated));
  box-shadow:
    inset 0 0 0 1px color-mix(in srgb, var(--pa) 40%, transparent),
    0 2px 8px -2px color-mix(in srgb, var(--pa) 40%, transparent);
  transform: translateX(calc(var(--at) * 100%));
  transition: transform 0.45s cubic-bezier(0.3, 1.3, 0.5, 1);
}
.pv-style-btn {
  position: relative;
  z-index: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 28px;
  padding: 0 12px;
  border: none;
  border-radius: 9px;
  background: none;
  color: var(--t2);
  font-family: var(--font);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  transition: color 0.25s;
}
.pv-style-btn:hover {
  color: var(--t1);
}
.pv-style-on {
  color: var(--t1);
}
.pv-style-glyph {
  flex-shrink: 0;
  transition: transform 0.4s cubic-bezier(0.3, 1.5, 0.5, 1);
}
.pv-style-on .pv-style-glyph {
  transform: scale(1.18) rotate(-6deg);
}
/* the scroll style's thumb is a cinnabar seal */
.pv-is-scroll .pv-style-thumb {
  background: color-mix(in srgb, var(--ink-cinnabar) 88%, var(--ink-black));
  box-shadow:
    inset 0 0 0 1px rgba(60, 10, 5, 0.3),
    0 2px 8px -2px rgba(var(--ink-cinnabar-rgb), 0.5);
  border-radius: 4px 7px 5px 8px / 7px 4px 8px 5px;
}
.pv-is-scroll .pv-style-on {
  color: #fbf4e6;
}

/* ── Swapping styles ── */
.pv-swap-leave-active {
  z-index: 2;
}
/* the page dissolves into ink: a blot opens at the centre and spreads */
.pv-cine.pv-swap-leave-active {
  pointer-events: none;
  -webkit-mask-image: linear-gradient(#000, #000), var(--pv-blot);
  mask-image: linear-gradient(#000, #000), var(--pv-blot);
  -webkit-mask-repeat: no-repeat;
  mask-repeat: no-repeat;
  -webkit-mask-position: center;
  mask-position: center;
  -webkit-mask-composite: xor;
  mask-composite: exclude;
  animation: pv-dissolve 0.9s cubic-bezier(0.55, 0, 0.6, 1) forwards;
}
@keyframes pv-dissolve {
  from {
    -webkit-mask-size:
      100% 100%,
      0 0;
    mask-size:
      100% 100%,
      0 0;
    filter: none;
  }
  45% {
    filter: grayscale(1) contrast(1.1);
  }
  to {
    -webkit-mask-size:
      100% 100%,
      280vmax 280vmax;
    mask-size:
      100% 100%,
      280vmax 280vmax;
    filter: grayscale(1);
    opacity: 0.2;
  }
}
.pv-cine.pv-swap-enter-active {
  animation: pv-cine-in 0.9s ease 0.3s both;
}
@keyframes pv-cine-in {
  from {
    opacity: 0;
    filter: grayscale(1) sepia(0.3);
  }
}

/* ── Opening / closing in the scroll style: the overlay just fades; the
   scroll itself unrolls (ProfileScroll) and rolls back up on leave ── */
.pvs-enter-active {
  transition: opacity 0.35s ease;
}
.pvs-leave-active {
  transition: opacity 0.25s ease 0.65s;
}
.pvs-enter-from,
.pvs-leave-to {
  opacity: 0;
}
.pvs-leave-active .pv-chrome {
  transition: opacity 0.3s ease;
  opacity: 0;
}
@keyframes pv-chrome-in {
  from {
    opacity: 0;
    transform: translateY(-10px);
  }
}

.pv-back {
  display: inline-flex;
  align-items: center;
  gap: 9px;
  max-width: 340px;
  height: 36px;
  padding: 0 14px 0 11px;
  border: 1px solid var(--border);
  border-radius: 12px;
  background: var(--glass-strong);
  backdrop-filter: blur(12px);
  color: var(--t1);
  font-family: var(--font);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  transition:
    border-color 0.2s,
    box-shadow 0.25s,
    transform 0.2s;
}
.pv-back:hover {
  border-color: color-mix(in srgb, var(--pa) 45%, transparent);
  box-shadow: 0 0 16px color-mix(in srgb, var(--pa) 22%, transparent);
  transform: translateX(-2px);
}
.pv-back-arrow {
  flex-shrink: 0;
  transition: transform 0.2s;
}
.pv-back:hover .pv-back-arrow {
  transform: translateX(-3px);
}
.pv-back-label {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.pv-kbd {
  padding: 1px 6px;
  border: 1px solid var(--border);
  border-radius: 5px;
  background: var(--elevated);
  color: var(--t3);
  font-size: 11px;
  font-family: var(--font);
}

.pv-chrome-spacer {
  flex: 1;
}

.pv-act {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  height: 36px;
  padding: 0 15px;
  border: 1px solid var(--border);
  border-radius: 12px;
  background: var(--glass-strong);
  backdrop-filter: blur(12px);
  color: var(--t1);
  font-family: var(--font);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  transition:
    border-color 0.2s,
    box-shadow 0.25s,
    transform 0.2s,
    color 0.2s;
}
.pv-act:hover {
  border-color: color-mix(in srgb, var(--pa) 45%, transparent);
  box-shadow: 0 0 16px color-mix(in srgb, var(--pa) 22%, transparent);
  transform: translateY(-1px);
}
.pv-act-danger:hover {
  color: var(--danger);
  border-color: rgba(var(--danger-rgb), 0.5);
  box-shadow: 0 0 16px rgba(var(--danger-rgb), 0.2);
}

.pv-x {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  width: 36px;
  height: 36px;
  padding: 0;
  border: 1px solid var(--border);
  border-radius: 12px;
  background: var(--glass-strong);
  backdrop-filter: blur(12px);
  color: var(--t2);
  cursor: pointer;
  transition:
    color 0.2s,
    border-color 0.2s,
    transform 0.25s;
}
.pv-x:hover {
  color: var(--t1);
  transform: rotate(90deg);
}

/* ═══════════════════════════════ Stage ════════════════════════════════════ */
.pv-stage {
  position: relative;
  z-index: 2;
  flex: 1 1 0;
  min-height: 0;
}

.pv-main {
  position: absolute;
  inset: 0;
  display: grid;
  grid-template-columns: minmax(320px, 400px) minmax(0, 1fr);
  gap: 40px;
  padding: 8px 44px 0;
  max-width: 1500px;
  margin: 0 auto;
  width: 100%;
}

/* Person-to-person travel */
.pv-nav-f-enter-active,
.pv-nav-b-enter-active {
  transition:
    opacity 0.42s ease,
    transform 0.5s cubic-bezier(0.22, 1, 0.36, 1),
    filter 0.42s ease;
}
.pv-nav-f-leave-active,
.pv-nav-b-leave-active {
  transition:
    opacity 0.3s ease,
    transform 0.34s ease,
    filter 0.3s ease;
}
.pv-nav-f-enter-from {
  opacity: 0;
  transform: translateX(70px) scale(0.985);
  filter: blur(8px);
}
.pv-nav-f-leave-to {
  opacity: 0;
  transform: translateX(-70px) scale(0.985);
  filter: blur(8px);
}
.pv-nav-b-enter-from {
  opacity: 0;
  transform: translateX(-70px) scale(0.985);
  filter: blur(8px);
}
.pv-nav-b-leave-to {
  opacity: 0;
  transform: translateX(70px) scale(0.985);
  filter: blur(8px);
}

/* ═══════════════════════════ Identity column ══════════════════════════════ */
.pv-identity {
  overflow-y: auto;
  scrollbar-width: none;
  padding: 10px 6px 40px;
}
.pv-identity::-webkit-scrollbar {
  display: none;
}

/* 3D tilt portrait card */
.pv-card {
  perspective: 1100px;
  cursor: pointer;
  animation: pv-card-in 0.7s cubic-bezier(0.22, 1, 0.36, 1) 0.12s backwards;
}
@keyframes pv-card-in {
  from {
    opacity: 0;
    transform: translateY(26px) scale(0.96);
    filter: blur(10px);
  }
}

.pv-card-float {
  animation: pv-levitate 7.5s ease-in-out infinite;
  transform-style: preserve-3d;
}
@keyframes pv-levitate {
  0%,
  100% {
    transform: translateY(0);
  }
  50% {
    transform: translateY(-7px);
  }
}

.pv-card-inner {
  position: relative;
  aspect-ratio: 3 / 3.9;
  border-radius: 22px;
  overflow: hidden;
  transform: rotateX(var(--rx, 0deg)) rotateY(var(--ry, 0deg));
  transition: transform 0.16s ease-out;
  background: linear-gradient(
    160deg,
    color-mix(in srgb, var(--pa) 30%, var(--elevated)),
    var(--elevated) 55%,
    color-mix(in srgb, var(--pa) 14%, var(--elevated))
  );
  box-shadow:
    0 30px 60px -18px rgba(0, 0, 0, 0.55),
    0 0 40px -14px color-mix(in srgb, var(--pa) 55%, transparent);
}
[data-theme='light'] .pv-card-inner {
  box-shadow:
    0 24px 50px -20px rgba(30, 40, 80, 0.35),
    0 0 34px -14px color-mix(in srgb, var(--pa) 45%, transparent);
}
.pv-card-tilting .pv-card-float {
  animation-play-state: paused;
}

.pv-card-img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  transform: scale(1.03) translateZ(0);
}
.pv-card-dead .pv-card-img {
  filter: grayscale(0.35) sepia(0.12);
}

/* Monogram fallback when no portrait exists */
.pv-monogram {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
}
.pv-monogram-text {
  font-size: 96px;
  font-weight: 800;
  letter-spacing: 0.02em;
  color: color-mix(in srgb, var(--pa) 80%, var(--t1));
  text-shadow: 0 0 44px color-mix(in srgb, var(--pa) 55%, transparent);
}
.pv-monogram-halo {
  position: absolute;
  width: 210px;
  height: 210px;
  border-radius: 50%;
  border: 1.5px dashed color-mix(in srgb, var(--pa) 45%, transparent);
  animation: pv-spin 26s linear infinite;
}
.pv-monogram-halo::after {
  content: '';
  position: absolute;
  inset: 22px;
  border-radius: 50%;
  border: 1px solid color-mix(in srgb, var(--pa) 28%, transparent);
}

/* Cursor-tracking specular sheen */
.pv-card-glare {
  position: absolute;
  inset: 0;
  pointer-events: none;
  background: radial-gradient(
    520px circle at var(--mx, 50%) var(--my, 40%),
    rgba(255, 255, 255, 0.16),
    transparent 46%
  );
  mix-blend-mode: overlay;
}
.pv-card-rim {
  position: absolute;
  inset: 0;
  border-radius: 22px;
  pointer-events: none;
  border: 1px solid color-mix(in srgb, var(--pa) 35%, var(--border));
  mask: linear-gradient(200deg, black, transparent 70%);
}

.pv-memoriam {
  position: absolute;
  left: 12px;
  bottom: 12px;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 11px;
  border-radius: 20px;
  background: rgba(10, 12, 20, 0.55);
  backdrop-filter: blur(6px);
  border: 1px solid rgba(255, 255, 255, 0.14);
  color: rgba(255, 255, 255, 0.92);
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.4px;
}

/* Name: letter-by-letter rise */
/* Programmatic focus target (announces the new person) — not a control. */
.pv-name:focus,
.pv-name:focus-visible {
  outline: none;
}
.pv-name {
  margin-top: 22px;
  font-size: clamp(26px, 2.6vw, 38px);
  font-weight: 800;
  letter-spacing: -0.015em;
  line-height: 1.12;
  color: var(--t1);
  text-shadow: 0 0 30px color-mix(in srgb, var(--pa) 30%, transparent);
  word-break: break-word;
}
.pv-ch {
  display: inline-block;
  animation: pv-ch-in 0.55s cubic-bezier(0.22, 1, 0.36, 1) calc(0.18s + var(--d, 0s)) backwards;
}
@keyframes pv-ch-in {
  from {
    opacity: 0;
    transform: translateY(16px) rotate(4deg);
    filter: blur(5px);
  }
}

.pv-name-rule {
  height: 3px;
  width: 88px;
  margin-top: 10px;
  border-radius: 3px;
  background: linear-gradient(90deg, var(--pa), transparent);
  transform-origin: left;
  animation: pv-rule-in 0.8s cubic-bezier(0.22, 1, 0.36, 1) 0.5s backwards;
}
@keyframes pv-rule-in {
  from {
    transform: scaleX(0);
  }
}

/* Lifespan */
.pv-lifespan {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-top: 14px;
  font-size: 14px;
  color: var(--t2);
  animation: pv-rise 0.55s cubic-bezier(0.22, 1, 0.36, 1) 0.42s backwards;
}
.pv-year {
  font-weight: 700;
  color: var(--t1);
  font-variant-numeric: tabular-nums;
}
.pv-life-line {
  position: relative;
  flex: 0 0 44px;
  height: 2px;
  border-radius: 2px;
  background: linear-gradient(
    90deg,
    transparent,
    color-mix(in srgb, var(--pa) 60%, transparent),
    transparent
  );
}
.pv-life-dot {
  position: absolute;
  top: 50%;
  left: 50%;
  width: 7px;
  height: 7px;
  margin: -3.5px 0 0 -3.5px;
  border-radius: 50%;
  background: var(--pa);
}
.pv-life-dot.pv-alive {
  animation: pv-pulse 2.2s ease-in-out infinite;
}
@keyframes pv-pulse {
  0%,
  100% {
    box-shadow: 0 0 0 0 color-mix(in srgb, var(--pa) 55%, transparent);
  }
  55% {
    box-shadow: 0 0 0 9px transparent;
  }
}
.pv-age {
  padding: 2px 9px;
  border-radius: 12px;
  background: color-mix(in srgb, var(--pa) 16%, transparent);
  color: color-mix(in srgb, var(--pa) 75%, var(--t1));
  font-size: 12px;
  font-weight: 700;
}
.pv-dim {
  color: var(--t3);
}

/* Fact chips + tags */
.pv-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
  margin-top: 16px;
  animation: pv-rise 0.55s cubic-bezier(0.22, 1, 0.36, 1) 0.5s backwards;
}
.pv-chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 12px;
  border-radius: 20px;
  border: 1px solid var(--border);
  background: var(--glass-soft);
  color: var(--t2);
  font-size: 12.5px;
  font-weight: 500;
  text-transform: capitalize;
}

.pv-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 7px;
  margin-top: 12px;
  animation: pv-rise 0.55s cubic-bezier(0.22, 1, 0.36, 1) 0.58s backwards;
}
.pv-tag {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 12px;
  border-radius: 20px;
  border: 1px solid color-mix(in srgb, var(--tc) 40%, transparent);
  background: color-mix(in srgb, var(--tc) 12%, transparent);
  color: var(--t1);
  font-size: 12.5px;
  font-weight: 600;
}
.pv-tag-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--tc);
  box-shadow: 0 0 8px color-mix(in srgb, var(--tc) 70%, transparent);
}

/* Stat tiles */
.pv-stats {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 10px;
  margin-top: 24px;
}
.pv-stat {
  padding: 13px 8px 11px;
  border-radius: 14px;
  border: 1px solid var(--border);
  background: var(--glass-strong);
  backdrop-filter: blur(10px);
  text-align: center;
  animation: pv-rise 0.5s cubic-bezier(0.22, 1, 0.36, 1) calc(0.6s + var(--i, 0) * 0.07s) backwards;
  transition:
    border-color 0.25s,
    box-shadow 0.3s,
    transform 0.25s;
}
.pv-stat:hover {
  border-color: color-mix(in srgb, var(--pa) 40%, transparent);
  box-shadow: 0 6px 20px -8px color-mix(in srgb, var(--pa) 45%, transparent);
  transform: translateY(-3px);
}
.pv-stat-val {
  display: block;
  font-size: 22px;
  font-weight: 800;
  color: var(--t1);
  font-variant-numeric: tabular-nums;
}
.pv-stat-key {
  display: block;
  margin-top: 1px;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.9px;
  text-transform: uppercase;
  color: var(--t3);
}

@keyframes pv-rise {
  from {
    opacity: 0;
    transform: translateY(14px);
  }
}

/* ═══════════════════════════ Detail column ════════════════════════════════ */
.pv-content {
  overflow-y: auto;
  padding: 10px 26px 0 4px;
  min-width: 0;
}
.pv-content-tail {
  height: 70px;
}

.pv-section {
  margin-bottom: 44px;
  animation: pv-section-in 0.6s cubic-bezier(0.22, 1, 0.36, 1) calc(0.16s + var(--i, 0) * 0.09s)
    backwards;
}
@keyframes pv-section-in {
  from {
    opacity: 0;
    transform: translateY(26px);
    filter: blur(6px);
  }
}

.pv-h {
  display: flex;
  align-items: baseline;
  gap: 10px;
  margin-bottom: 16px;
  font-size: 12.5px;
  font-weight: 800;
  letter-spacing: 2.2px;
  text-transform: uppercase;
  color: color-mix(in srgb, var(--pa) 65%, var(--t2));
}
.pv-h::after {
  content: '';
  flex: 1;
  height: 1px;
  background: linear-gradient(90deg, color-mix(in srgb, var(--pa) 35%, transparent), transparent);
}
.pv-h-kin::after {
  order: 1;
}
.pv-kin-lang {
  order: 2;
  align-self: center;
  letter-spacing: 0;
  text-transform: none;
}
.pv-h-sub {
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.4px;
  text-transform: none;
  color: var(--t3);
}

/* ── Constellation ── */
.pv-orbit {
  position: relative;
  height: 330px;
  display: flex;
  align-items: center;
  justify-content: center;
}
.pv-orbit-lg {
  height: 500px;
}

.pv-ring {
  position: absolute;
  border-radius: 50%;
  border: 1.5px dashed color-mix(in srgb, var(--pa) 26%, transparent);
  pointer-events: none;
}
.pv-ring-1 {
  width: 236px;
  height: 236px;
  animation: pv-spin 90s linear infinite;
}
.pv-orbit-lg .pv-ring-1 {
  width: 264px;
  height: 264px;
}
.pv-ring-2 {
  width: 416px;
  height: 416px;
  border-color: color-mix(in srgb, var(--pa) 15%, transparent);
  animation: pv-spin-rev 130s linear infinite;
}
@keyframes pv-spin {
  to {
    transform: rotate(360deg);
  }
}
@keyframes pv-spin-rev {
  to {
    transform: rotate(-360deg);
  }
}

.pv-orbit-center {
  position: absolute;
  display: flex;
  align-items: center;
  justify-content: center;
}
.pv-orbit-halo {
  position: absolute;
  width: 96px;
  height: 96px;
  border-radius: 50%;
  border: 2px solid color-mix(in srgb, var(--pa) 55%, transparent);
  animation: pv-halo 2.8s ease-out infinite;
}
@keyframes pv-halo {
  from {
    transform: scale(1);
    opacity: 0.9;
  }
  to {
    transform: scale(1.65);
    opacity: 0;
  }
}
.pv-orbit-me {
  width: 84px;
  height: 84px;
  border-radius: 50%;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
  border: 2px solid color-mix(in srgb, var(--pa) 70%, transparent);
  background: color-mix(in srgb, var(--pa) 22%, var(--elevated));
  box-shadow: 0 0 34px -6px color-mix(in srgb, var(--pa) 60%, transparent);
  font-size: 24px;
  font-weight: 800;
  color: var(--t1);
}
.pv-orbit-me img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

/* Rotating carriers + counter-rotating chip content (stays upright) */
.pv-spinner {
  position: absolute;
  width: 0;
  height: 0;
}
.pv-spin-1 {
  animation: pv-spin 90s linear infinite;
}
.pv-spin-2 {
  animation: pv-spin-rev 130s linear infinite;
}
/* Counter-rotation keeps chip content upright while its carrier orbits. The
   keyframes must repeat the centering translate — an animated transform
   replaces the static one entirely. */
.pv-counter-1 {
  animation: pv-counter 90s linear infinite;
}
.pv-counter-2 {
  animation: pv-counter-rev 130s linear infinite;
}
@keyframes pv-counter {
  from {
    transform: translate(-50%, -50%) rotate(0deg);
  }
  to {
    transform: translate(-50%, -50%) rotate(-360deg);
  }
}
@keyframes pv-counter-rev {
  from {
    transform: translate(-50%, -50%) rotate(0deg);
  }
  to {
    transform: translate(-50%, -50%) rotate(360deg);
  }
}
.pv-orbit:hover .pv-spinner,
.pv-orbit:hover .pv-sat-inner,
.pv-orbit:hover .pv-ring {
  animation-play-state: paused;
}

.pv-sat {
  position: absolute;
  top: 0;
  left: 0;
  width: 0;
  height: 0;
  border: none;
  background: transparent;
  padding: 0;
  cursor: pointer;
  overflow: visible;
}
.pv-sat-inner {
  position: absolute;
  top: 0;
  left: 0;
  transform: translate(-50%, -50%);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 5px;
}

.pv-sat-avatar {
  width: 52px;
  height: 52px;
  border-radius: 50%;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
  border: 2px solid color-mix(in srgb, var(--pa) 45%, var(--border));
  background: var(--elevated);
  color: var(--t2);
  font-size: 15px;
  font-weight: 700;
  box-shadow: 0 6px 18px -6px rgba(0, 0, 0, 0.5);
  transition:
    transform 0.25s cubic-bezier(0.34, 1.4, 0.64, 1),
    border-color 0.25s,
    box-shadow 0.3s;
}
.pv-sat-avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.pv-sat-2 .pv-sat-avatar {
  width: 38px;
  height: 38px;
  font-size: 12.5px;
  opacity: 0.85;
  border-color: var(--border);
}
.pv-sat:hover .pv-sat-avatar {
  transform: scale(1.22);
  border-color: var(--pa);
  box-shadow: 0 0 22px -2px color-mix(in srgb, var(--pa) 65%, transparent);
}
.pv-sat-ended .pv-sat-avatar {
  opacity: 0.5;
  filter: grayscale(0.6);
}

.pv-sat-label {
  display: flex;
  flex-direction: column;
  align-items: center;
  max-width: 110px;
  padding: 3px 9px;
  border-radius: 9px;
  background: var(--glass-strong);
  backdrop-filter: blur(8px);
  border: 1px solid var(--border);
  color: var(--t1);
  font-size: 11.5px;
  font-weight: 600;
  line-height: 1.25;
  text-align: center;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.pv-sat-label b {
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.4px;
  text-transform: uppercase;
  color: color-mix(in srgb, var(--pa) 75%, var(--t2));
  max-width: 100px;
  overflow: hidden;
  text-overflow: ellipsis;
}
.pv-sat-2 .pv-sat-label {
  opacity: 0;
  transform: translateY(-4px);
  transition:
    opacity 0.2s,
    transform 0.25s;
}
.pv-sat-2:hover .pv-sat-label {
  opacity: 1;
  transform: translateY(0);
}

/* ── Story ── */
.pv-bio {
  font-size: 14.5px;
  line-height: 1.85;
  color: var(--t2);
  white-space: pre-wrap;
  max-width: 720px;
}
/* Editorial drop cap — only for bios long enough to wrap around it */
.pv-bio-cap::first-letter {
  float: left;
  font-size: 44px;
  line-height: 0.82;
  padding: 5px 7px 0 0;
  font-weight: 800;
  color: color-mix(in srgb, var(--pa) 80%, var(--t1));
}

/* ── Traits ── */
.pv-traits {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(210px, 1fr));
  gap: 12px;
}
.pv-trait {
  padding: 14px 16px;
  border-radius: 14px;
  border: 1px solid var(--border);
  background: var(--glass-strong);
  backdrop-filter: blur(10px);
  animation: pv-rise 0.5s cubic-bezier(0.22, 1, 0.36, 1) calc(0.3s + var(--i, 0) * 0.05s) backwards;
  transition:
    border-color 0.25s,
    transform 0.25s,
    box-shadow 0.3s;
}
.pv-trait:hover {
  border-color: color-mix(in srgb, var(--pa) 38%, transparent);
  transform: translateY(-3px);
  box-shadow: 0 10px 26px -12px color-mix(in srgb, var(--pa) 40%, transparent);
}
.pv-trait-wide {
  grid-column: 1 / -1;
}
.pv-trait-head {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 1px;
  text-transform: uppercase;
  color: var(--t3);
  margin-bottom: 7px;
}
.pv-trait-icon {
  flex-shrink: 0;
}
.pv-trait-value {
  font-size: 15px;
  font-weight: 600;
  color: var(--t1);
  display: flex;
  align-items: center;
  gap: 8px;
}
.pv-trait-para {
  font-size: 13px;
  line-height: 1.65;
  color: var(--t2);
  white-space: pre-wrap;
}
.pv-select-dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  box-shadow: 0 0 10px currentColor;
}
.pv-bool-yes {
  color: var(--green);
}
.pv-bool-no {
  color: var(--t3);
}

/* Slider trait bar */
.pv-bar {
  position: relative;
  height: 8px;
  border-radius: 6px;
  background: var(--elevated);
  overflow: visible;
}
.pv-bar-fill {
  height: 100%;
  border-radius: 6px;
  background: linear-gradient(90deg, color-mix(in srgb, var(--pa) 55%, transparent), var(--pa));
  transform-origin: left;
  animation: pv-bar-in 0.9s cubic-bezier(0.22, 1, 0.36, 1) 0.45s backwards;
  box-shadow: 0 0 12px -2px color-mix(in srgb, var(--pa) 60%, transparent);
}
@keyframes pv-bar-in {
  from {
    transform: scaleX(0);
  }
}
.pv-bar-spark {
  position: absolute;
  top: 50%;
  width: 12px;
  height: 12px;
  margin: -6px 0 0 -6px;
  border-radius: 50%;
  background: var(--pa);
  border: 2px solid var(--surface);
  box-shadow: 0 0 10px color-mix(in srgb, var(--pa) 80%, transparent);
  animation: pv-rise 0.5s ease 0.9s backwards;
}
.pv-bar-labels {
  display: flex;
  justify-content: space-between;
  margin-top: 7px;
  font-size: 11px;
  color: var(--t3);
  font-weight: 600;
}

/* ── Chronicle ── */
.pv-chron {
  position: relative;
  padding-left: 4px;
}
.pv-ev {
  display: grid;
  grid-template-columns: 92px 26px 1fr;
  align-items: baseline;
  gap: 8px;
  padding: 7px 0;
  animation: pv-ev-in 0.5s cubic-bezier(0.22, 1, 0.36, 1) calc(0.35s + var(--i, 0) * 0.06s)
    backwards;
}
@keyframes pv-ev-in {
  from {
    opacity: 0;
    transform: translateX(-18px);
  }
}
.pv-ev-link {
  cursor: pointer;
  border-radius: 10px;
  transition: background 0.2s;
}
.pv-ev-link:hover {
  background: color-mix(in srgb, var(--pa) 7%, transparent);
}
.pv-ev-year {
  font-size: 13px;
  font-weight: 700;
  color: var(--t2);
  text-align: right;
  font-variant-numeric: tabular-nums;
}
.pv-ev-node {
  position: relative;
  align-self: stretch;
  display: flex;
  align-items: center;
  justify-content: center;
}
.pv-ev-node::before {
  content: '';
  position: absolute;
  top: -8px;
  bottom: -8px;
  width: 1.5px;
  background: color-mix(in srgb, var(--pa) 22%, transparent);
}
.pv-ev:first-child .pv-ev-node::before {
  top: 50%;
}
.pv-ev:last-child .pv-ev-node::before {
  bottom: 50%;
}
.pv-ev-dot {
  position: relative;
  width: 9px;
  height: 9px;
  border-radius: 50%;
  background: var(--pa);
  box-shadow: 0 0 10px color-mix(in srgb, var(--pa) 70%, transparent);
}
.pv-ev-birth {
  background: var(--amber);
  box-shadow: 0 0 10px rgba(245, 166, 35, 0.6);
}
.pv-ev-union {
  background: var(--pink);
  box-shadow: 0 0 10px rgba(240, 98, 146, 0.6);
}
.pv-ev-child {
  background: var(--green);
  box-shadow: 0 0 10px rgba(76, 175, 114, 0.6);
}
.pv-ev-ended {
  background: var(--t3);
  box-shadow: none;
}
.pv-ev-death {
  background: var(--t2);
  box-shadow: 0 0 12px rgba(255, 255, 255, 0.25);
}
.pv-ev-body {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  flex-wrap: wrap;
}
.pv-ev-glyph {
  flex-shrink: 0;
  color: var(--ec, var(--t2));
}
.pv-ev-title {
  font-size: 13.5px;
  font-weight: 600;
  color: var(--t1);
}
.pv-ev-sub {
  font-size: 12.5px;
  color: var(--t3);
}

/* ── Bonds ── */
.pv-band {
  margin-bottom: 18px;
}
.pv-band-name {
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 1.4px;
  text-transform: uppercase;
  color: var(--t3);
  margin-bottom: 9px;
}
.pv-band-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 9px;
}
.pv-bond {
  display: inline-flex;
  align-items: center;
  gap: 9px;
  padding: 7px 14px 7px 8px;
  border-radius: 30px;
  border: 1px solid color-mix(in srgb, var(--bc, var(--pa)) 30%, var(--border));
  background: color-mix(in srgb, var(--bc, var(--pa)) 8%, var(--glass-strong));
  cursor: pointer;
  font-family: var(--font);
  animation: pv-rise 0.45s cubic-bezier(0.22, 1, 0.36, 1) calc(0.35s + var(--i, 0) * 0.045s)
    backwards;
  transition:
    transform 0.22s cubic-bezier(0.34, 1.3, 0.64, 1),
    border-color 0.22s,
    box-shadow 0.28s;
}
.pv-bond:hover {
  transform: translateY(-3px) scale(1.03);
  border-color: color-mix(in srgb, var(--bc, var(--pa)) 65%, transparent);
  box-shadow: 0 8px 22px -8px color-mix(in srgb, var(--bc, var(--pa)) 55%, transparent);
}
.pv-bond-avatar {
  width: 30px;
  height: 30px;
  border-radius: 50%;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--elevated);
  color: var(--t2);
  font-size: 11px;
  font-weight: 700;
  flex-shrink: 0;
}
.pv-bond-avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.pv-bond-text {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  line-height: 1.25;
}
.pv-bond-role {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.7px;
  text-transform: uppercase;
  color: color-mix(in srgb, var(--bc, var(--pa)) 80%, var(--t2));
}
.pv-bond-name {
  font-size: 13px;
  font-weight: 600;
  color: var(--t1);
}
.pv-bond-ended .pv-bond-avatar {
  opacity: 0.55;
}
.pv-bond-ended .pv-bond-role {
  color: var(--t3);
}
.pv-bond-ended .pv-bond-name {
  color: var(--t2);
  text-decoration: line-through;
  text-decoration-color: var(--t3);
}
/* An uncertain bond (sources.ts confidence): a dotted rim — distinct from the
   struck-through name of an ended one. */
.pv-bond-unsure {
  border-style: dotted !important;
}
.pv-bond-unsure .pv-bond-avatar {
  outline: 1.5px dotted color-mix(in srgb, var(--bc) 70%, transparent);
  outline-offset: 2px;
}
.pv-trait-cite {
  margin-left: auto;
  opacity: 0;
  transition: opacity var(--dur-fast) ease;
  text-transform: none;
  letter-spacing: 0;
}
.pv-trait:hover .pv-trait-cite,
.pv-trait:focus-within .pv-trait-cite {
  opacity: 1;
}
.pv-bond-endtag {
  font-size: 11.5px;
  font-weight: 700;
  color: var(--t3);
  padding-left: 2px;
}

/* ── Gallery ── */
.pv-gallery {
  display: flex;
  gap: 12px;
  overflow-x: auto;
  padding: 4px 2px 12px;
  scroll-snap-type: x proximity;
}
.pv-photo {
  position: relative;
  flex: 0 0 auto;
  height: 170px;
  min-width: 120px;
  border: 1px solid var(--border);
  border-radius: 14px;
  overflow: hidden;
  padding: 0;
  background: var(--elevated);
  cursor: zoom-in;
  scroll-snap-align: start;
  animation: pv-rise 0.5s cubic-bezier(0.22, 1, 0.36, 1) calc(0.35s + var(--i, 0) * 0.06s) backwards;
  transition:
    transform 0.3s cubic-bezier(0.22, 1, 0.36, 1),
    border-color 0.25s,
    box-shadow 0.3s;
}
.pv-photo img {
  height: 100%;
  width: auto;
  min-width: 120px;
  object-fit: cover;
  display: block;
  transition: transform 0.5s cubic-bezier(0.22, 1, 0.36, 1);
}
.pv-photo:hover {
  transform: translateY(-5px);
  border-color: color-mix(in srgb, var(--pa) 50%, transparent);
  box-shadow: 0 14px 30px -12px color-mix(in srgb, var(--pa) 50%, transparent);
}
.pv-photo:hover img {
  transform: scale(1.07);
}
.pv-photo-role {
  position: absolute;
  left: 8px;
  bottom: 8px;
  padding: 2px 9px;
  border-radius: 12px;
  background: rgba(10, 12, 20, 0.6);
  backdrop-filter: blur(6px);
  color: rgba(255, 255, 255, 0.9);
  font-size: 11.5px;
  font-weight: 700;
  letter-spacing: 0.5px;
  text-transform: capitalize;
}
.pv-photo-star {
  position: absolute;
  top: 8px;
  right: 8px;
  width: 22px;
  height: 22px;
  border-radius: 50%;
  background: rgba(10, 12, 20, 0.55);
  color: var(--amber);
  display: flex;
  align-items: center;
  justify-content: center;
}

/* ── Blank slate ── */
.pv-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  padding: 70px 20px;
  text-align: center;
}
.pv-empty-mark {
  display: flex;
  color: var(--pa);
  animation: pv-pulse 2.4s ease-in-out infinite;
  border-radius: 50%;
}
.pv-empty-title {
  font-size: 18px;
  font-weight: 700;
  color: var(--t1);
}
.pv-empty-text {
  font-size: 13px;
  color: var(--t3);
  max-width: 380px;
}
.pv-empty-cta {
  margin-top: 10px;
}

/* ═══════════════════════════════ Lightbox ═════════════════════════════════ */
.pv-lightbox {
  position: absolute;
  inset: 0;
  z-index: 20;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 14px;
  background: rgba(6, 8, 14, 0.82);
  backdrop-filter: blur(16px);
}
.pv-lb-frame {
  position: relative;
  max-width: min(84vw, 1100px);
  max-height: 82%;
  display: flex;
  flex-direction: column;
}
.pv-lb-frame img {
  max-width: 100%;
  max-height: calc(82vh - 110px);
  object-fit: contain;
  border-radius: 14px;
  box-shadow:
    0 40px 90px -20px rgba(0, 0, 0, 0.8),
    0 0 60px -20px color-mix(in srgb, var(--pa) 60%, transparent);
  animation: pv-lb-img-in 0.35s cubic-bezier(0.22, 1, 0.36, 1);
}
@keyframes pv-lb-img-in {
  from {
    opacity: 0;
    transform: scale(0.94);
  }
}
.pv-lb-caption {
  display: flex;
  align-items: center;
  gap: 10px;
  justify-content: center;
  margin-top: 14px;
  color: rgba(255, 255, 255, 0.9);
  font-size: 13px;
  font-weight: 600;
}
.pv-lb-role {
  padding: 2px 10px;
  border-radius: 12px;
  background: color-mix(in srgb, var(--pa) 30%, transparent);
  font-size: 11.5px;
  font-weight: 700;
  text-transform: capitalize;
}
.pv-lb-count {
  color: rgba(255, 255, 255, 0.72);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}
.pv-lb-nav {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 46px;
  height: 46px;
  padding: 0;
  border-radius: 50%;
  border: 1px solid rgba(255, 255, 255, 0.16);
  background: rgba(255, 255, 255, 0.07);
  color: #fff;
  cursor: pointer;
  transition:
    background 0.2s,
    transform 0.2s;
  flex-shrink: 0;
}
.pv-lb-nav:hover {
  background: rgba(255, 255, 255, 0.16);
  transform: scale(1.08);
}
.pv-lb-x {
  position: absolute;
  top: 18px;
  right: 20px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 38px;
  height: 38px;
  padding: 0;
  border-radius: 50%;
  border: 1px solid rgba(255, 255, 255, 0.16);
  background: rgba(255, 255, 255, 0.07);
  color: #fff;
  cursor: pointer;
  transition:
    background 0.2s,
    transform 0.25s;
}
.pv-lb-x:hover {
  background: rgba(255, 255, 255, 0.16);
  transform: rotate(90deg);
}

.pv-lb-enter-active,
.pv-lb-leave-active {
  transition: opacity 0.25s ease;
}
.pv-lb-enter-from,
.pv-lb-leave-to {
  opacity: 0;
}

/* ═══════════════════════ Overlay enter/leave ══════════════════════════════ */
.pv-enter-active {
  transition:
    opacity 0.4s ease,
    transform 0.5s cubic-bezier(0.22, 1, 0.36, 1);
}
.pv-leave-active {
  transition:
    opacity 0.3s ease,
    transform 0.35s ease;
}
.pv-enter-from {
  opacity: 0;
  transform: scale(1.045);
}
.pv-leave-to {
  opacity: 0;
  transform: scale(0.985);
}

/* ═══════════════════ Ink theme: the cinematic page on paper ════════════════ */
/* No neon aurora on rice paper — the same composition in ink washes. */
.pv-ink .pv-aurora {
  filter: blur(70px);
  opacity: 0.09;
}
.pv-ink .pv-aurora-a,
.pv-ink .pv-aurora-c {
  background: radial-gradient(circle, var(--ink-black), transparent 62%);
}
.pv-ink .pv-aurora-b {
  background: radial-gradient(circle, var(--ink-cinnabar), transparent 62%);
  opacity: 0.06;
}
.pv-ink .pv-bg-photo {
  filter: blur(60px) grayscale(1) sepia(0.4);
  opacity: 0.16;
}
.pv-ink .pv-bg-word {
  font-family: var(--font-cao);
  font-weight: 400;
  letter-spacing: 0;
  color: rgba(28, 26, 23, 0.05);
  -webkit-text-stroke: 0;
  opacity: 1;
}
.pv-ink .pv-vignette {
  background: radial-gradient(120% 90% at 50% 30%, transparent 55%, rgba(80, 55, 20, 0.14));
}
.pv-ink .pv-spotlight {
  background: radial-gradient(closest-side, rgba(255, 250, 235, 0.35), transparent 70%);
}
.pv-ink .pv-card-inner {
  border-radius: 4px;
  background:
    var(--ink-paper-light, none) 0 0 / 512px 512px,
    var(--surface);
  box-shadow:
    0 0 0 6px rgba(214, 199, 166, 0.6),
    0 0 0 7px rgba(48, 36, 20, 0.18),
    0 26px 50px -22px rgba(60, 40, 15, 0.45);
}
.pv-ink .pv-card-rim,
.pv-ink .pv-card-glare {
  display: none;
}
.pv-ink .pv-card-img {
  filter: sepia(0.18) contrast(1.04);
}
.pv-ink .pv-monogram-text {
  font-family: var(--font-xing);
  font-weight: 400;
  font-size: 120px;
  color: var(--t1);
  text-shadow: none;
}
.pv-ink .pv-monogram-halo {
  width: 240px;
  height: 240px;
  border: none;
  border-radius: 0;
  background-color: var(--t1);
  -webkit-mask: var(--ink-enso, none) center / contain no-repeat;
  mask: var(--ink-enso, none) center / contain no-repeat;
  opacity: 0.55;
  animation: none;
}
.pv-ink .pv-monogram-halo::after {
  display: none;
}
.pv-ink .pv-name {
  text-shadow: none;
}
.pv-ink .pv-name-rule {
  height: 8px;
  width: 140px;
  border-radius: 0;
  background: var(--t1);
  -webkit-mask: var(--ink-underline, none) left center / 100% 100% no-repeat;
  mask: var(--ink-underline, none) left center / 100% 100% no-repeat;
  opacity: 0.7;
}
.pv-ink .pv-h {
  font-family: var(--font-brush);
  font-weight: 400;
  font-size: 22px;
  letter-spacing: 0.02em;
  text-transform: none;
  color: var(--t1);
}
.pv-ink .pv-h::after {
  height: 7px;
  align-self: center;
  background: var(--t1);
  -webkit-mask: var(--ink-divider, none) left center / 100% 100% no-repeat;
  mask: var(--ink-divider, none) left center / 100% 100% no-repeat;
  opacity: 0.3;
}
.pv-ink .pv-h-sub {
  font-family: var(--font-ink-serif);
  font-style: italic;
  font-size: 13px;
}
.pv-ink :is(.pv-stat, .pv-trait, .pv-photo, .pv-back, .pv-act, .pv-x, .pv-style) {
  border-radius: var(--r-md);
}
.pv-ink :is(.pv-chip, .pv-tag, .pv-age, .pv-sat-label, .pv-bond) {
  border-radius: 3px 6px 4px 7px / 6px 3px 7px 4px;
}
.pv-ink .pv-stat-val,
.pv-ink .pv-ev-year {
  font-family: var(--font-brush);
  font-weight: 400;
}
.pv-ink .pv-stat-val {
  font-size: 26px;
}
.pv-ink .pv-ring {
  border-style: dotted;
}
.pv-ink .pv-orbit-halo {
  border-width: 1.5px;
}
.pv-ink .pv-ev-dot,
.pv-ink .pv-select-dot,
.pv-ink .pv-bar-fill,
.pv-ink .pv-bar-spark {
  box-shadow: none;
}

/* ═══════════════ Lightbox for the scroll / ink: a mounted painting ═════════ */
.pv-lb-ink {
  background: color-mix(in srgb, var(--ink-black) 84%, transparent);
  backdrop-filter: blur(10px) sepia(0.2);
}
.pv-lb-ink .pv-lb-frame img {
  border-radius: 2px;
  padding: 16px;
  background:
    repeating-linear-gradient(45deg, rgba(255, 255, 255, 0.06) 0 2px, transparent 2px 6px),
    color-mix(in srgb, var(--ink-indigo) 35%, #d6c7a6);
  box-shadow:
    inset 0 0 0 1px rgba(28, 26, 23, 0.3),
    0 40px 90px -20px rgba(0, 0, 0, 0.8);
}
.pv-lb-ink .pv-lb-caption {
  font-family: var(--font-brush);
  font-weight: 400;
  font-size: 18px;
  color: rgba(246, 240, 226, 0.92);
}
.pv-lb-ink .pv-lb-role {
  background: var(--ink-cinnabar);
  border-radius: 3px;
  font-family: var(--font-ink-serif);
}
.pv-lb-ink :is(.pv-lb-nav, .pv-lb-x) {
  font-family: var(--font-ink-serif);
  border-radius: 4px;
}

/* ═══════════════════════════ Responsive ═══════════════════════════════════ */
@media (max-width: 760px) {
  .pv-chrome {
    gap: 6px;
    padding: 10px 10px 6px;
  }
  .pv-back {
    padding: 0 10px;
    min-width: 0;
  }
  .pv-back-label {
    max-width: 22vw;
  }
  .pv-kbd,
  .pv-act-label,
  .pv-style-label {
    display: none;
  }
  .pv-style-btn {
    padding: 0 10px;
  }
  .pv-chrome .pv-act {
    width: 36px;
    padding: 0;
  }
  .pv-cine {
    padding-top: 52px;
  }
}
@media (max-width: 1020px) {
  .pv-main {
    grid-template-columns: 1fr;
    overflow-y: auto;
    gap: 26px;
    padding: 8px 24px 0;
  }
  .pv-identity,
  .pv-content {
    overflow: visible;
    padding-right: 0;
  }
  .pv-card {
    max-width: 320px;
  }
  .pv-bg-word {
    font-size: 44vw;
  }
}

/* ═══════════════════════ Reduced motion ═══════════════════════════════════ */
@media (prefers-reduced-motion: reduce) {
  .pv-bg-photo,
  .pv-aurora,
  .pv-bg-word,
  .pv-card-float,
  .pv-monogram-halo,
  .pv-ring,
  .pv-spinner,
  .pv-sat-inner,
  .pv-orbit-halo,
  .pv-life-dot,
  .pv-empty-mark,
  .pv-ch,
  .pv-name-rule,
  .pv-card,
  .pv-chrome,
  .pv-lifespan,
  .pv-chips,
  .pv-tags,
  .pv-stat,
  .pv-section,
  .pv-trait,
  .pv-ev,
  .pv-bond,
  .pv-photo,
  .pv-bar-fill,
  .pv-bar-spark,
  .pv-cine.pv-swap-leave-active,
  .pv-cine.pv-swap-enter-active {
    animation: none;
  }
  .pv-cine.pv-swap-leave-active {
    opacity: 0;
  }
  .pv-style-thumb,
  .pv-style-glyph {
    transition: none;
  }
}

/* ── Chronicle: story events + eras ── */
.pv-h-chron::after {
  order: 1;
}
.pv-chron-add {
  order: 2;
  align-self: center;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: var(--ctl-xs);
  border: 1px dashed color-mix(in srgb, var(--pa) 50%, var(--border));
  background: transparent;
  color: var(--t2);
  border-radius: var(--r-pill);
  padding: 0 10px 0 8px;
  font-family: var(--font);
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0;
  text-transform: none;
  cursor: pointer;
  transition:
    color var(--dur) ease,
    border-color var(--dur) ease;
}
.pv-chron-add:hover {
  color: var(--t1);
  border-color: var(--pa);
}
.pv-eras {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin-bottom: 14px;
}
.pv-eras-k {
  font-size: 11px;
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: var(--t3);
  margin-right: 2px;
}
.pv-era {
  --ec: var(--pa);
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 11px 3px 8px;
  border-radius: var(--r-pill);
  border: 1px solid color-mix(in srgb, var(--ec) 50%, transparent);
  background: color-mix(in srgb, var(--ec) 14%, transparent);
  color: var(--t1);
  font-family: var(--font);
  font-size: 12.5px;
  font-weight: 650;
  cursor: pointer;
  animation: cp-row-in 0.45s var(--ease-out) backwards;
  animation-delay: calc(0.2s + var(--i) * 0.05s);
  transition:
    transform 0.2s var(--ease-spring),
    box-shadow 0.2s ease;
}
.pv-era:hover {
  transform: translateY(-1px);
  box-shadow: 0 4px 16px color-mix(in srgb, var(--ec) 30%, transparent);
}
.pv-era-ic {
  flex-shrink: 0;
  color: var(--ec);
}
.pv-ev-story {
  background: var(--ec, var(--pa));
  box-shadow: 0 0 10px var(--ec, var(--pa));
}
.pv-ev-era {
  background: transparent;
  border: 2px dashed var(--ec, var(--pa));
}
</style>
