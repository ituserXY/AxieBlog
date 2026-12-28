<script setup lang="ts">
import type { PostInfo } from '@axie/contracts'
import { openPost } from '../api'
defineProps<{ items: PostInfo[] }>()
</script>
<template>
  <view v-for="p in items" :key="p.slug" class="card" @tap="openPost(p.slug)">
    <view class="small"
      >{{ p.pinned ? '置顶　' : '' }}{{ p.category }}　·　{{ p.publishedAt.slice(0, 10) }}</view
    >
    <view class="heading">{{ p.title }}</view>
    <view class="muted">{{ p.summary }}</view>
    <view v-if="p.tags.length" class="small tags"># {{ p.tags.join('　# ') }}</view>
  </view>
</template>
<style scoped>
.tags {
  margin-top: 14rpx;
}
</style>
