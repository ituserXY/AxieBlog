<script setup lang="ts">
import { ref } from 'vue'
import { onShow, onPullDownRefresh, onReachBottom } from '@dcloudio/uni-app'
import { api, selection, type Page } from '../../api'
import PostList from '../../components/PostList.vue'
const q = ref(''),
  tag = ref(''),
  category = ref(''),
  error = ref(''),
  busy = ref(false)
const page = ref<Page>({ items: [], total: 0, page: 0 })
let serial = 0
async function fetchList(append = false) {
  if (append && (busy.value || page.value.items.length >= page.value.total)) return
  const run = ++serial
  busy.value = true
  error.value = ''
  if (!append) page.value = { items: [], total: 0, page: 0 }
  try {
    const data = await api<Page>('public/posts', 'GET', {
      q: q.value.trim(),
      page: page.value.page + 1,
      ...(tag.value ? { tag: tag.value } : {}),
      ...(category.value ? { category: category.value } : {}),
    })
    if (run === serial) page.value = { ...data, items: [...page.value.items, ...data.items] }
  } catch (e: any) {
    if (run === serial) error.value = e.message
  } finally {
    if (run === serial) busy.value = false
    uni.stopPullDownRefresh()
  }
}
function reset() {
  tag.value = ''
  category.value = ''
  q.value = ''
  void fetchList()
}
onShow(() => {
  if (selection.value.tag || selection.value.category) {
    tag.value = selection.value.tag
    category.value = selection.value.category
    q.value = ''
    selection.value = { tag: '', category: '' }
  }
  void fetchList()
})
onPullDownRefresh(() => fetchList())
onReachBottom(() => fetchList(true))
</script>
<template>
  <view class="page">
    <view class="spread"
      ><input
        v-model="q"
        placeholder="搜索标题、摘要或正文"
        maxlength="100"
        confirm-type="search"
        @confirm="fetchList()"
      /><text class="link" style="flex: none" @tap="fetchList()">搜索</text></view
    >
    <view class="spread"
      ><text class="muted">{{ tag ? '# ' + tag : category || '全部文章' }} · {{ page.total }} 篇</text
      ><text class="link" @tap="reset">重置</text></view
    >
    <PostList :items="page.items" />
    <view v-if="error" class="alert" @tap="fetchList()">{{ error }} · 重新加载</view>
    <view v-else-if="busy" class="empty">加载中…</view>
    <view v-else-if="!page.total" class="empty">没有匹配的文章</view>
    <view v-else-if="page.total > page.items.length" class="link" @tap="fetchList(true)">加载更多</view>
  </view>
</template>
