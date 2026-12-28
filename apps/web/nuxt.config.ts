export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  devtools: { enabled: false },
  app: { head: { title: 'AxieBlog', htmlAttrs: { lang: 'zh-CN' } } },
  routeRules: {
    '/p/**': { headers: { 'cache-control': 'no-store' } },
    '/studio': { headers: { 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } },
    '/preview': { headers: { 'x-robots-tag': 'noindex' } },
  },
  runtimeConfig: { apiBase: 'http://127.0.0.1:' + (process.env.API_PORT || '3001') }
})
