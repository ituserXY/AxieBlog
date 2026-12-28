<script setup lang="ts">
import type { Article, ArticleNode } from '@axie/contracts'
import { Link2 } from 'lucide-vue-next'
const slug = String(useRoute().params.slug)
if (!/^[a-z0-9-]+$/.test(slug)) throw createError({ statusCode: 404 })
const { data, error } = await useFetch<Article>('/api/v1/public/posts/' + slug)
if (!data.value)
  throw createError({
    statusCode: error.value?.statusCode === 404 ? 404 : 503,
    statusMessage: 'Article unavailable',
  })
const post = data.value
function plain(n: ArticleNode): string {
  return n.text ?? n.content?.map(plain).join('') ?? ''
}
const toc = post.body.content
  ?.map((n, i) => ({ id: '#section-' + i, label: n.type === 'heading' ? plain(n) : '' }))
  .filter((n) => n.label)
const copy = ref('复制链接')
async function share() {
  try {
    await navigator.clipboard.writeText(location.origin + location.pathname)
    copy.value = '链接已复制'
  } catch {
    copy.value = '请复制地址栏链接'
  }
}
useSeoMeta({
  title: post.title + ' · AxieBlog',
  description: post.summary,
  ogTitle: post.title,
  ogDescription: post.summary,
  ogType: 'article',
})
</script>
<template>
  <Journal>
    <div class="columns reading">
      <article>
        <div class="line">
          <a :href="'/category/' + encodeURIComponent(post.category)">{{ post.category }}</a> ·
          {{ post.publishedAt.slice(0, 10) }} ·
          {{ Math.max(1, Math.ceil(plain(post.body).length / 400)) }} 分钟阅读
        </div>
        <h1>{{ post.title }}</h1>
        <div class="line">
          <a v-for="tag in post.tags" :key="tag" :href="'/tags/' + encodeURIComponent(tag)"># {{ tag }}</a>
          <button @click="share"><Link2 /> {{ copy }}</button>
        </div>
        <details v-if="toc?.length" class="phone">
          <summary>文章目录</summary>
          <a v-for="t in toc" :key="t.id" :href="t.id">{{ t.label }}</a>
        </details>
        <ArticleBody :body="post.body" />
        <p>最后更新于 {{ post.updatedAt.slice(0, 10) }}</p>
        <div class="pager">
          <a v-if="post.previous" :href="'/p/' + post.previous.slug">← {{ post.previous.title }}</a
          ><a v-if="post.next" :href="'/p/' + post.next.slug">{{ post.next.title }} →</a>
        </div>
      </article>
      <aside>
        <h3 v-if="toc?.length">文章目录</h3>
        <a v-for="t in toc" :key="t.id" class="category" :href="t.id">{{ t.label }}</a
        ><a class="category more" href="/">← 返回首页</a>
      </aside>
    </div>
  </Journal>
</template>
