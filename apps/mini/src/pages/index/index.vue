<script setup lang="ts">
import { ref } from 'vue'
import { onShow, onHide, onPullDownRefresh, onShareAppMessage } from '@dcloudio/uni-app'
import { api, browse, type Page, type Metadata, token, library } from '../../api'
import PostList from '../../components/PostList.vue'
const page = ref<Page>(),
  error = ref(''),
  categories = ref<string[]>([])
let run = 0
const recent = ref<Metadata[]>([])
function edit(id: string) {
  uni.navigateTo({ url: '/pages/edit/index?id=' + id })
}
async function refresh() {
  const current = ++run
  recent.value = []
  if (token.value)
    void api<Metadata[]>('notes')
      .then((list) => {
        if (current === run && token.value) recent.value = list.slice(0, 2)
      })
      .catch(() => {})
  error.value = ''
  try {
    const [posts, archive] = await Promise.all([
      api<Page>('public/posts'),
      api<{ category: string }[]>('public/archive'),
    ])
    if (current !== run) return
    page.value = posts
    categories.value = [...new Set(archive.map((p) => p.category))]
  } catch (e: any) {
    error.value = e.message
  } finally {
    uni.stopPullDownRefresh()
  }
}
onShow(refresh)
onHide(() => {
  run++
  recent.value = []
})
onPullDownRefresh(refresh)
onShareAppMessage(() => ({ title: 'AxieBlog', path: '/pages/index/index' }))
</script>
<template>
  <view class="page">
    <view class="hero"
      ><view class="small">AXIE　 /　 JOURNAL</view><view class="headline">山间有风，笔下有记。</view>
      <view class="sun"></view><view class="hill far"></view><view class="hill"></view
    ></view>
    <view class="spread card"
      ><text class="link" @tap="browse()">搜索文章 →</text
      ><text v-if="token" class="link" @tap="library">我的笔记 →</text></view
    >
    <view v-if="token && recent.length" class="card">
      <view class="muted">最近笔记 · 仅自己可见</view>
      <view v-for="n in recent" :key="n.id" class="link" @tap="edit(n.id)">{{ n.title || '无标题' }}</view>
    </view>
    <view class="row" style="margin-top: 24rpx"
      ><text class="pill" v-for="c in categories" :key="c" @tap="browse('', c)">{{ c }}</text></view
    >
    <view class="spread"
      ><view class="heading">最新文章</view><text class="link" @tap="browse()">全部 →</text></view
    >
    <view v-if="error" class="alert" @tap="refresh">{{ error }} · 点击重试</view>
    <view v-else-if="!page" class="empty">正在加载…</view>
    <view v-else-if="!page.total" class="empty">还没有公开文章</view>
    <PostList v-else :items="page.items" />
  </view>
</template>
<style scoped>
.hero {
  position: relative;
  overflow: hidden;
  background: linear-gradient(145deg, #d9eade, #f5edd1);
  border-radius: 34rpx;
  padding: 42rpx 30rpx;
  height: 265rpx;
}
.hero .headline {
  font: 600 46rpx serif;
  position: relative;
  z-index: 1;
}
.sun {
  position: absolute;
  background: #efaf73;
  width: 105rpx;
  height: 105rpx;
  border-radius: 50%;
  bottom: 58rpx;
  right: 80rpx;
}
.hill {
  position: absolute;
  background: #337461;
  bottom: -145rpx;
  left: -80rpx;
  width: 990rpx;
  height: 226rpx;
  border-radius: 50%;
  transform: rotate(-9deg);
}
.far {
  background: #94b7a5;
  transform: rotate(7deg);
  bottom: -96rpx;
}
</style>
