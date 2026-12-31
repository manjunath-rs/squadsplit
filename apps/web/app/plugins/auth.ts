export default defineNuxtPlugin(async () => {
  const { ready, fetch } = useUserSession()
  if (!ready.value) {
    await fetch()
  }
})
