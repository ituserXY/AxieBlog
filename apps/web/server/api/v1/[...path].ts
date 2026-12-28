export default defineEventHandler((event) => {
  const path = getRequestURL(event).pathname
  if (!/^\/api\/v1\/(auth|notes|assets|public|posts)(\/[\w-]+)*$/.test(path)) throw createError({ statusCode: 404 })
  return proxyRequest(event, useRuntimeConfig(event).apiBase + path + getRequestURL(event).search)
})
