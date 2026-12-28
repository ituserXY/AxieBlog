<script setup lang="ts">
import { ref } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import type { Readiness } from '@axie/contracts'

const message = ref('正在连接…')
const busy = ref(false)
function check() {
  if (busy.value) return
  busy.value = true
  message.value = '正在连接…'
  const base = (import.meta.env.VITE_API_BASE || 'http://127.0.0.1:3001').replace(/\/$/, '')
  uni.request({
    url: base + '/api/v1/health/ready',
    timeout: 5000,
    success(res) {
      const data = res.data as Readiness
      message.value = res.statusCode === 200 && data?.status === 'ready'
        ? '数据库与文件存储已就绪' : '服务暂不可用'
    },
    fail() { message.value = '连接失败，请检查网络和接口域名' },
    complete() { busy.value = false }
  })
}
onLoad(check)
</script>
<template>
  <view class="panel">
    <text>M0　/　开发预览</text>
    <view class="title">AxieBlog</view>
    <view>{{ message }}</view>
    <button :loading="busy" :disabled="busy" @tap="check">重新检测</button>
  </view>
</template>
<style>
.panel { padding: 120rpx 48rpx; line-height: 1.8 }
.title { font: bold 76rpx Georgia; margin: 32rpx 0; color: #176b52 }
button { margin-top: 60rpx; background: #176b52; color: white }
</style>
