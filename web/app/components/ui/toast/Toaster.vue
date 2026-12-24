<script setup lang="ts">
import { CheckCircle2, AlertTriangle, AlertCircle, Info, X } from 'lucide-vue-next'

const { toasts, dismiss } = useToast()
</script>

<template>
  <div
    class="pointer-events-none fixed bottom-4 right-4 z-[100] flex max-h-screen w-full max-w-sm flex-col gap-2 p-4 sm:p-0"
    aria-live="polite"
  >
    <TransitionGroup
      enter-active-class="transition ease-out duration-200"
      enter-from-class="translate-y-2 opacity-0 scale-95"
      enter-to-class="translate-y-0 opacity-100 scale-100"
      leave-active-class="transition ease-in duration-150"
      leave-from-class="opacity-100 scale-100"
      leave-to-class="opacity-0 scale-95"
    >
      <div
        v-for="item in toasts"
        :key="item.id"
        class="pointer-events-auto relative flex w-full items-start gap-3 overflow-hidden rounded-2xl border p-4 shadow-xl backdrop-blur-xl transition-all"
        :class="
          item.variant === 'destructive'
            ? 'border-destructive/40 bg-card/95 text-foreground'
            : item.variant === 'warning'
              ? 'border-amber-500/40 bg-card/95 text-foreground'
              : item.variant === 'success'
                ? 'border-emerald-500/40 bg-card/95 text-foreground'
                : 'border-border bg-card/95 text-foreground'
        "
      >
        <CheckCircle2
          v-if="item.variant === 'success'"
          class="mt-0.5 h-5 w-5 shrink-0 text-emerald-500"
        />
        <AlertTriangle
          v-else-if="item.variant === 'warning'"
          class="mt-0.5 h-5 w-5 shrink-0 text-amber-500"
        />
        <AlertCircle
          v-else-if="item.variant === 'destructive'"
          class="mt-0.5 h-5 w-5 shrink-0 text-destructive"
        />
        <Info
          v-else
          class="mt-0.5 h-5 w-5 shrink-0 text-primary"
        />

        <div class="flex-1 space-y-1">
          <p class="text-sm font-bold leading-none tracking-tight">
            {{ item.title }}
          </p>
          <p v-if="item.description" class="text-xs text-muted-foreground leading-relaxed">
            {{ item.description }}
          </p>
        </div>

        <button
          type="button"
          class="rounded-lg p-1 text-muted-foreground hover:bg-accent hover:text-foreground transition-colors cursor-pointer"
          @click="dismiss(item.id)"
        >
          <X class="h-4 w-4" />
        </button>
      </div>
    </TransitionGroup>
  </div>
</template>
