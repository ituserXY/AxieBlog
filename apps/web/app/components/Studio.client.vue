<script setup lang="ts">
import { useEditor, EditorContent } from '@tiptap/vue-3'
import StarterKit from '@tiptap/starter-kit'
import Image from '@tiptap/extension-image'
import { TaskItem, TaskList } from '@tiptap/extension-list'
import { TableKit } from '@tiptap/extension-table'
import type { JSONContent } from '@tiptap/core'
import { EditorState } from '@tiptap/pm/state'
import {
  NotebookPen,
  BookOpen,
  LogOut,
  Menu,
  Plus,
  Search,
  Star,
  Trash2,
  FileText,
  FolderInput,
  History,
  Undo2,
  Redo2,
  Heading2,
  Bold,
  Italic,
  List,
  ListChecks,
  Quote,
  Code2,
  ImagePlus,
  Table2,
  RotateCcw,
  LockKeyhole,
  ArrowRight,
  X,
  Clock3,
  ChevronRight,
  CloudCheck,
  Save,
  Globe,
  Smartphone,
} from 'lucide-vue-next'
import './studio.css'

type Row = {
  post: import('@axie/contracts').Publication | null
  id: string
  title: string
  favorite: boolean
  deletedAt: string | null
  parentId: string | null
  revision: number
  updatedAt: string
}
type Note = Row & { doc: JSONContent }
type Version = { revision: number; title: string; createdAt: string }
const account = ref(''),
  password = ref(''),
  user = ref(''),
  ready = ref(false)
const error = ref(''),
  pending = ref(false),
  drawer = ref(false),
  panel = ref('')
const rows = ref<Row[]>([]),
  current = ref<Note>(),
  versions = ref<Version[]>([])
const filter = ref('目录'),
  search = ref(''),
  target = ref('')
const dirty = ref(false),
  saving = ref(false),
  conflict = ref(false),
  failed = ref(false)
