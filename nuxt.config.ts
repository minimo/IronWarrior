import process from 'node:process'
const devServerPort = Number(process.env.DEV_SERVER_PORT) || 3000
const siteUrl = process.env.NUXT_PUBLIC_SITE_URL || 'https://ironwarrior.teal-panda-1759.chatgpt.site'

export default defineNuxtConfig({
  compatibilityDate: '2026-09-09',
  ssr: false,
  devServer: { port: devServerPort },
  devtools: { enabled: false },
  css: ['~/assets/main.css'],
  app: { head: {
    title: 'IronWarrior | 1v1 Mech Combat',
    htmlAttrs: { lang: 'ja' },
    meta: [{ name: 'description', content: '重装甲機体を駆り、工業都市の決闘を制せ。NuxtとThree.jsによる1対1ロボットバトル。ゲームパッド対応。' }, { name: 'theme-color', content: '#0b1012' },
      { property: 'og:title', content: 'IronWarrior | 1v1 Mech Combat' },
      { property: 'og:description', content: '重装甲機体を駆り、工業都市の決闘を制せ。ゲームパッド対応1対1ロボットバトル。' },
      { property: 'og:type', content: 'website' },
      { property: 'og:image', content: `${siteUrl}/og.png` },
      { name: 'twitter:card', content: 'summary_large_image' },
      { name: 'twitter:title', content: 'IronWarrior | 1v1 Mech Combat' },
      { name: 'twitter:description', content: '重装甲機体を駆り、工業都市の決闘を制せ。ゲームパッド対応1対1ロボットバトル。' },
      { name: 'twitter:image', content: `${siteUrl}/og.png` }],
    link: [{ rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' }]
  } }
})
