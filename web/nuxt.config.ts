import tailwindcss from '@tailwindcss/vite'

const sharedDir = decodeURIComponent(
  new URL('../shared', import.meta.url).pathname,
).replace(/^\/([A-Za-z]:)/, '$1')

export default defineNuxtConfig({
  compatibilityDate: '2026-01-01',
  modules: ['@pinia/nuxt'],
  css: ['~/assets/css/main.css'],
  vite: {
    plugins: [tailwindcss()],
  },
  alias: {
    '@shared': sharedDir,
  },
  runtimeConfig: { public: { apiBase: 'http://localhost:4000/api' } },
  app: { head: { title: 'SquadSplit | Preview an outing' } },
})
