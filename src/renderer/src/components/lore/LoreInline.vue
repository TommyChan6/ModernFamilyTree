<template>
  <!-- Inline tokens (recursive). Text goes through interpolation only, so
       nothing in a page can become markup. --><template v-for="(n, i) in nodes" :key="i"
    ><template v-if="n.t === 'text'">{{ n.v }}</template
    ><br v-else-if="n.t === 'br'" /><strong v-else-if="n.t === 'strong'"
      ><LoreInline :nodes="n.c" /></strong
    ><em v-else-if="n.t === 'em'"><LoreInline :nodes="n.c" /></em
    ><s v-else-if="n.t === 'del'"><LoreInline :nodes="n.c" /></s
    ><code v-else-if="n.t === 'code'" class="lore-code">{{ n.v }}</code
    ><a
      v-else-if="n.t === 'link'"
      class="lore-a"
      :href="n.href"
      target="_blank"
      rel="noopener noreferrer nofollow"
      :title="n.href"
      ><LoreInline :nodes="n.c" /><UiIcon class="lore-a-ic" name="external-link" :size="11" /></a
    ><LoreChip v-else-if="n.t === 'ref'" :node="n"
  /></template>
</template>

<script setup>
import LoreChip from './LoreChip.vue'
import UiIcon from '../ui/UiIcon.js'

defineProps({
  nodes: { type: Array, required: true }
})
</script>
