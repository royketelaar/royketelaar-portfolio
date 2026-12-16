// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: '2025-12-10',
  devtools: { enabled: true },
  future: {
    compatibilityVersion: 5
  },
  nitro: {
    prerender: {
      // Pre-render the homepage
      routes: ['/'],
      // Then crawl all the links on the page
      crawlLinks: true,
      // Write /fy as fy.html (not fy/index.html), so Netlify serves /fy without a 301 to /fy/.
      autoSubfolderIndex: false
    }
  },

  hooks: {
    // The shooter game (three.js, ~150 KB gzip) only loads when someone spam-clicks; never prefetch it.
    'build:manifest': (manifest) => {
      for (const [key, entry] of Object.entries(manifest)) {
        if (key.startsWith('game/')) entry.prefetch = false
        entry.dynamicImports = entry.dynamicImports?.filter((d) => !d.startsWith('game/'))
      }
    }
  },

  modules: [
    '@nuxt/content',
    '@nuxt/eslint',
    '@nuxt/icon',
    '@nuxt/image',
    '@nuxtjs/tailwindcss',
    '@nuxt/hints',
    '@nuxtjs/i18n'
  ],

  i18n: {
    defaultLocale: 'nl',
    strategy: 'prefix_except_default',
    baseUrl: 'https://royketelaar.nl',
    locales: [
      { code: 'nl', language: 'nl-NL', name: 'Nederlands', file: 'nl.json' },
      { code: 'fy', language: 'fy-NL', name: 'Frysk', file: 'fy.json' },
      { code: 'en', language: 'en', name: 'English', file: 'en.json' }
    ],
    // The visitor picks the language; no redirect, no cookie (WCAG 3.2.5).
    detectBrowserLanguage: false
  },

  icon: {
    // Inline SVGs at build time; no icon requests at runtime.
    mode: 'svg',
    clientBundle: {
      scan: true
    }
  }
})
