export default defineEventHandler(event =>
  proxyRequest(event, useRuntimeConfig(event).apiBase + '/api/v1/health/ready')
)
