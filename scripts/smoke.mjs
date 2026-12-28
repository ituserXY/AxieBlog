import { spawn } from 'node:child_process'
import { mkdtemp, readdir, rmdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { fixture, exercise } from './studio.mjs'

if (!process.env.DATABASE_URL) throw Error('Set DATABASE_URL and run pnpm db:migrate first')
const root = await mkdtemp(join(tmpdir(), 'axie-probes-'))
const children = []
const origin = port => 'http://127.0.0.1:' + port
const health = '/api/v1/health/ready'

async function serve(entry, port, extra, path) {
  const flags = port===18301 ? ['--import','./scripts/wechat-provider.fixture.mjs'] : []
  const child = spawn(process.execPath, [...flags,entry], {
    env: { ...process.env, HOST: '127.0.0.1', PORT: String(port), API_PORT: String(port),
      UPLOAD_ROOT: root, WECHAT_APP_ID:'', WECHAT_APP_SECRET:'', ...extra },
    stdio: 'inherit'
  })
  children.push(child)
  for (let i = 0; i < 100; i++) {
    if (child.exitCode !== null) throw Error(entry + ' exited')
    try { return await fetch(origin(port) + path, { signal: AbortSignal.timeout(6000) }) }
    catch { await delay(200) }
  }
  throw Error(entry + ' startup timed out')
}

let browser
const test = await fixture()
try {
  const api = 'apps/api/dist/main.js'
  for (const [port, extra, database, storage] of [
    [18301, { DATABASE_URL: test.database, SITE_URL: origin(18300),WECHAT_APP_ID:'wx-fixture', WECHAT_APP_SECRET:'only-in-tests' }, true, true],
    [18302, { DATABASE_URL: test.database, UPLOAD_ROOT: 'package.json' }, true, false],
    [18303, { DATABASE_URL: 'postgresql://test:test@127.0.0.1:1/unavailable?connect_timeout=1' }, false, true]
  ]) {
    const response = await serve(api, port, extra, health)
    const ok = database && storage
    assert.equal(response.status, ok ? 200 : 503)
    assert.deepEqual(await response.json(), {
      status: ok ? 'ready' : 'unavailable', checks: { database, storage }
    })
  }
  const response = await serve('apps/web/.output/server/index.mjs', 18300,
    { NUXT_API_BASE: origin(18301) }, '/preview')
  assert.equal(response.status, 200)
  assert.match(await response.text(), /数据库与文件存储已就绪/)
  browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL ||
    (process.platform === 'win32' ? 'msedge' : 'chrome') })
  const page = await browser.newPage({ viewport: { width: 375, height: 812 } })
  await page.goto(origin(18300) + '/preview')
  const editor = page.getByRole('textbox')
  await editor.fill('AxieBlog 编辑验证')
  assert.equal(await editor.innerText(), 'AxieBlog 编辑验证')
  await Promise.all([page.waitForResponse(r => r.url().endsWith(health) && r.ok()),
    page.getByRole('button', { name: '重新检测' }).click()])
  assert.deepEqual(await readdir(root), [])
  console.log('PASS readiness, SSR, editor and refresh')
  await exercise(browser, origin(18300))
} finally {
  await browser?.close()
  for (const child of children) child.kill()
  await test.cleanup(root)
  await rmdir(root)
}
