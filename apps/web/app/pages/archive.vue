<script setup lang="ts">
import type { PostInfo } from '@axie/contracts'
const { data, error } = await useFetch<PostInfo[]>('/api/v1/public/archive')
const months = computed(() => [...new Set(data.value?.map((p) => p.publishedAt.slice(0, 7)))])
useSeoMeta({ title: '文章归档 · AxieBlog' })
</script>
<template>
  <Journal
    ><section class="paper">
      <small>ARCHIVE</small>
      <h1>文章归档</h1>
      <p v-if="error">归档暂不可用</p>
      <p v-else-if="!months.length">还没有公开文章。</p>
      <section v-for="m in months" :key="m">
        <h2>{{ m }}</h2>
        <a
          v-for="p in data?.filter((item) => item.publishedAt.startsWith(m))"
          class="category"
          :key="p.slug"
          :href="'/p/' + p.slug"
          >{{ p.title }} <time>{{ p.publishedAt.slice(5, 10) }}</time></a
        >
      </section>
    </section></Journal
  >
</template>
