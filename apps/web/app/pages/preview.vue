<script setup lang="ts">
import type { Readiness } from '@axie/contracts'
const { data, status, refresh } = await useFetch<Readiness>('/api/v1/health/ready', { timeout: 4000, retry: 0 })
</script>

<template>
  <main>
    <header><strong>AxieBlog</strong><span>M0 / 开发预览</span></header>
    <section>
      <small>01　/　写作空间</small>
      <h1>随手写几句</h1>
      <p>试试输入文字、列表或引用。内容仅在当前页面保留。</p>
      <LazyScratch />
    </section>
    <footer>
      <span role="status">{{ status === 'pending' ? '正在连接…' : data?.status === 'ready' ? '数据库与文件存储已就绪' : '服务暂不可用' }}</span>
      <button :disabled="status === 'pending'" @click="refresh()">重新检测</button>
    </footer>
  </main>
</template>

<style scoped>
body { margin:0; color:#202421; background:#fafaf8; font:16px/1.8 system-ui,sans-serif }
main { width:min(760px,88%); margin:auto }
header,footer { display:flex; align-items:center; justify-content:space-between; padding:24px 0; color:#54645a; font-size:14px }
header { border-bottom:1px solid #dde3db }
strong { font: bold 26px Georgia,serif; color:#176b52 }
section { margin-top:clamp(44px,10vh,110px) }
small { color:#176b52; letter-spacing:.12em }
h1 { font-size:clamp(32px,6vw,48px); margin:8px 0; line-height:1.4 }
p { color:#526157 }
.tiptap { margin-top:32px; padding:20px 28px; min-height:220px; border:1px solid #d5ded7; border-radius:12px; background:white }
.tiptap:focus { outline:2px solid #176b52 }
button { color:white; background:#176b52; padding:12px 18px; border:0; border-radius:8px; cursor:pointer }
</style>
