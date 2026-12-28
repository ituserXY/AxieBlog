import { createRequire } from 'node:module'
import { randomUUID } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'
import { exercisePublication } from './publication.mjs'
import { exerciseMini } from './wechat.mjs'
import { unlink } from 'node:fs/promises'
import { join } from 'node:path'

const require = createRequire(new URL('../apps/api/package.json', import.meta.url))
const { PrismaClient } = require('@prisma/client')
const { hash } = require('@node-rs/argon2')
const schema = 'test_' + randomUUID().replaceAll('-', '')
const password = randomUUID()
export async function fixture() {
  const url = new URL(process.env.DATABASE_URL)
  url.searchParams.set('schema', schema)
  const database = url.toString()
  execFileSync(process.execPath, [process.env.npm_execpath, 'exec', 'prisma', 'migrate', 'deploy'], {
    cwd: 'apps/api',
    env: { ...process.env, DATABASE_URL: database },
    stdio: 'inherit',
  })
  const db = new PrismaClient({ datasourceUrl: database })
  await db.user.create({ data: { login: 'owner', passwordHash: await hash(password) } })
  return {
    database,
    async cleanup(root) {
      try {
        for (const { id } of await db.asset.findMany()) await unlink(join(root, id))
        await db.$executeRawUnsafe('DROP SCHEMA "' + schema + '" CASCADE')
      } finally {
        await db.$disconnect()
      }
    },
  }
}

export async function exercise(browser, origin) {
  const url = origin + '/api/v1/'
  const headers = { Origin: origin, 'X-Axie': 'studio' }
  const first = await browser.newPage()
  first.setDefaultTimeout(8000)
  first.on('pageerror', (e) => console.error(e.message))
  const anon = await browser.newContext()
  assert.equal((await anon.request.get(url + 'notes')).status(), 401)
  assert.equal((await anon.request.post(url + 'auth/login', { data: {} })).status(), 403)
  assert.equal((await anon.request.post(url + 'auth/login', {
    headers, data: { login: 'owner', password: 'incorrect' }
  })).status(), 401)
  await first.goto(origin + '/studio')
  await first.getByPlaceholder('请输入账号').waitFor()
  if (process.env.AXIE_PREVIEWS)
    await first.screenshot({ path: join(process.env.AXIE_PREVIEWS, 'login.png') })
  await first.getByPlaceholder('请输入账号').fill('owner')
  await first.getByPlaceholder('请输入密码').fill(password)
  await first.getByRole('button', { name: '登录' }).click()
  await first.getByRole('button', { name: '新建笔记' }).first().click()
  const title = first.getByLabel('笔记标题')
  await title.fill('工作记录')
  const editor = first.getByLabel('笔记正文')
  await editor.fill('私人测试')
  await first.getByText('已保存', { exact: true }).waitFor()
  await first.reload()
  await editor.waitFor()
  assert.equal(await editor.innerText(), '私人测试')
  assert.equal(await title.inputValue(), '工作记录')
  if (process.env.AXIE_PREVIEWS)
    await first.screenshot({ path: join(process.env.AXIE_PREVIEWS, 'studio.png') })
  const request = first.request
  const notes = async () => (await request.get(url + 'notes')).json()
  const [note] = await notes()
  const path = url + 'notes/' + note.id
  const write = (path, method, data, key = randomUUID()) =>
    request.fetch(path, { method, data, headers: { ...headers, 'Idempotency-Key': key } })
  const version = (await (await request.get(path + '/versions')).json())[0]
  assert.equal(version.revision, 1)
  const second = await browser.newPage({ viewport: { width: 375, height: 812 } })
  second.setDefaultTimeout(8000)
  await second.goto(origin + '/studio')
  await second.getByPlaceholder('请输入账号').fill('owner')
  await second.getByPlaceholder('请输入密码').fill(password)
  await second.getByRole('button', { name: '登录' }).click()
  const other = second.getByLabel('笔记正文')
  await other.waitFor()
  assert.equal(await second.evaluate(() => document.body.scrollWidth <= innerWidth), true)
  await editor.fill('先提交')
  await first.getByText('已保存', { exact: true }).waitFor()
  await other.fill('后提交')
  await second.getByText('存在冲突', { exact: true }).waitFor()
  await second.getByText('另存副本').click()
  await second.getByTitle('移入回收站').waitFor()
  await second.waitForFunction(() => document.querySelector('.title')?.value.includes('副本'))
  assert.equal(await other.innerText(), '后提交')
  assert.equal((await (await request.get(path)).json()).doc.content[0].content[0].text, '先提交')
  const file = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=',
    'base64',
  )
  await first
    .locator('input[type=file]')
    .setInputFiles({ name: 'demo.png', mimeType: 'image/png', buffer: file })
  const img = editor.locator('img')
  await img.waitFor()
  const src = origin + (await img.getAttribute('src'))
  assert.equal((await request.get(src)).status(), 200)
  assert.equal((await anon.request.get(src)).status(), 401)
  await first.getByText('已保存', { exact: true }).waitFor()
  const current = await (await request.get(path)).json()
  assert.match(JSON.stringify(current.doc), /assets/)
  assert.equal(
    (await write(path + '/versions/1/restore', 'POST', { baseRevision: current.revision })).status(),
    201,
  )
  const restored = await (await request.get(path)).json()
  assert.equal(restored.title, '')
  assert.equal(restored.revision, current.revision + 1)
  const key = randomUUID()
  const add = () => write(url + 'notes', 'POST', { parentId: note.id, title: '子页面' }, key)
  const child = await (await add()).json()
  assert.equal((await (await add()).json()).id, child.id)
  assert.equal((await write(path + '/move', 'PATCH', { parentId: child.id })).status(), 400)
  assert.equal((await write(path + '/favorite', 'PATCH', { favorite: true })).status(), 200)
  assert.equal((await (await write(path, 'DELETE')).json()).count, 2)
  assert.equal((await request.get(path)).status(), 404)
  assert.equal((await (await write(path + '/restore', 'POST')).json()).count, 2)
  assert.equal((await request.get(path)).status(), 200)
  // The next save discovers a revoked cookie. Re-authentication must recover this tab's draft.
  await second.context().clearCookies()
  await other.fill('会话恢复')
  await second.getByPlaceholder('请输入账号').fill('owner')
  await second.getByPlaceholder('请输入密码').fill(password)
  await second.getByRole('button', { name: '登录' }).click()
  await second.getByText('已保存', { exact: true }).waitFor()
  await second.reload()
  assert.equal(await other.innerText(), '会话恢复')
  await second.context().setOffline(true)
  await other.fill('断网草稿')
  await second.getByText('保存失败', { exact: true }).waitFor()
  await second.context().setOffline(false)
  await second.getByText('已保存', { exact: true }).waitFor()
  await second.reload()
  assert.equal(await other.innerText(), '断网草稿')
  await second.getByTitle('添加子文档').click()
  await second.waitForFunction(() => document.querySelector('.title')?.value === '')
  await other.press('Control+z')
  assert.equal((await other.innerText()).trim(), '')
  await second.getByTitle('插入表格').click()
  await other.locator('table').waitFor()
  await second.getByText('已保存', { exact: true }).waitFor()
  await second.reload()
  await other.locator('table').waitFor()
  await exercisePublication({ first, anon, write, url, origin, src, parent:note.id })
  await exerciseMini({first,password,write,url,src})
  await first.getByText(/退出登录/).click()
  await first.getByPlaceholder('请输入密码').waitFor()
  assert.equal((await request.get(src)).status(), 401)
  console.log('PASS owner login, autosave, conflicts, private images, history, tree, trash and logout')
}
