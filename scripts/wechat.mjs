import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
const { encode, decode } = require('../apps/mini/dist/build/mp-weixin/blocks.js')

export async function exerciseMini({ first, password, write, url, src }) {
  const api = 'http://127.0.0.1:18301/api/v1/'
  const login = (code, bindCode) =>
    fetch(api + 'auth/wechat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code, bindCode }),
    })
  assert.equal((await login('stranger-0')).status, 403)
  assert.equal((await login('invalid')).status, 401)
  assert.equal((await write(url + 'auth/bind-codes', 'POST', { password: 'incorrect' })).status(), 403)
  await first.getByRole('button', { name: '微信小程序' }).click()
  await first.getByPlaceholder('站主密码').fill(password)
  await first.getByText('生成绑定码').click()
  const code = await first
    .locator('output')
    .filter({ hasText: /^[A-F0-9]{12}$/ })
    .innerText()
  assert.match(code, /^[A-F0-9]{12}$/)
  const wrong = (code[0] === '0' ? '1' : '0') + code.slice(1)
  assert.equal((await login('wx-1', wrong)).status, 403)
  const response = await login('wx-2', code)
  assert.equal(response.status, 201)
  const session = await response.json()
  assert.deepEqual(Object.keys(session).sort(), ['expires', 'token'])
  assert.equal((await login('stranger-2', code)).status, 409)
  assert.equal((await login('stranger-3')).status, 403)
  await first.keyboard.press('Escape')
  let token = session.token
  const request = (path, method = 'GET', body, id = randomUUID()) =>
    fetch(api + path, {
      method,
      headers: {
        Authorization: 'Bearer ' + token,
        'Content-Type': 'application/json',
        'Idempotency-Key': id,
      },
      body: JSON.stringify(body),
    })
  assert.equal((await request('auth/me')).status, 200)
  assert.equal((await fetch(api + 'notes', { headers: { cookie: 'axie=' + token } })).status, 401)
  assert.equal(
    (
      await fetch('http://127.0.0.1:18302/api/v1/auth/wechat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{"code":"unused"}',
      })
    ).status,
    503,
  )
  const raw = await request('assets/' + src.split('/').pop())
  assert.equal(raw.status, 200)
  const form = new FormData()
  form.append('file', await raw.blob(), 'test.webp')
  const uploaded = await fetch(api + 'assets', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + token, 'Idempotency-Key': randomUUID() },
    body: form,
  })
  assert.equal(uploaded.status, 201)
  const blocks = [
    { type: 'text', value: '速记内容' },
    { type: 'todo', value: '复核', checked: true },
    { type: 'image', value: (await uploaded.json()).src },
  ]
  const doc = encode(blocks)
  assert.deepEqual(decode(doc), blocks)
  const key = randomUUID()
  const create = () => request('notes', 'POST', { title: '来自小程序', doc }, key)
  const row = await (await create()).json()
  assert.ok(row.id)
  assert.equal((await (await create()).json()).id, row.id)
  const path = 'notes/' + row.id
  const webRead = async () => (await first.request.get(url + path)).json()
  const web = await webRead()
  assert.deepEqual(web.doc, doc)
  assert.equal(web.editable, true)
  assert.equal((await request(path + '/favorite', 'POST', { favorite: true })).status, 201)
  assert.equal((await webRead()).favorite, true)
  for (const [addr, method] of [
    [path + '/publish', 'POST'],
    [path + '/preview', 'POST'],
    [path, 'DELETE'],
    ['auth/bind-codes', 'POST'],
    ['posts/' + row.id + '/withdraw', 'POST'],
    [path + '/versions', 'GET'],
  ]) {
    assert.equal((await request(addr, method)).status, 403, addr)
  }
  const ok = await request(path, 'PUT', { baseRevision: 1, title: '移动修改', doc })
  assert.equal(ok.status, 200)
  const table = {
    type: 'table',
    content: [
      {
        type: 'tableRow',
        content: [
          {
            type: 'tableCell',
            content: [{ type: 'paragraph', content: [{ type: 'text', text: '原始表格' }] }],
          },
        ],
      },
    ],
  }
  const complex = { type: 'doc', content: [...doc.content, table] }
  assert.equal(
    (await write(url + path, 'PUT', { baseRevision: 2, title: '表格', doc: complex })).status(),
    200,
  )
  assert.equal((await (await request(path)).json()).editable, false)
  assert.equal((await request(path, 'PUT', { baseRevision: 3, title: '不允许覆盖', doc })).status, 409)
  assert.equal((await request(path + '/append', 'POST', { baseRevision: 2, doc })).status, 409)
  const appendKey = randomUUID()
  const append = () => request(path + '/append', 'POST', { baseRevision: 3, doc }, appendKey)
  assert.equal((await append()).status, 201)
  assert.equal((await append()).status, 201)
  const after = await webRead()
  assert.equal(after.revision, 4)
  assert.deepEqual(after.doc.content, [...complex.content, ...doc.content])
  assert.equal((await request('auth/logout', 'POST')).status, 201)
  assert.equal((await request(path)).status, 401)
  token = (await (await login('wx-3')).json()).token
  assert.equal((await request(path)).status, 200)
  await first.getByRole('button', { name: '微信小程序' }).click()
  await first.getByPlaceholder('站主密码').fill(password)
  first.once('dialog', (d) => d.accept())
  await first.getByText('解除绑定', { exact: true }).click()
  await first.getByText('已解除绑定', { exact: true }).waitFor()
  await first.keyboard.press('Escape')
  assert.equal((await request(path)).status, 401)
  assert.equal((await login('wx-4')).status, 403)
  assert.equal((await login('wx-5', code)).status, 403)
  console.log(
    'PASS WeChat provider fixture, binding, web/mini roundtrip, protected images, append and revocation',
  )
}
