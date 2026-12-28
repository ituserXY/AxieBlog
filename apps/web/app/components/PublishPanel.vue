<script setup lang="ts">
import type { Publication, ArticleNode } from '@axie/contracts'
const props = defineProps<{
  note: { id: string; title: string; revision: number; post: Publication | null }
  request: <T>(path: string, method: string, data: unknown) => Promise<T>
}>()
const emit = defineEmits(['close', 'done'])
const post = props.note.post
const form = reactive({
  slug: post?.slug ?? 'post-' + crypto.randomUUID().slice(0, 8),
  category: post?.category ?? '随笔',
  tags: post?.tags.join('，') ?? '',
  summary: post?.summary ?? '',
  pinned: post?.pinned ?? false,
})
const data = computed(() => ({
  ...form,
  tags: form.tags
    .split(/[,，]/)
    .map((t) => t.trim())
    .filter(Boolean),
  baseRevision: props.note.revision,
  generation: post?.generation ?? 0,
}))
type Preview = { title: string; summary: string; images: string[]; body: ArticleNode; token: string }
const preview = ref<Preview>(),
  approved = ref<string[]>([]),
  busy = ref(false),
  error = ref('')
async function run(mode: 'preview' | 'publish' | 'withdraw') {
  if (busy.value) return
  if (mode === 'withdraw' && !confirm('撤回后文章和公开图片将无法访问。私人笔记仍会保留，确定撤回？')) return
  busy.value = true
  error.value = ''
  try {
    const base = 'notes/' + props.note.id + '/'
    if (mode === 'preview') {
      approved.value = []
      preview.value = await props.request<Preview>(base + 'preview', 'POST', data.value)
      return
    }
    if (mode === 'withdraw')
      await props.request('posts/' + post!.id + '/withdraw', 'POST', { generation: post!.generation })
    else
      await props.request(base + 'publish', 'POST', {
        ...data.value,
        approved: approved.value,
        token: preview.value!.token,
      })
    emit('done')
  } catch (e: any) {
    error.value = e.message === '请求失败' ? '请检查链接、分类与标签格式。' : e.message
  } finally {
    busy.value = false
  }
}
</script>
<template>
  <div class="overlay">
    <section class="dialog publish" role="dialog" aria-label="文章发布">
      <button style="float: right" :disabled="busy" @click="emit('close')">关闭</button>
      <h3>{{ preview ? '发布预览' : post?.live ? '发布管理' : '发布到博客' }}</h3>
      <form v-if="!preview" @submit.prevent="run('preview')">
        <p v-if="post?.live">
          <a :href="'/p/' + post.slug" target="_blank">查看已公开的 v{{ post.sourceRevision }} ↗</a>
        </p>
        <label
          >永久链接 · /p/<input
            v-model.trim="form.slug"
            :disabled="!!post"
            pattern="[a-z0-9]+(-[a-z0-9]+)*"
            maxlength="72"
            required
        /></label>
        <small>仅限小写字母、数字和连字符，发布后固定。</small>
        <label>分类<input v-model="form.category" required maxlength="32" /></label>
        <label>标签<input v-model="form.tags" placeholder="用逗号分隔，最多 8 个" /></label>
        <label
          >摘要<textarea v-model="form.summary" maxlength="240" placeholder="留空将自动截取正文"></textarea>
        </label>
        <label><input type="checkbox" v-model="form.pinned" /> 首页置顶（替换原置顶文章）</label>
        <div class="buttons">
          <button class="primary" :disabled="busy">生成预览</button>
          <button v-if="post?.live" type="button" :disabled="busy" @click="run('withdraw')">撤回文章</button>
        </div>
      </form>
      <template v-else>
        <small>v{{ note.revision }} · {{ form.category }} · {{ form.tags }} · /p/{{ form.slug }}</small>
        <h2>{{ preview.title }}</h2>
        <p>摘要 · {{ preview.summary }}</p>
        <ArticleBody :body="preview.body" />
        <hr />
        <p>只公开当前版本，子文档不会发布。正文链接仅保留可见文字。</p>
        <label v-for="(src, i) in preview.images" :key="src" class="consent"
          ><input type="checkbox" v-model="approved" :value="src" /><img :src="src" alt="" />允许公开图片
          {{ i + 1 }}</label
        >
        <div class="buttons">
          <button :disabled="busy" @click="preview = undefined">返回设置</button>
          <button
            class="primary"
            :disabled="busy || approved.length !== preview.images.length"
            @click="run('publish')"
          >
            {{ post?.live ? '确认更新' : '确认发布' }}
          </button>
        </div>
      </template>
      <p v-if="error" role="alert">{{ error }}</p>
    </section>
  </div>
</template>
<style scoped>
.publish.dialog {
  width: min(690px, 95%);
  max-height: 90dvh;
  padding: 26px;
  overflow-wrap: anywhere;
}
.publish label {
  display: block;
  margin-top: 14px;
}
.publish input:not([type='checkbox']),
.publish textarea {
  display: block;
  border: 1px solid #cad6cd;
  border-radius: 6px;
  padding: 9px;
  width: 100%;
  margin-top: 4px;
  font: inherit;
}
.publish textarea {
  min-height: 90px;
}
.publish a {
  color: #176b52;
}
.publish .consent,
.buttons {
  display: flex;
  align-items: center;
  gap: 12px;
}
.buttons {
  margin-top: 20px;
}
.buttons button {
  margin: 0;
}
.consent img {
  width: 64px;
  height: 54px;
  object-fit: contain;
}
</style>
