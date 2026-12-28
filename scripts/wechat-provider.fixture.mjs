// Test process only. Never loaded by the application entry point.
import assert from 'node:assert/strict'
const seen = new Set()
globalThis.fetch = async (input) => {
  const url = new URL(input)
  assert.equal(url.origin + url.pathname, 'https://api.weixin.qq.com/sns/jscode2session')
  assert.equal(url.searchParams.get('appid'), 'wx-fixture')
  assert.equal(url.searchParams.get('secret'), 'only-in-tests')
  assert.equal(url.searchParams.get('grant_type'), 'authorization_code')
  const code = url.searchParams.get('js_code')
  if (!code || seen.has(code) || code === 'invalid') return Response.json({ errcode: 40029 })
  seen.add(code)
  return Response.json({ openid: code.split('-')[0], session_key: 'must-not-return' })
}
