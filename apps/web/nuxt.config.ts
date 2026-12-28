export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  devtools: { enabled: false },
  app: { head: { title: 'AxieBlog · 工作台预览', htmlAttrs: { lang: 'zh-CN' } } },
  runtimeConfig: { apiBase: 'http://127.0.0.1:' + (process.env.API_PORT || '3001') }
})
