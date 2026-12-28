<script setup lang="ts">
import { ref } from 'vue'
import { onLoad, onShow, onShareAppMessage } from '@dcloudio/uni-app'
import type { Article } from '@axie/contracts'
import { api, browse, openPost } from '../../api'
import { rich } from '../../render'
const post = ref<Article>(),
  error = ref(''),
  nodes = ref<Awaited<ReturnType<typeof rich>>>([])
let slug = ''
async function read() {
  error.value = ''
  try {
    if (!/^[a-z0-9-]+$/.test(slug)) throw new Error('文章地址无效')
    const article = await api<Article>('public/posts/' + slug)
    nodes.value = await rich(article.body)
    post.value = article
    uni.setNavigationBarTitle({ title: article.title })
  } catch (e: any) {
    post.value = undefined
    error.value = e.message
  }
}
onLoad((opts) => {
  slug = opts?.slug || ''
})
onShow(read)
onShareAppMessage(() => ({ title: post.value?.title || 'AxieBlog', path: '/pages/post/index?slug=' + slug }))
</script>
<template>
  <view class="page">
    <view v-if="error" class="alert" @tap="read">{{ error }} · 重试</view>
    <template v-else-if="post">
      <view class="small" @tap="browse('', post.category)"
        >{{ post.category }} · {{ post.publishedAt.slice(0, 10) }}</view
      >
      <view class="headline">{{ post.title }}</view>
      <view class="row"
        ><text class="pill" v-for="tag in post.tags" :key="tag" @tap="browse(tag)"># {{ tag }}</text></view
      >
      <view style="line-height: 1.9; overflow-wrap: anywhere; margin: 40rpx 0"
        ><rich-text :nodes="nodes"
      /></view>
      <view v-if="post.previous" class="card" @tap="openPost(post.previous.slug)"
        >上一篇 · {{ post.previous.title }}</view
      >
      <view v-if="post.next" class="card" @tap="openPost(post.next.slug)"
        >下一篇 · {{ post.next.title }}</view
      >
      <button open-type="share">分享文章</button> </template
    ><view v-else class="empty">正在加载…</view>
  </view>
</template>
