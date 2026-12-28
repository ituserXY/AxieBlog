export default defineEventHandler(async (event) => {
  const rows = await $fetch<{ slug: string; updatedAt: string }[]>(
    useRuntimeConfig(event).apiBase + '/api/v1/public/archive',
  )
  const site = new URL(process.env.SITE_URL || 'http://localhost:3000').origin
  setHeader(event, 'Content-Type', 'application/xml; charset=utf-8')
  setHeader(event, 'Cache-Control', 'no-store')
  return (
    '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
    ['/', '/archive', '/about'].map((path) => '<url><loc>' + site + path + '</loc></url>').join('') +
    rows
      .map((p) => '<url><loc>' + site + '/p/' + p.slug + '</loc><lastmod>' + p.updatedAt + '</lastmod></url>')
      .join('') +
    '</urlset>'
  )
})
