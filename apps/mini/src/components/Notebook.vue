<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch } from 'vue'
import { api, token, mine, key, draftKey, privatePhoto, upload, ApiError, type Metadata } from '../api'
import { rich, type Node } from '../render'
import { decode, encode, type Block } from '../blocks'
const props = defineProps<{ idKey: string; epoch: number }>()
const id = props.idKey,
  cache = draftKey(id || 'new')
type Note = Metadata & { doc: Node; editable: boolean }
type Draft = { title: string; blocks: Block[]; revision: number; append: boolean; requestId: string }
const blank = (): Draft => ({
  title: '',
  blocks: [{ type: 'text', value: '' }],
  revision: 0,
  append: false,
  requestId: key(),
})
const draft = ref<Draft>(blank()),
  source = ref<Note>(),
  dirty = ref(false),
  conflict = ref(false)
const busy = ref(false),
  ready = ref(false),
  status = ref(''),
  error = ref(''),
  photos = ref<Record<string, string>>({})
const nodes = ref<Awaited<ReturnType<typeof rich>>>([])
const uploadError = ref(false)
let alive = true
let timer: ReturnType<typeof setTimeout> | undefined
function persist() {
  try {
    uni.setStorageSync(cache, JSON.parse(JSON.stringify(draft.value)))
    status.value = '本机草稿 · 待同步'
  } catch {
    error.value = '本机空间不足，请立即同步'
    status.value = '本机保存失败'
  }
}
function changed() {
  draft.value.requestId = key()
  dirty.value = true
  persist()
  clearTimeout(timer)
  if (id && !draft.value.append && !conflict.value) timer = setTimeout(() => save(), 1800)
}
function valueOf(event: Event) {
  return (event as CustomEvent<{ value: string }>).detail.value
}
function input(index: number, value: string) {
  draft.value.blocks[index]!.value = value
  changed()
}
function title(value: string) {
  draft.value.title = value
  changed()
}
function add(type: Block['type'], value = '') {
  draft.value.blocks.push({ type, value })
  changed()
}
function remove(index: number) {
  draft.value.blocks.splice(index, 1)
  if (!draft.value.blocks.length) draft.value.blocks.push({ type: 'text', value: '' })
  changed()
}
function toggle(index: number) {
  const b = draft.value.blocks[index]!
  b.checked = !b.checked
  changed()
}
async function start(discard = false) {
  if (!token.value) return
  busy.value = true
  error.value = ''
  ready.value = false
  const local = uni.getStorageSync(cache) as Draft | undefined
  try {
    if (!id) await api('auth/me')
    const note = id ? await api<Note>('notes/' + id) : undefined
    source.value = note
    if (discard) uni.removeStorageSync(cache)
    dirty.value = !!local && !discard
    conflict.value = dirty.value && local!.revision !== (note?.revision || 0)
    draft.value = dirty.value
      ? local!
      : note
        ? {
            ...blank(),
            title: note.title,
            revision: note.revision,
            append: !note.editable,
            blocks: note.editable ? decode(note.doc) : blank().blocks,
          }
        : blank()
    if (note && draft.value.append) nodes.value = await rich(note.doc, true)
    ready.value = true
    status.value = dirty.value ? '本机草稿 · 待同步' : note ? '已同步 · v' + note.revision : '仅自己可见'
    for (const block of draft.value.blocks)
      if (block.type === 'image') {
        try {
          photos.value[block.value] = await privatePhoto(block.value)
        } catch {
          error.value = '部分图片未加载，可重新打开笔记'
        }
      }
  } catch (e: any) {
    error.value = e.message
    if (local && token.value) {
      draft.value = local
      dirty.value = true
      ready.value = true
      conflict.value = !!id
    } else if (!id && token.value && e instanceof ApiError && e.status === 0) {
      ready.value = true
      status.value = '离线速记'
    }
  } finally {
    busy.value = false
  }
}
async function addPhoto() {
  clearTimeout(timer)
  busy.value = true
  const result = await uni.chooseImage({ count: 1, sizeType: ['compressed'] }).catch(() => null)
  if (!result || !alive) {
    busy.value = false
    return
  }
  error.value = ''
  uploadError.value = false
  try {
    const path = result.tempFilePaths[0]!
    const src = await upload(path, key())
    if (!alive) return
    photos.value[src] = path
    add('image', src)
  } catch (e: any) {
    error.value = e.message
    uploadError.value = true
  } finally {
    busy.value = false
  }
}
async function save(copy = false) {
  if (busy.value || !ready.value || !token.value || !dirty.value || (!copy && conflict.value)) return
  clearTimeout(timer)
  const d = draft.value
  if ((!id || d.append) && !d.blocks.some((b) => b.value.trim())) {
    error.value = '先写点内容或添加照片'
    return
  }
  busy.value = true
  error.value = ''
  status.value = '同步中…'
  const creating = !id || copy
  const target = creating ? 'notes' : 'notes/' + id + (d.append ? '/append' : '')
  const doc = encode(d.blocks)
  const heading =
    d.title.trim() ||
    d.blocks
      .find((b) => b.type !== 'image' && b.value.trim())
      ?.value.trim()
      .split('\n')[0]
      ?.slice(0, 40) ||
    '图片速记'
  const data = creating
    ? { title: copy ? heading.slice(0, 190) + '（副本）' : heading, doc }
    : d.append
      ? { baseRevision: d.revision, doc }
      : { baseRevision: d.revision, doc, title: d.title }
  try {
    const saved = await api<Metadata>(target, creating || d.append ? 'POST' : 'PUT', data, d.requestId)
    const cached = uni.getStorageSync(cache)
    if (cached?.requestId === d.requestId) uni.removeStorageSync(cache)
    if (!alive) return
    dirty.value = false
    conflict.value = false
    status.value = '已同步 · v' + saved.revision
    if (creating) {
      draft.value = blank()
      photos.value = {}
      uni.showToast({ title: copy ? '已另存副本' : '已保存到我的笔记' })
      if (copy) uni.redirectTo({ url: '/pages/edit/index?id=' + saved.id })
    } else if (d.append) {
      await start()
    } else {
      d.revision = saved.revision
    }
  } catch (e: any) {
    if (e instanceof ApiError && [404, 409].includes(e.status)) conflict.value = true
    status.value = '尚未同步'
    error.value = e.message
  } finally {
    busy.value = false
  }
}
async function discard() {
  const { confirm } = await uni.showModal({ title: '放弃本机修改？', content: '将重新加载服务器版本。' })
  if (confirm) await start(true)
}
function online(event: { isConnected: boolean }) {
  if (event.isConnected && dirty.value && !conflict.value && id && !draft.value.append) void save()
}
watch(token, (v) => {
  if (!v) {
    ready.value = false
    clearTimeout(timer)
    draft.value = blank()
    nodes.value = []
    photos.value = {}
    source.value = undefined
    dirty.value = false
  }
})
watch(
  () => props.epoch,
  () => {
    if (!busy.value && token.value) void start()
  },
)
onMounted(() => {
  void start()
  uni.onNetworkStatusChange(online)
})
onUnmounted(() => {
  alive = false
  clearTimeout(timer)
  uni.offNetworkStatusChange(online)
})
</script>
<template>
  <view class="page">
    <template v-if="!token"
      ><view class="headline">私人笔记</view><button @tap="mine">前往登录</button></template
    >
    <template v-else>
      <view class="small">{{ status || '正在同步…' }}</view>
      <view v-if="error" class="alert">{{ error }}</view>
      <view v-if="!ready && !busy" class="link" @tap="start()">点击重试</view>
      <template v-if="ready">
        <template v-if="draft.append">
          <view class="headline">{{ source?.title || '无标题' }}</view>
          <rich-text :nodes="nodes" />
          <view class="heading">追加记录</view
          ><view class="muted">原文含复杂格式，手机仅追加新内容。完整编辑请使用网页。</view>
        </template>
        <input
          v-else
          :value="draft.title"
          :disabled="busy"
          placeholder="标题"
          :maxlength="200"
          @input="title(valueOf($event))"
        />
        <view v-for="(b, i) in draft.blocks" :key="i" class="spread">
          <view v-if="b.type === 'todo'" class="pill" @tap="!busy && toggle(i)">{{
            b.checked ? '☑' : '☐'
          }}</view>
          <template v-if="b.type === 'image'"
            ><image v-if="photos[b.value]" class="photo" mode="widthFix" :src="photos[b.value]" /><text v-else
              >图片</text
            ></template
          >
          <textarea
            v-else
            style="flex: 1"
            :value="b.value"
            :disabled="busy"
            :maxlength="-1"
            auto-height
            :placeholder="b.type === 'todo' ? '待办内容' : '写下此刻的想法…'"
            @input="input(i, valueOf($event))"
          />
          <text v-if="draft.blocks.length > 1 || b.type !== 'text'" class="link" @tap="!busy && remove(i)"
            >移除</text
          >
        </view>
        <view v-if="!busy" class="row">
          <text class="pill" @tap="add('text')">＋ 段落</text
          ><text class="pill" @tap="add('todo')">＋ 待办</text>
          <text class="pill" @tap="addPhoto">{{ uploadError ? '重选照片' : '＋ 照片' }}</text>
        </view>
        <template v-if="conflict">
          <view class="alert">原文有变化或暂不可读。本机输入可以另存为一篇新笔记。</view>
          <button :disabled="busy" @tap="save(true)">另存副本</button>
          <view class="link" @tap="discard">放弃本机修改并重新加载</view>
        </template>
        <button v-else :disabled="busy || !dirty" :loading="busy" @tap="save()">
          {{ draft.append ? '确认追加' : id ? '立即同步' : '保存速记' }}
        </button>
      </template>
    </template></view
  >
</template>
