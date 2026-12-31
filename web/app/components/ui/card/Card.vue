<script setup lang="ts">
import type { HTMLAttributes } from 'vue'
import { cn } from '~/lib/utils'

const props = defineProps<{
  class?: HTMLAttributes['class']
}>()
</script>

<template>
  <div
    :class="
      cn(
        'rounded-xl border border-border bg-card text-card-foreground matte-card transition-all',
        props.class,
      )
    "
  >
    <div v-if="$slots.header" class="p-4 sm:p-5 border-b border-border">
      <slot name="header" />
    </div>
    <template v-if="$slots.header">
      <div class="p-4 sm:p-5">
        <slot />
      </div>
    </template>
    <template v-else>
      <slot />
    </template>
    <div v-if="$slots.footer" class="p-4 sm:p-5 border-t border-border">
      <slot name="footer" />
    </div>
  </div>
</template>
