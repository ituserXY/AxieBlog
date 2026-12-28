import { execFileSync } from 'node:child_process'
import { readFile, writeFile } from 'node:fs/promises'

const { WECHAT_APP_ID: appid, VITE_API_BASE: site } = process.env
if (!/^wx[a-f0-9]{16}$/i.test(appid || '')) throw Error('请在根目录 .env 设置 WECHAT_APP_ID')
if (!site || !site.startsWith('https://') || new URL(site).origin !== site.replace(/\/$/, ''))
  throw Error('VITE_API_BASE 需为公开 HTTPS 来源，不能包含路径、参数或凭证')
const env = { ...process.env }
for (const k of ['WECHAT_APP_SECRET', 'DATABASE_URL', 'POSTGRES_PASSWORD']) delete env[k]
execFileSync(process.execPath, [process.env.npm_execpath, '--filter', '@axie/mini', 'build'], {
  env,
  stdio: 'inherit',
})
const path = 'apps/mini/dist/build/mp-weixin/project.config.json'
const config = JSON.parse(await readFile(path, 'utf8'))
config.appid = appid
config.setting.urlCheck = true
await writeFile(path, JSON.stringify(config, null, 2) + '\n')
console.log('微信工程已生成：apps/mini/dist/build/mp-weixin')
