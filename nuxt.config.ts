// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  ssr: false,
  devtools: { enabled: false },
  modules: [
    '@nuxt/scripts',
    '@nuxtjs/tailwindcss',
    '@nuxt/icon',
    '@nuxtjs/google-fonts',
    'nuxt-anchorscroll',
  ],
  typescript: {
    tsConfig: {
      compilerOptions: {
        types: ['@types/youtube'],
      },
    },
  },
  googleFonts: {
    families: {
      'Noto+Sans+JP': '200..700', // もしくはtrueを設定する
    },
  },
  app: {
    head: {
      title: 'ののちのお歌プレーヤー',
      meta: [
        { charset: 'utf-8' },
        { property: 'og:type', content: 'website' },
        { property: 'og:site_name', content: 'ののちのお歌プレーヤー' },
        { name: 'theme-color', content: '#ffffff' },
        { name: 'mobile-web-app-capable', content: 'yes' },
        { name: 'apple-mobile-web-app-capable', content: 'yes' },
      ],

      htmlAttrs: { lang: 'ja' },
      script: [{ src: 'https://www.youtube.com/iframe_api' }],
      link: [
        {
          rel: 'stylesheet',
          href: 'https://fonts.googleapis.com/icon?family=Material+Icons',
        },
        {
          rel: 'icon',
          href: '/favicon.png',
        },
        { rel: 'manifest', href: '/manifest.webmanifest' },
      ],
    },
  },
})
