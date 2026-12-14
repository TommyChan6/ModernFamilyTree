<template>
  <!-- Block tokens (recursive for quotes and list items). Styles: lore.css. -->
  <template v-for="(b, i) in blocks" :key="i">
    <component :is="'h' + (b.level + 2)" v-if="b.t === 'h'" :class="['lore-h', 'lore-h' + b.level]">
      <LoreInline :nodes="b.c" />
    </component>
    <p v-else-if="b.t === 'p'" class="lore-p" :class="{ 'lore-cap': cap && i === 0 }">
      <LoreInline :nodes="b.c" />
    </p>
    <blockquote v-else-if="b.t === 'quote'" class="lore-quote">
      <LoreBlocks :blocks="b.c" />
    </blockquote>
    <ol v-else-if="b.t === 'list' && b.ordered" class="lore-list" :start="b.start">
      <li v-for="(item, k) in b.items" :key="k"><LoreBlocks :blocks="item" /></li>
    </ol>
    <ul v-else-if="b.t === 'list'" class="lore-list">
      <li v-for="(item, k) in b.items" :key="k"><LoreBlocks :blocks="item" /></li>
    </ul>
    <hr v-else-if="b.t === 'hr'" class="lore-hr" />
  </template>
</template>

<script setup>
import LoreInline from './LoreInline.vue'

defineProps({
  blocks: { type: Array, required: true },
  /** The first block is the page's opening paragraph and wears the drop cap. */
  cap: { type: Boolean, default: false }
})
</script>
