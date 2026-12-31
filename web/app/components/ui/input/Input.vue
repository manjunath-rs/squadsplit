<script setup lang="ts">
import type { HTMLAttributes } from 'vue'
import { useVModel } from '@vueuse/core'
import { cn } from '~/lib/utils'
import LucideIcon from '../icon/LucideIcon.vue'

defineOptions({
  inheritAttrs: false,
})

const props = defineProps<{
  defaultValue?: string | number
  modelValue?: string | number
  class?: HTMLAttributes['class']
  icon?: string
  size?: 'xs' | 'sm' | 'md' | 'lg'
}>()

const emits = defineEmits<{
  (e: 'update:modelValue', payload: string | number): void
}>()

const modelValue = useVModel(props, 'modelValue', emits, {
  passive: true,
  defaultValue: props.defaultValue,
})
</script>

<template>
  <div v-if="icon || $slots.trailing" :class="cn('relative flex items-center', props.class)">
    <LucideIcon
      v-if="icon"
      :name="icon"
      class="pointer-events-none absolute left-3 h-4 w-4 text-muted-foreground"
    />
    <input
      v-bind="$attrs"
      v-model="modelValue"
      :class="
        cn(
          'flex h-9 w-full rounded-lg border border-input bg-background/70 matte-input py-1 text-sm text-foreground transition-colors file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:bg-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50',
          icon ? 'pl-9' : 'pl-3',
          $slots.trailing ? 'pr-9' : 'pr-3',
          props.size === 'xs' && 'h-7 text-xs rounded-md',
          props.size === 'sm' && 'h-8 text-xs rounded-lg',
          props.size === 'lg' && 'h-10 text-sm rounded-lg',
        )
      "
    />
    <div v-if="$slots.trailing" class="absolute right-2 flex items-center">
      <slot name="trailing" />
    </div>
  </div>
  <input
    v-else
    v-bind="$attrs"
    v-model="modelValue"
    :class="
      cn(
        'flex h-9 w-full rounded-lg border border-input bg-background/70 matte-input px-3 py-1 text-sm text-foreground transition-colors file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:bg-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50',
        props.size === 'xs' && 'h-7 px-2.5 text-xs rounded-md',
        props.size === 'sm' && 'h-8 px-2.5 text-xs rounded-lg',
        props.size === 'lg' && 'h-10 px-4 text-sm rounded-lg',
        props.class,
      )
    "
  />
</template>