const upload = ref<HTMLInputElement>()
const status = computed(() =>
  conflict.value
    ? '存在冲突'
    : failed.value
      ? '保存失败'
      : saving.value
        ? '保存中'
        : dirty.value
          ? '待保存'
          : '已保存',
)
const active = computed(() => rows.value.filter((n) => !n.deletedAt))
const children = (id: string | null) => active.value.filter((n) => n.parentId === id)
function branch(id: string | null, level = 0): (Row & { level: number })[] {
  return children(id).flatMap((n) => [{ ...n, level }, ...branch(n.id, level + 1)])
}
const shown = computed(() => {
  const term = search.value.trim().toLowerCase()
  if (filter.value === '目录' && !term) return branch(null)
  return rows.value
    .filter(
      (n) =>
        (filter.value === '回收站' ? n.deletedAt : !n.deletedAt) &&
        (filter.value !== '收藏' || n.favorite) &&
        (filter.value !== '已发布' || n.post?.live) &&
        (n.title || '无标题').toLowerCase().includes(term),
    )
    .map((n) => ({ ...n, level: 0 }))
})
const parents = computed(() => {
  const excluded = new Set([current.value?.id, ...branch(current.value?.id ?? null).map((n) => n.id)])
  return branch(null).filter((n) => !excluded.has(n.id))
})
const date = (v: string) =>
  new Date(v).toLocaleString('zh-CN', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
const editor = useEditor({
  extensions: [
    StarterKit.configure({ heading: { levels: [1, 2, 3] }, link: { openOnClick: false, autolink: false } }),
    Image,
    TaskList,
    TaskItem,
    TableKit,
  ],
  editorProps: {
    attributes: { 'aria-label': '笔记正文', role: 'textbox' },
    handlePaste(_view, event) {
      const file = event.clipboardData?.files[0]
      if (file) {
        void image(file)
        return true
      }
      return false
    },
    transformPastedHTML(html) {
      const doc = new DOMParser().parseFromString(html, 'text/html')
      doc.querySelectorAll('img').forEach((n) => n.remove())
      return doc.body.innerHTML
    },
  },
  onUpdate: changed,
})

async function api<T>(path: string, method = 'GET', body?: unknown, key = crypto.randomUUID()): Promise<T> {
  const headers: Record<string, string> = { 'X-Axie': 'studio', 'Idempotency-Key': key }
  if (body && !(body instanceof FormData)) headers['Content-Type'] = 'application/json'
  const res = await fetch('/api/v1/' + path, {
    method,
    headers,
    signal: AbortSignal.timeout(15000),
    body: body instanceof FormData ? body : JSON.stringify(body),
  })
  if (res.status === 401) user.value = ''
  if (!res.ok) {
    const detail=await res.json().catch(()=>({}))
    throw Object.assign(new Error(detail.message || '请求失败'), { status: res.status, code:detail.code })
  }
  return res.json()
}
async function action(fn: () => Promise<void>) {
  if (pending.value) return
  pending.value = true
  error.value = ''
  try {
    await fn()
  } catch (e: any) {
    error.value = e.code==='LIVE_POST' ? '此目录含公开文章，请先在发布管理中撤回。' :
      (
        {
          401: '请检查账号和密码，或重新登录。',
          403: '请核对 SITE_URL 与当前访问地址。',
          400: '格式或目录层级不符合要求。',
          429: '登录尝试过多，请稍后重试。',
          413: '内容过大，请缩小后重试。',
          409: '版本已变化，请重新加载。',
        } as Record<number, string>
      )[e.status] || '操作失败，请检查网络后重试。'
  } finally {
    pending.value = false
  }
}
async function list() {
  rows.value = await api<Row[]>('notes')
}
async function enter(login = false) {
  const data = login
    ? await api<{ login: string }>('auth/login', 'POST', { login: account.value, password: password.value })
    : await api<{ login: string }>('auth/me')
  password.value = ''
  user.value = data.login
  await list()
  if (current.value && dirty.value) {
    await save()
    return
  }
  const last = sessionStorage.getItem('axie:last')
  const first = active.value.find((n) => n.id === last) || active.value[0]
  if (first) await load(first.id)
}
function clearDraft(id: string) {
  sessionStorage.removeItem('axie:' + id)
}
async function load(id: string) {
  const next = await api<Note>('notes/' + id)
  const raw = sessionStorage.getItem('axie:' + id)
  const draft: Note | undefined = raw && JSON.parse(raw)
  current.value = draft || next
  const instance = editor.value!
  instance.commands.setContent(current.value.doc, { emitUpdate: false })
  // A document switch must not let Undo pull content from another private note.
  const { doc, plugins } = instance.state
  instance.view.updateState(EditorState.create({ doc, plugins }))
  sessionStorage.setItem('axie:last', id)
  drawer.value = false
  panel.value = ''
  failed.value = false
  conflict.value = !!draft && draft.revision !== next.revision
  dirty.value = !!draft
  if (draft && !conflict.value) changed()
}

let timer: ReturnType<typeof setTimeout>,
  start = 0,
  seq = 0
let inflight: Promise<void> | undefined
function changed() {
  const n = current.value
  if (!n || !editor.value) return
  n.doc = editor.value.getJSON()
  dirty.value = true
  seq++
  try {
    sessionStorage.setItem('axie:' + n.id, JSON.stringify(n))
  } catch {
    error.value = '本机缓存已满，请保持页面打开直到保存完成。'
  }
  clearTimeout(timer)
  start ||= Date.now()
  timer = setTimeout(save, Math.min(1000, Math.max(0, start + 10000 - Date.now())))
}
async function save(): Promise<boolean> {
  clearTimeout(timer)
  start = 0
  if (inflight) await inflight
  if (conflict.value) return false
  const n = current.value
  if (!n || !dirty.value) return true
  const generation = seq
  saving.value = true
  failed.value = false
  inflight = api<Row>('notes/' + n.id, 'PUT', { baseRevision: n.revision, title: n.title, doc: n.doc })
    .then((row) => {
      Object.assign(n, { revision: row.revision, updatedAt: row.updatedAt })
      rows.value = [row, ...rows.value.filter((r) => r.id !== n.id)]
      if (generation === seq) {
        dirty.value = false
        clearDraft(n.id)
      } else sessionStorage.setItem('axie:' + n.id, JSON.stringify(n))
    })
    .catch((e) => {
      if (e.status === 409 || e.status === 404) conflict.value = true
      else failed.value = true
    })
    .finally(() => {
      saving.value = false
      inflight = undefined
    })
  await inflight
  if (failed.value || conflict.value) return false
  return dirty.value ? save() : true
}
function navigate(fn: () => Promise<void>) {
  return action(async () => {
    if (await save()) await fn()
  })
}
async function openPublication() {
  const note = current.value!
  const latest = await api<Note>('notes/' + note.id)
  if (latest.revision !== note.revision) {
    error.value = '另一端已更新笔记，请重新打开并核对正文后发布。'
    return
  }
  note.post = latest.post
  panel.value = 'publish'
}
async function create(parentId: string | null = null, copy = false) {
  const n = current.value
  const row = await api<Row>(
    'notes',
    'POST',
    copy && n ? { title: n.title + '（副本）', doc: n.doc } : { parentId },
  )
  if (copy && n) clearDraft(n.id)
  filter.value = '目录'
  search.value = ''
  await list()
  await load(row.id)
}
async function mutate(op: string) {
  const n = current.value!
  const base = 'notes/' + n.id
  if (op === 'trash') {
    if (!confirm('将当前笔记及其子文档（共 ' + (1 + branch(n.id).length) + ' 篇）移入回收站？')) return
    await api(base, 'DELETE')
    current.value = undefined
    await list()
    if (active.value[0]) await load(active.value[0].id)
    else drawer.value = true
    return
  }
  if (op === 'history') {
    versions.value = await api<Version[]>(base + '/versions')
    panel.value = op
    return
  }
  if (op === 'move') await api(base + '/move', 'PATCH', { parentId: target.value || null })
  if (op === 'favorite') await api(base + '/favorite', 'PATCH', { favorite: !n.favorite })
  await list()
  Object.assign(
    n,
    rows.value.find((r) => r.id === n.id),
  )
  panel.value = ''
}
async function restore(v: Version) {
  if (!confirm('恢复至版本 ' + v.revision + '？当前内容将保留在历史中。')) return
  const n = current.value!
  await api('notes/' + n.id + '/versions/' + v.revision + '/restore', 'POST', { baseRevision: n.revision })
  await list()
  await load(n.id)
}
async function image(file?: File) {
  if (!file) return
  if (upload.value) upload.value.value = ''
  await action(async () => {
    const body = new FormData()
    body.append('file', file)
    const { src } = await api<{ src: string }>('assets', 'POST', body)
    editor.value?.chain().focus().setImage({ src }).run()
  })
}
function reloadServer() {
  const n = current.value!
  if (confirm('放弃本机修改并加载服务器版本？'))
    void action(async () => {
      clearDraft(n.id)
      await load(n.id)
    })
}
async function logout() {
  await api('auth/logout', 'POST')
  for (const k of Object.keys(sessionStorage)) if (k.startsWith('axie:')) sessionStorage.removeItem(k)
  current.value = undefined
  rows.value = []
  user.value = ''
  panel.value = ''
  editor.value?.commands.clearContent(false)
  search.value = ''
  versions.value = []
  account.value = ''
  filter.value = '目录'
}
function shortcut(e: KeyboardEvent) {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
    e.preventDefault()
    void save()
  }
  if (e.key === 'Escape') {
    panel.value = ''
    drawer.value = false
  }
}
function leave(e: BeforeUnloadEvent) {
  if (dirty.value) e.preventDefault()
}
function sync() {
  if (!user.value || pending.value) return
  if (dirty.value) {
    void save()
    return
  }
  if (document.hidden || !current.value || panel.value) return
  const n = current.value
  void list()
    .then(() => {
      const newer = rows.value.find((row) => row.id === n.id && !row.deletedAt)
      if (!dirty.value && current.value === n && newer && newer.revision !== n.revision)
        void action(() => load(n.id))
    })
    .catch(() => {
      error.value = '同步失败，请检查连接。'
    })
}
onMounted(async () => {
  window.addEventListener('keydown', shortcut)
  window.addEventListener('beforeunload', leave)
  document.addEventListener('visibilitychange', sync)
  window.addEventListener('online', sync)
  try {
    await enter()
  } catch (e: any) {
    if (e.status !== 401) error.value = '无法加载工作台，请检查服务。'
  } finally {
    ready.value = true
  }
})
onBeforeUnmount(() => {
  clearTimeout(timer)
  window.removeEventListener('keydown', shortcut)
  window.removeEventListener('beforeunload', leave)
  document.removeEventListener('visibilitychange', sync)
  window.removeEventListener('online', sync)
})
</script>

