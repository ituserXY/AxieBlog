import { ref } from 'vue'
import type { PostInfo } from '@axie/contracts'
export const base = (import.meta.env.VITE_API_BASE || 'http://127.0.0.1:3001').replace(/\/$/, '')
const prefix = 'axie:' + base + ':'
export const token = ref<string>(uni.getStorageSync(prefix + 'token') || '')
export const draftKey = (id: string) => prefix + 'draft:' + id
export function session(value: string) {
  token.value = value
  if (value) uni.setStorageSync(prefix + 'token', value)
  else uni.removeStorageSync(prefix + 'token')
}
export function clearDrafts() {
  for (const key of uni.getStorageInfoSync().keys)
    if (key.startsWith(draftKey(''))) uni.removeStorageSync(key)
}
export function key() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const n = Math.floor(Math.random() * 16)
    return (c === 'x' ? n : (n & 3) | 8).toString(16)
  })
}
export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message)
  }
}
function failure(status: number) {
  return new ApiError(
    status,
    (
      {
        0: '网络异常，请重试',
        400: '请检查输入内容和图片格式',
        401: '登录已失效，请重新登录',
        403: '请检查绑定码或先绑定微信',
        404: '内容不存在或已撤回',
        409: '版本或绑定状态已变化',
        413: '文件或正文过大',
        429: '操作频繁，请稍后重试',
        503: '服务暂不可用，请检查微信配置',
      } as Record<number, string>
    )[status] || '请求失败，请重试',
  )
}
function validate(status: number, used: string) {
  if (used && used !== token.value) throw failure(401)
  if (status === 401 && used) session('')
  if (status < 200 || status >= 300) throw failure(status)
}
export async function api<T>(
  path: string,
  method: 'GET' | 'POST' | 'PUT' = 'GET',
  data?: object,
  requestId = key(),
): Promise<T> {
  const used =
    path.startsWith('public/') || path === 'auth/wechat' || path === 'health/ready' ? '' : token.value
  const result = await uni
    .request({
      url: base + '/api/v1/' + path,
      method,
      data,
      timeout: 12000,
      header: {
        ...(used ? { Authorization: 'Bearer ' + used } : {}),
        ...(method === 'GET' ? {} : { 'Idempotency-Key': requestId }),
      },
    })
    .catch(() => {
      throw failure(0)
    })
  validate(result.statusCode, used)
  return result.data as T
}
export async function login(bindCode: string) {
  const wxCode = await uni.login({ provider: 'weixin' }).catch(() => {
    throw new Error('微信授权失败')
  })
  if (!wxCode.code) throw new Error('未获取到微信登录凭证')
  const data = await api<{ token: string }>('auth/wechat', 'POST', {
    code: wxCode.code,
    ...(bindCode ? { bindCode } : {}),
  })
  session(data.token)
}
export async function upload(filePath: string, requestId: string) {
  const used = token.value
  const r = await uni
    .uploadFile({
      url: base + '/api/v1/assets',
      name: 'file',
      filePath,
      timeout: 30000,
      header: { Authorization: 'Bearer ' + used, 'Idempotency-Key': requestId },
    })
    .catch(() => {
      throw failure(0)
    })
  validate(r.statusCode, used)
  return (JSON.parse(r.data) as { src: string }).src
}
export async function privatePhoto(src: string) {
  if (!/^\/api\/v1\/assets\/[a-f0-9-]{36}$/.test(src)) throw failure(400)
  const used = token.value
  const r = await uni
    .downloadFile({ url: base + src, header: { Authorization: 'Bearer ' + used } })
    .catch(() => {
      throw failure(0)
    })
  validate(r.statusCode, used)
  return r.tempFilePath
}
export function mine() {
  uni.switchTab({ url: '/pages/mine/index' })
}
export function library() {
  uni.navigateTo({ url: '/pages/library/index' })
}
export function openPost(slug: string) {
  uni.navigateTo({ url: '/pages/post/index?slug=' + encodeURIComponent(slug) })
}
export const selection = ref({ tag: '', category: '' })
export function browse(tag = '', category = '') {
  selection.value = { tag, category }
  uni.switchTab({ url: '/pages/articles/index' })
}
export type Page = { items: PostInfo[]; page: number; total: number }
export type Metadata = {
  id: string
  title: string
  revision: number
  favorite: boolean
  parentId: string | null
  updatedAt: string
}
