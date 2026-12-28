import assert from 'node:assert/strict'
import { join } from 'node:path'

export async function exercisePublication({ first, anon, write, url, origin, src, parent }) {
  const title = '山林漫步：从记录到分享'
  const secret = '未发布的草稿标记791'
  const slug = 'woodland-notes'
  const image = src.slice(origin.length)
  const doc = {
    type: 'doc',
    content: [
      { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: '清晨的山径' }] },
      {
        type: 'paragraph',
        content: [
          {
            type: 'text',
            text: '沿着山间小径慢慢走，松针上还挂着晨露。把今天看到的景色写下来。',
            marks: [{ type: 'link', attrs: { href: origin + '/studio?note=' + parent } }],
          },
        ],
      },
      { type: 'image', attrs: { src: image, title: secret } },
    ],
  }
  const create = await write(url + 'notes', 'POST', { title, doc, parentId: parent })
  assert.equal(create.status(), 201)
  const note = await create.json()
  const path = url + 'notes/' + note.id
  const publicUrl = url + 'public/posts/' + slug
  const get = async (path) => (await anon.request.get(path)).json()
  const visitor = await anon.newPage()
  visitor.setDefaultTimeout(7000)
  visitor.on('pageerror', (e) => console.error(e.message))
  await first.reload()
  await first.getByText(title, { exact: true }).first().click()
  await first.getByRole('button', { name: '发布', exact: true }).click()
  await first.getByLabel(/永久链接/).fill(slug)
  await first.getByLabel('分类', { exact: true }).fill('生活')
  await first.getByPlaceholder('用逗号分隔，最多 8 个').fill('山野，随笔')
  await first.getByText('首页置顶', { exact: false }).check()
  await first.getByText('生成预览').click()
  const publish = first.getByRole('button', { name: '确认发布' })
  await publish.waitFor()
  assert.equal(await publish.isDisabled(), true)
  assert.equal((await anon.request.get(publicUrl)).status(), 404)
  await first.getByLabel('允许公开图片 1').check()
  await publish.click()
  await first.getByRole('button', { name: '发布管理' }).waitFor()
  assert.equal((await write(url + 'notes/' + parent, 'DELETE')).status(), 409)
  const article = await get(publicUrl)
  assert.equal(article.title, title)
  assert.deepEqual(article.tags, ['山野', '随笔'])
  assert.equal(article.pinned, true)
  const photo = origin + article.body.content[2].src
  assert.equal((await anon.request.get(photo)).status(), 200)
  assert.equal((await anon.request.get(src)).status(), 401)
  const config = {
    slug,
    category: '生活',
    tags: article.tags,
    pinned: true,
    summary: '',
    baseRevision: 1,
    generation: 1,
  }
  const preview = await (await write(path + '/preview', 'POST', config)).json()
  assert.equal(
    (await write(path + '/publish', 'POST', { ...config, token: preview.token, approved: [] })).status(),
    400,
  )
  assert.equal((await write(path, 'PUT', { baseRevision: 1, title: secret, doc })).status(), 200)
  assert.equal(
    (await write(path + '/publish', 'POST', { ...config, token: preview.token, approved: [image] })).status(),
    409,
  )
  assert.equal((await get(url + 'public/posts?q=' + encodeURIComponent(secret))).total, 0)
  assert.equal((await get(url + 'public/posts?q=' + encodeURIComponent('松针'))).total, 1)
  assert.equal((await get(url + 'public/posts?tag=' + encodeURIComponent('生活'))).total, 0)
  assert.equal((await get(url + 'public/posts?category=' + encodeURIComponent('随笔'))).total, 0)
  for (const route of [
    '/',
    '/archive',
    '/tags/随笔',
    '/category/生活',
    '/search?q=松针',
    '/p/' + slug,
    '/sitemap.xml',
    '/api/v1/public/posts/' + slug,
  ]) {
    const res = await anon.request.get(origin + route)
    assert.equal(res.status(), 200, route)
    const html = await res.text()
    assert.ok(html.includes(slug), route)
    for (const privateValue of [secret, parent, note.id, image])
      assert.ok(!html.includes(privateValue), route + ' leaked ' + privateValue)
  }
  for (const width of [375, 768, 1440]) {
    await visitor.setViewportSize({ width, height: 900 })
    await visitor.goto(origin)
    await visitor.getByText(title, { exact: true }).first().waitFor()
    assert.ok(await visitor.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    if (process.env.AXIE_PREVIEWS)
      await visitor.screenshot({ path: join(process.env.AXIE_PREVIEWS, 'blog-' + width + '.png') })
  }
  await visitor.getByText(title, { exact: true }).first().click()
  await visitor.getByRole('heading', { name: '清晨的山径' }).waitFor()
  await visitor.getByRole('button', { name: '深色模式' }).click()
  await visitor.reload()
  await visitor.locator('.journal.night').waitFor()
  await visitor.getByRole('button', { name: '浅色模式' }).click()
  if (process.env.AXIE_PREVIEWS)
    await visitor.screenshot({ path: join(process.env.AXIE_PREVIEWS, 'article.png') })
  const update = await write(path, 'PUT', { baseRevision: 2, title: '更新后的文章', doc })
  assert.equal(update.status(), 200)
  config.baseRevision = 3
  const next = await (await write(path + '/preview', 'POST', config)).json()
  assert.equal(
    (await write(path + '/publish', 'POST', { ...config, token: next.token, approved: [image] })).status(),
    201,
  )
  const updated = await get(publicUrl)
  assert.equal(updated.title, '更新后的文章')
  assert.equal(article.publishedAt, updated.publishedAt)
  assert.equal((await anon.request.get(photo)).status(), 404)
  const updatedPhoto = origin + updated.body.content[2].src
  assert.equal((await anon.request.get(updatedPhoto)).status(), 200)
  await first.reload()
  await first.getByText('发布管理', { exact: true }).click()
  first.once('dialog', (d) => d.accept())
  await first.getByText('撤回文章').click()
  await first.getByRole('button', { name: '发布', exact: true }).waitFor()
  for (const link of [publicUrl, updatedPhoto, origin + '/p/' + slug])
    assert.equal((await anon.request.get(link)).status(), 404, link)
  assert.equal((await get(url + 'public/posts')).total, 0)
  assert.ok(!(await (await anon.request.get(origin + '/sitemap.xml')).text()).includes(slug))
  assert.equal((await first.request.get(src)).status(), 200)
  assert.equal((await first.request.get(path)).status(), 200)
  for (let i = 1; i <= 13; i++) {
    const entry = await (
      await write(url + 'notes', 'POST', {
        title: '归档 ' + i,
        doc: {
          type: 'doc',
          content: [{ type: 'paragraph', content: [{ type: 'text', text: '第 ' + i + ' 篇' }] }],
        },
      })
    ).json()
    const addr = url + 'notes/' + entry.id
    const settings = { ...config, baseRevision: 1, generation: 0, slug: 'archive-' + i, pinned: i === 1 }
    const info = await (await write(addr + '/preview', 'POST', settings)).json()
    assert.equal(
      (await write(addr + '/publish', 'POST', { ...settings, token: info.token, approved: [] })).status(),
      201,
    )
  }
  const batch = await get(url + 'public/posts')
  assert.equal(batch.items.length, 12)
  assert.equal(batch.items[0].slug, 'archive-1')
  assert.equal((await get(url + 'public/posts?page=2')).items.length, 1)
  assert.equal((await get(url + 'public/posts/archive-2')).previous.slug, 'archive-1')
  console.log(
    'PASS publication, asset consent, private edit isolation, SSR, search, sitemap, update and withdrawal',
  )
}
