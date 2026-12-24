<script setup lang="ts">
import { computed, type Component } from 'vue'
import * as lucideIcons from 'lucide-vue-next'
import { cn } from '~/lib/utils'

const props = defineProps<{
  name: string
  class?: string
}>()

const iconComponent = computed<Component | null>(() => {
  if (!props.name) return null
  const raw = props.name
    .replace(/^i-lucide-/, '')
    .replace(/^lucide:/, '')
    .trim()

  const pascalName = raw
    .split('-')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join('')

  const icons = lucideIcons as unknown as Record<string, Component>
  return icons[pascalName] || icons.Circle || null
})
</script>

<template>
  <component
    :is="iconComponent"
    v-if="iconComponent"
    :class="cn('inline-block shrink-0', props.class)"
  />
</template>
