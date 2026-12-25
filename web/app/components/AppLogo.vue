<script setup lang="ts">
const props = withDefaults(
  defineProps<{
    size?: 'sm' | 'md' | 'lg'
    iconOnly?: boolean
  }>(),
  {
    size: 'md',
    iconOnly: false,
  },
)

const iconSizeClass = computed(() => {
  if (props.size === 'sm') return 'h-5 w-5 rounded-none'
  if (props.size === 'lg') return 'h-10 w-10 rounded-none shadow-xs ring-1 ring-primary/20'
  return 'h-8 w-8 rounded-none shadow-xs ring-1 ring-primary/20 group-hover:scale-105 transition-transform'
})

const wordmarkSizeClass = computed(() => {
  if (props.size === 'sm') return 'text-sm'
  if (props.size === 'lg') return 'text-xl'
  return 'text-lg'
})
</script>

<template>
  <span class="inline-flex items-center gap-2.5 shrink-0 select-none">
    <img
      src="/favicon.svg?v=5"
      alt="SquadSplit logo"
      :class="['shrink-0', iconSizeClass]"
    />
    <span
      v-if="!iconOnly"
      :class="['flex items-baseline tracking-tight leading-none', wordmarkSizeClass]"
    >
      <span class="font-extrabold text-foreground">Squad</span>
      <span
        class="font-black bg-gradient-to-r from-brand-strong via-brand to-emerald-500 dark:from-emerald-400 dark:via-teal-300 dark:to-emerald-500 bg-clip-text text-transparent"
      >
        Split
      </span>
      <span
        v-if="size !== 'sm'"
        class="ml-0.5 inline-block h-1.5 w-1.5 rounded-full bg-emerald-500"
      />
    </span>
  </span>
</template>
