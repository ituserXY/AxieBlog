import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'

// Run the compiled mini client with a deterministic uni runtime. No live WeChat calls.
test('mini client separates public requests, authenticated calls, drafts and expired sessions', async () => {
  const calls = []
  const store = new Map()
  const uni = {
    getStorageSync: (key) => store.get(key),
    setStorageSync: (key, data) => store.set(key, data),
    removeStorageSync: (key) => store.delete(key),
    getStorageInfoSync: () => ({ keys: [...store.keys()] }),
    login: async () => ({ code: 'one-use' }),
    request: async (opts) => {
      calls.push(opts)
      if (opts.url.endsWith('auth/wechat')) return { statusCode: 201, data: { token: 'test-session' } }
      if (opts.url.endsWith('/notes/expired')) return { statusCode: 401 }
      return { statusCode: 200, data: [] }
    },
  }
  const client = {}
  runInNewContext(readFileSync('apps/mini/dist/build/mp-weixin/api.js', 'utf8'), {
    require: () => ({ ref: (value) => ({ value }), index: uni }),
    exports: client,
  })
  await client.login('example')
  assert.equal(calls[0].data.code, 'one-use')
  assert.equal(calls[0].header.Authorization, undefined)
  await client.api('public/posts')
  assert.equal(calls[1].header.Authorization, undefined)
  await client.api('notes', 'POST', {}, 'retry-id')
  assert.equal(calls[2].header.Authorization, 'Bearer test-session')
  assert.equal(calls[2].header['Idempotency-Key'], 'retry-id')
  await assert.rejects(client.api('notes/expired'), (e) => e.status === 401)
  assert.equal(client.token.value, '')
  store.set(client.draftKey('new'), { title: 'draft' })
  store.set('unrelated', 'keep')
  client.clearDrafts()
  assert.deepEqual([...store.keys()], ['unrelated'])
})
