<script setup lang="ts">
import { ref } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import { token, session, login, api, library, clearDrafts } from '../../api'
import type { Readiness } from '@axie/contracts'
const code = ref(''),
  error = ref(''),
  busy = ref(false),
  name = ref(''),
  health = ref('')
async function refresh() {
  name.value = ''
  error.value = ''
  if (token.value)
    try {
      name.value = (await api<{ login: string }>('auth/me')).login
    } catch (e: any) {
      error.value = e.message
    }
}
async function enter() {
  if (busy.value) return
  busy.value = true
  try {
    await login(code.value.trim())
    code.value = ''
    await refresh()
    if (name.value) library()
  } catch (e: any) {
    error.value = e.message
  } finally {
    busy.value = false
  }
}
async function logout() {
  const { confirm } = await uni.showModal({
    title: '退出登录',
    content: '本机未同步的草稿也会清除，确定继续？',
  })
  if (!confirm) return
  try {
    await api('auth/logout', 'POST')
  } catch {
    uni.showToast({ title: '未能确认服务器注销', icon: 'none' })
  } finally {
    session('')
    clearDrafts()
    name.value = ''
  }
}
async function check() {
  try {
    health.value = (await api<Readiness>('health/ready')).status === 'ready' ? '服务已就绪' : '服务不可用'
  } catch (e: any) {
    health.value = e.message
  }
}
onShow(refresh)
</script>
<template>
  <view class="page">
    <view class="headline">{{ name || '私人知识库' }}</view>
    <template v-if="!token">
      <view class="muted"
        >首次登录请在网页工作台打开「微信小程序」，验证站主密码后生成绑定码。绑定后可直接使用微信登录。</view
      >
      <input v-model="code" placeholder="首次绑定输入 12 位绑定码" maxlength="12" />
      <button :loading="busy" @tap="enter">{{ code ? '绑定并登录' : '微信登录' }}</button>
      <view class="muted"
        >仅限站主。微信身份用于登录，公开文章无需登录。草稿保存在本机，请勿在共享设备上使用。</view
      >
    </template>
    <template v-else>
      <button @tap="library">我的笔记</button>
      <view class="link" @tap="logout">退出登录</view>
    </template>
    <view v-if="error" class="alert">{{ error }}</view>
    <view class="card spread"
      ><text class="muted">{{ health || 'AxieBlog' }}</text
      ><text class="link" @tap="check">检测连接</text></view
    >
  </view>
</template>
