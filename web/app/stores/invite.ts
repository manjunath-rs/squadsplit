import { previewInvite, type Outing } from '@shared/api'

export const useInviteStore = defineStore('invite', () => {
  const code = ref('')
  const busy = ref(false)
  const outing = ref<Outing>()
  const error = ref('')

  function clearResult() {
    outing.value = undefined
    error.value = ''
  }

  async function preview() {
    if (busy.value || !code.value.trim()) return
    const config = useRuntimeConfig()
    busy.value = true
    clearResult()
    try {
      outing.value = await previewInvite(config.public.apiBase, code.value)
    } catch (e) {
      error.value = e instanceof Error ? e.message : 'Unable to load invite.'
    } finally {
      busy.value = false
    }
  }

  return {
    code,
    busy,
    outing,
    error,
    clearResult,
    preview,
  }
})

if (import.meta.hot) {
  import.meta.hot.accept(acceptHMRUpdate(useInviteStore, import.meta.hot))
}
