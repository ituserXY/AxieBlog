<script setup lang="ts">
import { BookOpen, Search, Sun, Moon, PenLine, ArrowUp } from 'lucide-vue-next'
import './journal.css'
const dark = useCookie<boolean>('axie-dark', { default: () => false })
const route = useRoute()
const q = ref(String(route.query.q || ''))
const nav = [
  ['/', '首页'],
  ['/archive', '归档'],
  ['/about', '关于'],
]
</script>
<template>
  <div class="journal" :class="{ night: dark }">
    <header class="mast wrap">
      <a href="/" class="wordmark"><BookOpen />AxieBlog</a>
      <nav>
        <a v-for="[href, name] in nav" :key="href" :href="href" :class="{ active: route.path === href }">{{
          name
        }}</a>
      </nav>
      <form action="/search">
        <button aria-label="搜索"><Search /></button
        ><input name="q" v-model="q" maxlength="100" placeholder="搜索文章" aria-label="搜索文章" />
      </form>
      <button :aria-label="dark ? '浅色模式' : '深色模式'" @click="dark = !dark">
        <Sun v-if="dark" /><Moon v-else />
      </button>
      <a class="write" href="/studio"><PenLine />工作台</a>
    </header>
    <main class="wrap"><slot /></main>
    <footer class="wrap">
      © {{ new Date().getUTCFullYear() }} AxieBlog <a href="#">回到顶部 <ArrowUp /></a>
    </footer>
  </div>
</template>