<template>
  <div v-if="!ready" class="loading">正在打开知识库…</div>
  <div v-else-if="!user" class="gate">
    <section class="land">
      <div class="brand"><BookOpen /> AxieBlog</div>
      <div class="intro">
        <small>PRIVATE JOURNAL　 /　 01</small>
        <h1>山间有风，<br />笔下有记。</h1>
      </div>
      <svg viewBox="0 0 640 600" preserveAspectRatio="none" aria-hidden="true">
        <circle cx="475" cy="156" r="68" fill="#e9ac75" />
        <path fill="#b8c9ae" d="M0 260 Q95 260 190 204 T345 195 L450 245 Q540 285 640 164 V600H0Z" />
        <path fill="#779e89" d="M0 210 Q140 250 210 290 T403 320 Q536 224 640 246 V600H0Z" />
        <path fill="#397262" d="M0 280 Q175 339 344 374 Q485 360 640 299 V600H0Z" />
        <path fill="#e9e6d3" d="M355 372 Q559 378 374 416 T360 500 L474 600 H0 Q24 490 274 455 T355 372" />
        <path
          fill="#154b43"
          d="M0 360 Q140 375 250 430 Q110 458 0 561ZM640 365 Q383 411 311 478 Q386 539 579 600H640Z"
        />
      </svg>
    </section>
    <form @submit.prevent="action(() => enter(true))">
      <div class="brand mobile"><BookOpen /> AxieBlog</div>
      <small><LockKeyhole :size="15" /> 私人知识库</small>
      <h2>登录工作台</h2>
      <label
        >站主账号<input v-model="account" autocomplete="username" placeholder="请输入账号" required
      /></label>
      <label
        >密码<input
          v-model="password"
          type="password"
          autocomplete="current-password"
          placeholder="请输入密码"
          required
      /></label>
      <p v-if="error" role="alert">{{ error }}</p>
      <button class="primary" :disabled="pending">登录 <ArrowRight /></button>
    </form>
  </div>
  <div v-else class="workspace">
    <div v-if="drawer" class="veil" @click="drawer = false" />
    <aside :class="{ open: drawer }">
      <div class="brand">
        <BookOpen /> <a href="/" target="_blank" style="color:inherit;text-decoration:none">AxieBlog</a> <button class="mobile" @click="drawer = false"><X /></button>
      </div>
      <button class="primary" @click="navigate(() => create())"><Plus /> 新建笔记</button>
      <label class="search"><Search /><input v-model="search" placeholder="搜索标题" /></label>
      <button
        v-for="(icon, name) in { 目录: BookOpen, 最近: Clock3, 收藏: Star, 已发布: Globe, 回收站: Trash2 }"
        :key="name"
        :class="{ selected: filter === name }"
        @click="
          filter = String(name);
          search = ''
        "
      >
        <component :is="icon" />{{ name }}
      </button>
      <small>{{ filter }} · {{ shown.length }}</small>
      <nav>
        <button
          v-for="n in shown"
          :key="n.id"
          :style="{ paddingLeft: 10 + 14 * n.level + 'px' }"
          :class="{ selected: n.id === current?.id }"
          @click="
            navigate(async () => {
              if (n.deletedAt) {
                await api('notes/' + n.id + '/restore', 'POST')
                await list()
                filter = '目录'
              }
              await load(n.id)
            })
          "
        >
          <Globe v-if="n.post?.live" aria-label="公开文章"/><FileText v-else/><span>{{ n.title || '无标题' }}</span
          ><template v-if="n.deletedAt"><RotateCcw />恢复</template>
        </button>
        <p v-if="!shown.length">暂无笔记</p>
      </nav>
      <button @click="navigate(async()=>{panel='wechat'})"><Smartphone/> 微信小程序</button>
      <button @click="navigate(logout)"><LogOut /> 退出登录 · {{ user }}</button>
    </aside>
    <main>
      <header>
        <button class="mobile" aria-label="目录" @click="drawer = true"><Menu /></button>
        <span class="crumb">我的知识库 <ChevronRight /> {{ current?.title || '工作台' }}</span>
        <span v-if="current" role="status"><CloudCheck />{{ status }}</span>
        <template v-if="current">
          <button title="立即保存" @click="save"><Save /></button>
          <button title="收藏" @click="navigate(() => mutate('favorite'))">
            <Star :fill="current.favorite ? '#edb349' : 'none'" />
          </button>
          <button title="添加子文档" @click="navigate(() => create(current!.id))"><Plus /></button>
          <button
            title="移动"
            @click="
              target = current.parentId || '';
              panel = 'move'
            "
          >
            <FolderInput />
          </button>
          <button title="历史版本" @click="navigate(() => mutate('history'))"><History /></button>
          <button title="移入回收站" @click="navigate(() => mutate('trash'))"><Trash2 /></button>
          <button class="primary" style="padding:6px 10px" @click="navigate(openPublication)">{{current.post?.live?'发布管理':'发布'}}</button>
        </template>
      </header>
      <div v-if="error || conflict || failed" role="alert">
        {{ error || (conflict ? '另一端已修改这篇笔记，本机内容仍保留。' : '未能保存，请检查网络与内容。') }}
        <template v-if="conflict"
          ><button @click="action(() => create(null, true))">另存副本</button
          ><button @click="reloadServer">加载服务器版本</button></template
        >
        <button v-else-if="failed" @click="save">重试</button
        ><button v-if="error" @click="error = ''"><X /></button>
      </div>
      <div v-if="!current" class="empty">
        <NotebookPen :size="44" />
        <h2>写下第一篇笔记</h2>
        <p>在这里整理想法、清单与日常记录。</p>
        <button class="primary" @click="navigate(() => create())"><Plus />新建笔记</button>
      </div>
      <article v-else-if="editor" :inert="pending || !!panel">
        <input
          v-model="current.title"
          class="title"
          maxlength="200"
          placeholder="无标题"
          aria-label="笔记标题"
          @input="changed"
        />
        <small
          ><LockKeyhole />{{current.post?.live?'已公开 v'+current.post.sourceRevision+' · 私人原稿':'仅自己可见'}}　 ·　 {{ date(current.updatedAt) }}　 ·　 v{{ current.revision }}</small
        >
        <div class="tools" @mousedown.prevent>
          <button title="撤销" @click="editor.chain().focus().undo().run()"><Undo2 /></button>
          <button title="重做" @click="editor.chain().focus().redo().run()"><Redo2 /></button>
          <button title="标题" @click="editor.chain().focus().toggleHeading({ level: 2 }).run()">
            <Heading2 />
          </button>
          <button title="粗体" @click="editor.chain().focus().toggleBold().run()"><Bold /></button>
          <button title="斜体" @click="editor.chain().focus().toggleItalic().run()"><Italic /></button>
          <button title="列表" @click="editor.chain().focus().toggleBulletList().run()"><List /></button>
          <button title="待办" @click="editor.chain().focus().toggleTaskList().run()"><ListChecks /></button>
          <button title="引用" @click="editor.chain().focus().toggleBlockquote().run()"><Quote /></button>
          <button title="代码" @click="editor.chain().focus().toggleCodeBlock().run()"><Code2 /></button>
          <button title="插入表格" @click="editor.chain().focus().insertTable().run()"><Table2 /></button>
          <button title="上传图片" @click="upload?.click()"><ImagePlus /></button>
          <input
            ref="upload"
            hidden
            type="file"
            accept="image/png,image/jpeg,image/webp"
            @change="image(($event.target as HTMLInputElement).files?.[0])"
          />
        </div>
        <EditorContent :editor="editor" />
      </article>
      <PublishPanel v-if="panel==='publish' && current" :key="current.id" :note="current" :request="api" @close="panel=''" @done="navigate(async()=>{await list();await load(current!.id)})"/>
      <div v-else-if="panel" class="overlay" @click.self="panel = ''">
        <section class="dialog">
          <button aria-label="关闭" style="float: right" @click="panel = ''"><X /></button>
          <WechatPanel v-if="panel==='wechat'" :request="api"/>
          <template v-else-if="panel === 'move'"
            ><h3>移动至</h3>
            <select v-model="target">
              <option value="">根目录</option>
              <option v-for="n in parents" :key="n.id" :value="n.id">
                {{ '　'.repeat(n.level) }}{{ n.title || '无标题' }}
              </option>
            </select>
            <button class="primary" @click="navigate(() => mutate('move'))">确认移动</button>
          </template>
          <template v-else
            ><h3>历史版本</h3>
            <p v-if="!versions.length">尚无历史版本</p>
            <button v-for="v in versions" :key="v.revision" @click="navigate(() => restore(v))">
              <RotateCcw />恢复 v{{ v.revision }} · {{ date(v.createdAt) }} · {{ v.title || '无标题' }}
            </button>
          </template>
        </section>
      </div>
    </main>
  </div>
</template>
