<script setup lang="ts">
const authStore = useAuthStore()
const outingStore = useOutingStore()
const router = useRouter()
const toast = useToast()

const activeFriendTab = ref<'all' | 'starred'>('all')
const searchQuery = ref('')
const sortBy = ref<'frequency' | 'recent' | 'name'>('frequency')
const selectedFriendNames = ref<string[]>([])
const togglingStarKey = ref<string | null>(null)

onMounted(async () => {
  if (authStore.loggedIn) {
    await outingStore.fetchMyOutings()
  }
})

watch(
  () => authStore.loggedIn,
  async (isLogged) => {
    if (isLogged) {
      await outingStore.fetchMyOutings()
    } else {
      outingStore.frequentFriends = []
      selectedFriendNames.value = []
    }
  },
)

const categoryIconMap: Record<string, string> = {
  trip: 'compass',
  restaurant: 'utensils',
  party: 'party-popper',
  outing: 'map-pin',
}

const sortedAndFilteredFriends = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  const baseList =
    activeFriendTab.value === 'starred'
      ? outingStore.starredFriends
      : outingStore.frequentFriends

  const list = baseList.filter((f) => {
    if (!q) return true
    return (
      f.displayName.toLowerCase().includes(q) ||
      (f.upiId && f.upiId.toLowerCase().includes(q)) ||
      f.recentOutings.some((o) => o.title.toLowerCase().includes(q))
    )
  })

  return [...list].sort((a, b) => {
    if (sortBy.value === 'name') {
      return a.displayName.localeCompare(b.displayName)
    }
    if (sortBy.value === 'recent') {
      return new Date(b.lastMetAt).getTime() - new Date(a.lastMetAt).getTime()
    }
    // In 'frequency' sort, keep Starred Frequent Friends at the top
    if (Boolean(a.isStarred) !== Boolean(b.isStarred)) {
      return a.isStarred ? -1 : 1
    }
    if (b.outingsCount !== a.outingsCount) {
      return b.outingsCount - a.outingsCount
    }
    return new Date(b.lastMetAt).getTime() - new Date(a.lastMetAt).getTime()
  })
})

const totalSharedMeetups = computed(() =>
  outingStore.frequentFriends.reduce((sum, f) => sum + f.outingsCount, 0),
)

async function handleToggleStar(friend: { key: string; displayName: string; isStarred?: boolean }) {
  try {
    togglingStarKey.value = friend.key
    const wasStarred = Boolean(friend.isStarred)
    await outingStore.toggleStarFriend(friend.key)
    toast.add({
      title: wasStarred ? 'Removed from Frequent Friends' : '★ Added to Frequent Friends!',
      description: wasStarred
        ? `${friend.displayName} was removed from your starred Frequent Friends.`
        : `${friend.displayName} is now starred under Frequent Friends.`,
      variant: 'success',
    })
  } catch (err: any) {
    toast.add({
      title: 'Could not update star',
      description: err?.data?.statusMessage || err?.message || 'Try again.',
      variant: 'destructive',
    })
  } finally {
    togglingStarKey.value = null
  }
}

function isFriendSelected(name: string) {
  return selectedFriendNames.value.includes(name)
}

function toggleSelectFriend(name: string) {
  const idx = selectedFriendNames.value.indexOf(name)
  if (idx !== -1) {
    selectedFriendNames.value.splice(idx, 1)
  } else {
    selectedFriendNames.value.push(name)
  }
}

function selectAllStarredFriends() {
  selectedFriendNames.value = outingStore.starredFriends.map((f) => f.displayName)
}

function startOutingWithSelected() {
  if (!selectedFriendNames.value.length) return
  router.push({
    path: '/outings/new',
    query: {
      friends: selectedFriendNames.value.join(','),
    },
  })
}
</script>

