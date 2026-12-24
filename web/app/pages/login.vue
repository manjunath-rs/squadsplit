<script setup lang="ts">
const authStore = useAuthStore()
const router = useRouter()
const route = useRoute()

const oauthError = computed(() => route.query.error === 'google_oauth_failed')

watchEffect(() => {
  if (authStore.isFullAccount) {
    router.replace('/')
  }
})
</script>

<template>
  <div class="mx-auto w-full max-w-md px-4 sm:px-6 py-12 sm:py-20">
    <Card>
      <CardHeader class="flex flex-row items-center gap-3">
        <div class="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
          <LucideIcon name="receipt" class="h-5 w-5" />
        </div>
        <div>
          <CardTitle class="text-lg font-bold">Welcome to SquadSplit</CardTitle>
          <CardDescription>
            Start as a guest in seconds or sign in to sync.
          </CardDescription>
        </div>
      </CardHeader>

      <CardContent class="space-y-4">
        <div
          v-if="oauthError"
          class="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive"
        >
          <LucideIcon name="alert-circle" class="h-4 w-4 shrink-0 mt-0.5" />
          <span>Google sign-in is currently unavailable. Please sign in with Email or continue as a Guest.</span>
        </div>

        <p class="text-xs text-muted-foreground leading-relaxed">
          SquadSplit uses a <strong>Hybrid Session</strong> model. You can participate immediately as a Quick Guest with just your name, or link Email / Google to sync trips across devices.
        </p>

        <div class="pt-1 space-y-2">
          <Button
            variant="default"
            block
            size="lg"
            icon="user"
            class="font-semibold"
            @click="authStore.openUpgradeModal()"
          >
            Open Sign In / Quick Guest
          </Button>

          <Button
            to="/"
            variant="ghost"
            block
            size="sm"
            icon="arrow-left"
          >
            Back to Dashboard
          </Button>
        </div>
      </CardContent>
    </Card>
  </div>
</template>
