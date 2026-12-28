<script setup lang="ts">
import { ref, computed } from 'vue'
import { onShow, onPullDownRefresh, onHide } from '@dcloudio/uni-app'
import { api, token, mine, type Metadata, draftKey } from '../../api'
const rows = ref<Metadata[]>([]),
  q = ref(''),
  mode = ref('最近'),
  error = ref(''),
  busy = ref(false)
const parent = ref<string | null>(null)
const folder = computed(() => rows.value.find((n) => n.id === parent.value))
const parents = computed(() => new Set(rows.value.map((n) => n.parentId)))
const cached = ref<string[]>([])
const items = computed(() =>
  rows.value.filter((n) => {
    if (q.value) return (n.title || '无标题').toLowerCase().includes(q.value.trim().toLowerCase())
    if (mode.value === '目录') return n.parentId === parent.value
    return mode.value !== '收藏' || n.favorite
  }),
)
let run = 0
async function load() {
  const r = ++run
  error.value = ''
  busy.value = true
  try {
    if (!token.value) return
    const list = await api<Metadata[]>('notes')
    if (r !== run) return
    rows.value = list
    cached.value = uni.getStorageInfoSync().keys
    if (!folder.value) parent.value = null
  } catch (e: any) {
    error.value = e.message
  } finally {
    busy.value = false
    uni.stopPullDownRefresh()
  }
}
function edit(id: string) {
  uni.navigateTo({ url: '/pages/edit/index?id=' + id })
}
async function favorite(n: Metadata) {
  try {
    await api('notes/' + n.id + '/favorite', 'POST', { favorite: !n.favorite })
    await load()
  } catch (e: any) {
    error.value = e.message
  }
}
function draft(id: string) {
  return cached.value.includes(draftKey(id))
}
onShow(load)
onPullDownRefresh(load)
onHide(() => {
  run++
  rows.value = []
})
</script>
<template>
  <view class="page">
    <view v-if="!token"><button @tap="mine">登录后查看</button></view>
    <template v-else>
      <input v-model="q" placeholder="搜索笔记标题" />
      <view class="row"
        ><text
          v-for="m in ['最近', '目录', '收藏']"
          :key="m"
          class="pill"
          :class="{ on: m === mode }"
          @tap="
            mode = m;
            q = ''
          "
          >{{ m }}</text
        ></view
      >
      <view v-if="mode === '目录' && folder && !q" class="link" @tap="parent = folder.parentId"
        >← 上一级 · {{ folder.title || '无标题' }}</view
      >
      <view v-if="error" class="alert" @tap="load">{{ error }} · 重试</view>
      <view v-if="busy" class="empty">同步中…</view>
      <view v-else-if="!items.length" class="empty">暂无笔记</view>
      <view class="card spread" v-for="n in items" :key="n.id">
        <view style="flex: 1" @tap="edit(n.id)"
          ><view>{{ n.title || '无标题' }}</view
          ><text class="muted"
            >{{ n.updatedAt.slice(0, 10) }} · v{{ n.revision }} {{ draft(n.id) ? ' · 本机草稿' : '' }}</text
          ></view
        >
        <text v-if="mode === '目录' && !q && parents.has(n.id)" class="link" @tap="parent = n.id"
          >子页 →</text
        >
        <text style="font-size: 44rpx; color: #bb8433" @tap="favorite(n)">{{ n.favorite ? '★' : '☆' }}</text>
      </view>
    </template></view
  >
</template>
