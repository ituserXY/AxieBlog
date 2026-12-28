<script setup lang="ts">
import type { PostInfo } from '@axie/contracts'
import { ArrowUpRight, Pin, Flower2 } from 'lucide-vue-next'
const route = useRoute()
const q = String(route.query.q || '')
  .trim()
  .slice(0, 100)
const tag = String(route.params.tag || '')
const category = String(route.params.category || '')
const page = Math.max(1, Math.min(100000, Math.floor(Number(route.query.page) || 1)))
const home = route.path === '/' && page === 1 && !q
const title = q ? '搜索「' + q + '」' : tag ? '# ' + tag : category || '全部文章'
const { data, error } = await useFetch<{ items: PostInfo[]; total: number }>('/api/v1/public/posts', {
  query: { q, tag: tag || undefined, category: category || undefined, page },
})
const { data: archive } = await useFetch<PostInfo[]>('/api/v1/public/archive')
const categories = computed(() => [...new Set(archive.value?.map((p) => p.category))])
const tags = computed(() => [...new Set(archive.value?.flatMap((p) => p.tags))])
function link(n: number) {
  return route.path + '?page=' + n + (q ? '&q=' + encodeURIComponent(q) : '')
}
useSeoMeta({
  title: (home ? '山间有风，笔下有记' : title) + ' · AxieBlog',
  description: 'Axie 的个人博客，记录日常、技术与思考。',
})
</script>
<template>
  <Journal>
    <section v-if="home" class="hero">
      <Landscape />
      <div>
        <small>AXIE　 /　 JOURNAL</small>
        <h1>山间有风，笔下有记。</h1>
        <p>我是 Axie，记录技术、生活与思考。</p>
      </div>
    </section>
    <div class="columns">
      <section>
        <h2>
          {{ home ? '最新文章' : title }} <small>{{ data?.total || 0 }} 篇</small>
        </h2>
        <p v-if="error">文章暂时无法加载。<a href="/">重新打开首页</a></p>
        <div v-else-if="!data?.total" class="blank">
          <Flower2 />
          <h3>{{ home ? '还没有公开文章' : '没有匹配的文章' }}</h3>
          <a v-if="!home" href="/">查看全部文章 →</a>
          <p v-else>文章发布后会出现在这里。</p>
        </div>
        <article class="entry" v-for="item in data?.items" :key="item.slug">
          <div class="line">
            <span v-if="item.pinned"><Pin />置顶</span><time>{{ item.publishedAt.slice(0, 10) }}</time>
            <a :href="'/category/' + encodeURIComponent(item.category)">{{ item.category }}</a>
          </div>
          <h3>
            <a :href="'/p/' + item.slug">{{ item.title }} <ArrowUpRight /></a>
          </h3>
          <p>{{ item.summary }}</p>
          <div class="line">
            <a v-for="t in item.tags" :key="t" :href="'/tags/' + encodeURIComponent(t)"># {{ t }}</a>
          </div>
        </article>
        <div class="pager">
          <a v-if="page > 1" :href="link(page - 1)">← 上一页</a>
          <a v-if="page * 12 < (data?.total || 0)" :href="link(page + 1)">下一页 →</a>
        </div>
      </section>
      <aside>
        <h3>文章分类</h3>
        <a class="category" href="/"
          >全部文章 <span>{{ archive?.length || 0 }}</span></a
        >
        <a class="category" v-for="c in categories" :key="c" :href="'/category/' + encodeURIComponent(c)"
          >{{ c }} <span>{{ archive?.filter((p) => p.category === c).length }}</span></a
        >
        <h3 v-if="tags.length">标签</h3>
        <a class="chip" v-for="t in tags" :key="t" :href="'/tags/' + encodeURIComponent(t)"># {{ t }}</a>
        <a class="category more" href="/archive">按时间归档 <ArrowUpRight /></a>
      </aside></div
  ></Journal>
</template>