<template>
  <div class="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
    <!-- Top Page Header -->
    <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-5 border-b border-border">
      <div>
        <h1 class="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2.5">
          <LucideIcon name="users" class="w-6 h-6 text-primary" />
          Friends
        </h1>
        <p class="text-sm text-muted-foreground mt-0.5">
          All friends you've met across outings. Tap the star (<span class="text-amber-500 font-bold">★</span>) on any friend to add them to your <strong>Frequent Friends</strong>.
        </p>
      </div>

      <div class="flex flex-wrap items-center gap-2.5">
        <Button
          v-if="selectedFriendNames.length > 0"
          variant="default"
          size="md"
          icon="sparkles"
          class="font-semibold"
          @click="startOutingWithSelected"
        >
          Plan Outing with Selected ({{ selectedFriendNames.length }})
        </Button>
        <Button
          v-else-if="outingStore.starredFriends.length > 0"
          variant="outline"
          size="md"
          icon="star"
          class="font-semibold"
          @click="
            () => {
              selectAllStarredFriends()
              startOutingWithSelected()
            }
          "
        >
          Plan with ★ Frequent Friends ({{ outingStore.starredFriends.length }})
        </Button>
        <Button
          to="/outings/new"
          variant="default"
          size="md"
          icon="plus"
          class="font-semibold"
        >
          New Outing Plan
        </Button>
      </div>
    </div>

    <!-- Summary KPI Cards -->
    <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
      <Card
        class="p-4 flex items-center justify-between cursor-pointer transition-colors"
        :class="activeFriendTab === 'all' ? 'border-primary/60' : 'hover:border-primary/40'"
        @click="activeFriendTab = 'all'"
      >
        <div class="space-y-0.5">
          <p class="text-xs font-medium text-muted-foreground">All Friends</p>
          <p class="text-2xl font-bold text-foreground">{{ outingStore.frequentFriends.length }}</p>
        </div>
        <div class="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <LucideIcon name="users" class="h-5 w-5" />
        </div>
      </Card>

      <Card
        class="p-4 flex items-center justify-between cursor-pointer transition-colors"
        :class="activeFriendTab === 'starred' ? 'border-amber-500/70 bg-amber-500/[0.03]' : 'hover:border-amber-500/40'"
        @click="activeFriendTab = 'starred'"
      >
        <div class="space-y-0.5">
          <p class="text-xs font-medium text-muted-foreground">★ Frequent Friends (Starred)</p>
          <p class="text-2xl font-bold text-amber-600 dark:text-amber-400">
            {{ outingStore.starredFriends.length }}
          </p>
        </div>
        <div class="flex h-10 w-10 items-center justify-center rounded-lg bg-amber-500/15 text-amber-500">
          <LucideIcon name="star" class="h-5 w-5" />
        </div>
      </Card>

      <Card class="p-4 flex items-center justify-between">
        <div class="space-y-0.5">
          <p class="text-xs font-medium text-muted-foreground">Shared Outing Slots</p>
          <p class="text-2xl font-bold text-foreground">{{ totalSharedMeetups }}</p>
        </div>
        <div class="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
          <LucideIcon name="calendar-days" class="h-5 w-5" />
        </div>
      </Card>
    </div>

    <!-- Sub-Tabs Under Friends (All Friends vs ★ Frequent Friends) + Search & Sort Bar -->
    <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
      <div class="flex flex-wrap items-center gap-3">
        <!-- Sub-Tab Switcher: All Friends vs ★ Frequent Friends -->
        <div class="inline-flex items-center rounded-xl bg-secondary p-1 text-xs font-semibold">
          <button
            type="button"
            class="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition cursor-pointer"
            :class="
              activeFriendTab === 'all'
                ? 'bg-card text-foreground shadow-2xs font-bold'
                : 'text-muted-foreground hover:text-foreground'
            "
            @click="activeFriendTab = 'all'"
          >
            <LucideIcon name="users" class="w-3.5 h-3.5 text-primary" />
            <span>All Friends ({{ outingStore.frequentFriends.length }})</span>
          </button>

          <button
            type="button"
            class="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition cursor-pointer"
            :class="
              activeFriendTab === 'starred'
                ? 'bg-card text-amber-600 dark:text-amber-400 shadow-2xs font-bold'
                : 'text-muted-foreground hover:text-foreground'
            "
            @click="activeFriendTab = 'starred'"
          >
            <LucideIcon name="star" class="w-3.5 h-3.5 text-amber-500" />
            <span>Frequent Friends ({{ outingStore.starredFriends.length }})</span>
          </button>
        </div>

        <!-- Search Input -->
        <div class="w-full sm:w-64">
          <Input
            v-model="searchQuery"
            placeholder="Search friend, UPI ID, or outing..."
            icon="search"
            class="w-full"
          />
        </div>
      </div>

      <div class="flex items-center gap-2">
        <span class="text-xs text-muted-foreground font-medium">Sort by:</span>
        <div class="inline-flex items-center rounded-lg bg-secondary p-1 text-xs font-medium">
          <button
            type="button"
            class="rounded-md px-2.5 py-1 transition cursor-pointer"
            :class="sortBy === 'frequency' ? 'bg-card text-foreground shadow-2xs font-semibold' : 'text-muted-foreground hover:text-foreground'"
            @click="sortBy = 'frequency'"
          >
            Starred &amp; Most Met
          </button>
          <button
            type="button"
            class="rounded-md px-2.5 py-1 transition cursor-pointer"
            :class="sortBy === 'recent' ? 'bg-card text-foreground shadow-2xs font-semibold' : 'text-muted-foreground hover:text-foreground'"
            @click="sortBy = 'recent'"
          >
            Recently Met
          </button>
          <button
            type="button"
            class="rounded-md px-2.5 py-1 transition cursor-pointer"
            :class="sortBy === 'name' ? 'bg-card text-foreground shadow-2xs font-semibold' : 'text-muted-foreground hover:text-foreground'"
            @click="sortBy = 'name'"
          >
            Name (A–Z)
          </button>
        </div>
      </div>
    </div>

    <!-- Selected Squad Action Banner -->
    <div
      v-if="selectedFriendNames.length > 0"
      class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/30 bg-primary/10 px-4 py-3 text-xs"
    >
      <div class="flex flex-wrap items-center gap-2">
        <span class="font-bold text-primary">Selected Group ({{ selectedFriendNames.length }}):</span>
        <Badge
          v-for="name in selectedFriendNames"
          :key="name"
          variant="default"
          class="flex items-center gap-1"
        >
          <span>{{ name }}</span>
          <button type="button" class="cursor-pointer" @click="toggleSelectFriend(name)">
            <LucideIcon name="x" class="w-3 h-3" />
          </button>
        </Badge>
      </div>

      <div class="flex items-center gap-2">
        <Button size="xs" variant="ghost" @click="selectedFriendNames = []">
          Clear
        </Button>
        <Button size="xs" variant="default" icon="arrow-right" @click="startOutingWithSelected">
          Create Outing with Group
        </Button>
      </div>
    </div>

    <!-- Empty State: Not Logged In -->
    <Card
      v-if="!authStore.loggedIn"
      class="p-10 text-center space-y-3 border-dashed"
    >
      <div class="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary">
        <LucideIcon name="user" class="w-6 h-6" />
      </div>
      <div class="space-y-1 max-w-md mx-auto">
        <h3 class="text-base font-bold text-foreground">Sign in or start as a guest to see your friends</h3>
        <p class="text-xs text-muted-foreground">
          Your friends list is built automatically from the outings you organize or join, and you can star your Frequent Friends.
        </p>
      </div>
      <div class="pt-1">
        <Button variant="default" size="sm" icon="user" @click="authStore.openUpgradeModal()">
          Quick Guest / Sign In
        </Button>
      </div>
    </Card>

    <!-- Empty State: No Starred Frequent Friends Yet -->
    <Card
      v-else-if="activeFriendTab === 'starred' && outingStore.starredFriends.length === 0"
      class="p-10 text-center space-y-3 border-dashed"
    >
      <div class="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-amber-500/15 text-amber-500">
        <LucideIcon name="star" class="w-6 h-6" />
      </div>
      <div class="space-y-1 max-w-md mx-auto">
        <h3 class="text-base font-bold text-foreground">
          No starred Frequent Friends yet
        </h3>
        <p class="text-xs text-muted-foreground leading-relaxed">
          Switch to <strong>All Friends</strong> and tap the <strong>★ Star</strong> button on the friends you hang out with most to add them to your Frequent Friends!
        </p>
      </div>
      <div class="pt-1">
        <Button variant="outline" size="sm" icon="users" @click="activeFriendTab = 'all'">
          View All Friends ({{ outingStore.frequentFriends.length }})
        </Button>
      </div>
    </Card>

    <!-- Empty State: No Friends Met at All -->
    <Card
      v-else-if="sortedAndFilteredFriends.length === 0"
      class="p-10 text-center space-y-3 border-dashed"
    >
      <div class="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary">
        <LucideIcon name="users" class="w-6 h-6" />
      </div>
      <div class="space-y-1 max-w-md mx-auto">
        <h3 class="text-base font-bold text-foreground">
          {{ searchQuery ? 'No matching friends found' : 'No friends added yet' }}
        </h3>
        <p class="text-xs text-muted-foreground leading-relaxed">
          {{
            searchQuery
              ? `No friends matched "${searchQuery}".`
              : 'Add friends to an outing or share an invite link—everyone you meet with will automatically appear here!'
          }}
        </p>
      </div>
      <div class="pt-1">
        <Button to="/outings/new" variant="default" size="sm" icon="plus">
          Create an Outing
        </Button>
      </div>
    </Card>

    <!-- Friends Grid -->
    <div v-else class="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
      <Card
        v-for="friend in sortedAndFilteredFriends"
        :key="friend.key"
        class="p-5 flex flex-col justify-between gap-4 transition-all"
        :class="[
          isFriendSelected(friend.displayName)
            ? 'border-primary ring-1 ring-primary/30 bg-primary/[0.02]'
            : friend.isStarred
              ? 'border-amber-500/40 bg-amber-500/[0.015] hover:border-amber-500/70'
              : 'hover:border-primary/40',
        ]"
      >
        <div class="space-y-3">
          <div class="flex items-start justify-between gap-2">
            <div class="flex items-center gap-3 min-w-0">
              <button
                type="button"
                class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full font-bold text-sm border transition-colors cursor-pointer"
                :class="
                  isFriendSelected(friend.displayName)
                    ? 'bg-primary text-primary-foreground border-primary'
                    : friend.isStarred
                      ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30 hover:bg-amber-500/25'
                      : 'bg-primary/10 text-primary border-primary/20 hover:bg-primary/20'
                "
                @click="toggleSelectFriend(friend.displayName)"
              >
                <LucideIcon
                  v-if="isFriendSelected(friend.displayName)"
                  name="check"
                  class="w-4 h-4"
                />
                <span v-else>{{ friend.displayName.slice(0, 1).toUpperCase() }}</span>
              </button>

              <div class="min-w-0">
                <div class="flex items-center gap-1.5">
                  <h3 class="font-bold text-sm text-foreground truncate">
                    {{ friend.displayName }}
                  </h3>
                  <Badge v-if="friend.userId" variant="success" class="text-[10px] px-1.5 py-0">
                    Verified
                  </Badge>
                </div>
                <p v-if="friend.upiId" class="text-xs text-muted-foreground font-mono truncate">
                  UPI: {{ friend.upiId }}
                </p>
                <p v-else class="text-xs text-muted-foreground">
                  {{ friend.outingsCount }} {{ friend.outingsCount === 1 ? 'outing' : 'outings' }} • Last met {{ new Date(friend.lastMetAt).toLocaleDateString() }}
                </p>
              </div>
            </div>

            <!-- Star Option Button to Mark/Unmark as Frequent Friend -->
            <button
              type="button"
              :disabled="togglingStarKey === friend.key"
              class="inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-semibold transition-all shrink-0 cursor-pointer"
              :class="
                friend.isStarred
                  ? 'border-amber-500/50 bg-amber-500/15 text-amber-700 dark:text-amber-300 shadow-2xs'
                  : 'border-border bg-secondary/50 text-muted-foreground hover:border-amber-500/40 hover:text-amber-600 dark:hover:text-amber-400'
              "
              :title="
                friend.isStarred
                  ? 'Starred as Frequent Friend (click to unstar)'
                  : 'Click to star as a Frequent Friend'
              "
              @click="handleToggleStar(friend)"
            >
              <LucideIcon
                name="star"
                class="w-3.5 h-3.5"
                :class="friend.isStarred ? 'fill-amber-400 text-amber-500' : ''"
              />
              <span>{{ friend.isStarred ? 'Frequent' : 'Star' }}</span>
            </button>
          </div>

          <!-- Shared Outings History -->
          <div class="space-y-1.5 pt-1">
            <p class="text-[11px] font-medium text-muted-foreground">Outings together:</p>
            <div class="flex flex-wrap gap-1.5">
              <NuxtLink
                v-for="shared in friend.recentOutings"
                :key="shared.id"
                :to="`/outings/${shared.id}`"
                class="inline-flex items-center gap-1 rounded-md border border-border bg-secondary/60 px-2 py-0.5 text-[11px] font-medium text-foreground hover:border-primary hover:text-primary transition-colors"
              >
                <LucideIcon :name="categoryIconMap[shared.category] || 'map-pin'" class="w-3 h-3 text-primary" />
                <span class="truncate max-w-[140px]">{{ shared.title }}</span>
              </NuxtLink>
            </div>
          </div>
        </div>

        <!-- Card Footer Actions -->
        <div class="pt-3 border-t border-border flex items-center justify-between gap-2">
          <button
            type="button"
            class="text-xs font-medium transition-colors cursor-pointer"
            :class="
              isFriendSelected(friend.displayName)
                ? 'text-primary font-semibold'
                : 'text-muted-foreground hover:text-foreground'
            "
            @click="toggleSelectFriend(friend.displayName)"
          >
            {{ isFriendSelected(friend.displayName) ? '✓ Selected for group' : '+ Select for group' }}
          </button>

          <Button
            :to="`/outings/new?friends=${encodeURIComponent(friend.displayName)}`"
            size="xs"
            variant="soft"
            icon="plus"
          >
            Plan Outing
          </Button>
        </div>
      </Card>
    </div>
  </div>
</template>
