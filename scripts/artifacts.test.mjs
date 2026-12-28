import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

test('WeChat build contains a working page entry and health request', () => {
  const base = 'apps/mini/dist/build/mp-weixin/'
  const read = path => readFileSync(base + path, 'utf8')
  const [page] = JSON.parse(read('app.json')).pages
  assert.equal(page, 'pages/index/index')
  assert.match(read(page + '.js'), /api\/v1\/health\/ready/)
  assert.match(read(page + '.wxml'), /AxieBlog/)
})
