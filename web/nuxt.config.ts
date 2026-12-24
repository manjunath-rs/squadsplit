import tailwindcss from '@tailwindcss/vite'

const sharedDir = decodeURIComponent(
  new URL('../shared', import.meta.url).pathname,
).replace(/^\/([A-Za-z]:)/, '$1')

export default defineNuxtConfig({
  compatibilityDate: '2026-01-01',
  devtools: { enabled: false },
  telemetry: false,
  app: {
    head: {
      title: 'SquadSplit — Dinners, Trips & Smart Bill Splitting',
      link: [
        { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg?v=2' },
      ],
    },
  },
  routeRules: {
    '/**': {
      headers: {
        'Permissions-Policy': 'unload=*',
      },
    },
  },
  modules: [
    '@nuxtjs/color-mode',
    '@pinia/nuxt',
  ],
  colorMode: {
    classSuffix: '',
    preference: 'light',
    fallback: 'light',
  },
  components: [
    {
      path: '~/components/ui',
      extensions: ['.vue'],
      pathPrefix: false,
    },
    {
      path: '~/components',
      ignore: ['ui/**'],
    },
  ],
  vite: {
    plugins: [tailwindcss()],
  },
  css: ['~/assets/css/main.css'],
  alias: {
    '@shared': sharedDir,
  },
  runtimeConfig: {
    public: {
      apiBase: 'http://localhost:4000/api',
      googleAuthEnabled:
        process.env.NUXT_PUBLIC_GOOGLE_AUTH_ENABLED === 'true' ||
        process.env.NUXT_PUBLIC_GOOGLE_AUTH_ENABLED === '1',
    },
  },
})
