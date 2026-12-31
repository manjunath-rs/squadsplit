<script setup lang="ts">
import type { HTMLAttributes } from 'vue'
import { computed } from 'vue'
import { Loader2 } from 'lucide-vue-next'
import { cn } from '~/lib/utils'
import { type ButtonVariants, buttonVariants } from '.'
import LucideIcon from '../icon/LucideIcon.vue'

interface Props {
  variant?: ButtonVariants['variant']
  size?: ButtonVariants['size']
  class?: HTMLAttributes['class']
  to?: string
  external?: boolean
  target?: string
  type?: 'button' | 'submit' | 'reset'
  disabled?: boolean
  loading?: boolean
  block?: boolean
  icon?: string
}

const props = withDefaults(defineProps<Props>(), {
  variant: 'default',
  size: 'default',
  type: 'button',
  disabled: false,
  loading: false,
  block: false,
})

const computedClasses = computed(() =>
  cn(
    buttonVariants({ variant: props.variant, size: props.size }),
    props.block && 'w-full',
    props.class,
  ),
)
</script>

<template>
  <NuxtLink
    v-if="to"
    :to="to"
    :external="external"
    :target="target"
    :class="computedClasses"
  >
    <Loader2 v-if="loading" class="h-4 w-4 animate-spin" />
    <LucideIcon v-else-if="icon" :name="icon" class="h-4 w-4" />
    <slot />
  </NuxtLink>
  <button
    v-else
    :type="type"
    :disabled="disabled || loading"
    :class="computedClasses"
  >
    <Loader2 v-if="loading" class="h-4 w-4 animate-spin" />
    <LucideIcon v-else-if="icon" :name="icon" class="h-4 w-4" />
    <slot />
  </button>
</template>
