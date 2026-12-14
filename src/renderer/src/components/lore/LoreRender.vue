<template>
  <!-- A lore page, read: the token tree from shared/lore.ts rendered as real
       elements (never v-html). Internal links are LoreChips that bloom into
       mini cards; `navigate` reports a click (target + the chip element, for
       the profile's FLIP hand-off). -->
  <div
    class="lore"
    :class="{ 'lore-has-cap': capFirst, 'lore-compact': compact, 'lore-static': !interactive }"
  >
    <LoreBlocks :blocks="doc.blocks" :cap="capFirst" />
  </div>
</template>

<script setup>
import { computed, provide } from 'vue'
import { parseLore } from '../../../../shared/lore'
import { useLoreLookup } from './useLore.js'
import LoreBlocks from './LoreBlocks.vue'
import './lore.css'

const props = defineProps({
  /** The page source (a markdown trait's value). */
  source: { type: String, default: '' },
  /** Drop cap / illuminated initial on the first paragraph (long pages only). */
  dropCap: { type: Boolean, default: false },
  /** Tighter type for previews. */
  compact: { type: Boolean, default: false },
  /** Chips click through (false in the editor's preview: hover cards only). */
  interactive: { type: Boolean, default: true }
})
const emit = defineEmits(['navigate'])

const lookup = useLoreLookup()
const doc = computed(() => parseLore(props.source))

// Only a real opening paragraph that starts with a letter wears the cap —
// a chip or code span can't be a drop cap, and a short note looks silly with one.
const capFirst = computed(() => {
  if (!props.dropCap || (props.source || '').length < 140) return false
  const first = doc.value.blocks[0]
  const lead = first?.t === 'p' ? first.c[0] : null
  return !!lead && lead.t === 'text' && /^[\p{L}\p{N}]/u.test(lead.v)
})

provide('lore', {
  lookup,
  get interactive() {
    return props.interactive
  },
  navigate: (target, el) => emit('navigate', target, el)
})
</script>
