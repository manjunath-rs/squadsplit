<script setup lang="ts">
import type { HTMLAttributes } from 'vue'
import { Label as RekaLabel, type LabelProps } from 'reka-ui'
import { cn } from '~/lib/utils'

const props = defineProps<
  LabelProps & {
    class?: HTMLAttributes['class']
    required?: boolean
  }
>()
</script>

<template>
  <RekaLabel
    :for="props.for"
    :class="
      cn(
        'block text-xs font-semibold leading-none text-foreground peer-disabled:cursor-not-allowed peer-disabled:opacity-70',
        props.class,
      )
    "
  >
    <slot />
    <span v-if="required" class="ml-0.5 text-destructive">*</span>
  </RekaLabel>
</template>
