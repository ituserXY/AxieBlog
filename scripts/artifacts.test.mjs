import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

test('WeChat build contains all seven pages and no server credentials', () => {
  const base = 'apps/mini/dist/build/mp-weixin/'
  const read = (path) => readFileSync(base + path, 'utf8')
  const { pages, tabBar } = JSON.parse(read('app.json'))
  const [page] = pages
  assert.equal(page, 'pages/index/index')
  assert.equal(tabBar.list.length, 4)
  for (const name of ['index', 'articles', 'post', 'mine', 'library', 'quick', 'edit']) {
    assert.ok(pages.includes('pages/' + name + '/index'))
    assert.ok(read('pages/' + name + '/index.wxml').length)
  }
  assert.match(read('pages/mine/index.js'), /health\/ready/)
  assert.match(read('components/Notebook.wxml'), /追加记录/)
  assert.match(read('api.js'), /auth\/wechat/)
  assert.doesNotMatch(read('api.js'), /WECHAT_APP_SECRET|session_key|jscode2session/)
  assert.match(read(page + '.json'), /AxieBlog/)
})
