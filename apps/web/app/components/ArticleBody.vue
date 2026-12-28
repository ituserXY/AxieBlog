<script setup lang="ts">
import { h, type VNodeChild } from 'vue'
import type { ArticleNode } from '@axie/contracts'
const props = defineProps<{ body: ArticleNode }>()
const zoom = ref('')
const copied = ref(''),
  message = ref('')
const tags: Record<string, string> = {
  paragraph: 'p',
  blockquote: 'blockquote',
  bulletList: 'ul',
  orderedList: 'ol',
  listItem: 'li',
  taskList: 'ul',
  taskItem: 'li',
  tableRow: 'tr',
  tableCell: 'td',
  tableHeader: 'th',
  hardBreak: 'br',
  horizontalRule: 'hr',
}
const marks: Record<string, string> = {
  bold: 'strong',
  italic: 'em',
  strike: 's',
  underline: 'u',
  code: 'code',
}
function render(n: ArticleNode, key: string): VNodeChild {
  const children = n.content?.map((c, i) => render(c, key + '-' + i)) || []
  switch (n.type) {
    case 'text':
      return n.marks?.reduce<VNodeChild>((child, m) => h(marks[m] || 'span', [child]), n.text) ?? n.text
    case 'heading':
      return h('h' + n.level, { id: key }, children)
    case 'table':
      return h('div', { class: 'scroll' }, [h('table', [h('tbody', children)])])
    case 'image':
      return h('button', { class: 'picture', onClick: () => (zoom.value = n.src!) }, [
        h('img', { src: n.src, alt: '文章插图', loading: 'lazy' }),
      ])
    case 'taskItem':
      return h('li', { class: 'task' }, [n.checked ? '☑ ' : '☐ ', ...children])
    case 'codeBlock':
      return h('pre', [
        h(
          'button',
          {
            onClick: async () => {
              try {
                await navigator.clipboard.writeText(n.content?.map((t) => t.text).join('') || '')
                message.value = '已复制'
              } catch {
                message.value = '请手动复制'
              }
              copied.value = key
              setTimeout(() => (copied.value = ''), 1800)
            },
          },
          copied.value === key ? message.value : '复制',
        ),
        h('code', children),
      ])
    default:
      return h(tags[n.type] || 'div', children)
  }
}
const Content = () => render(props.body, 'section')
</script>
<template>
  <div class="prose">
    <Content /><button
      v-if="zoom"
      class="lightbox"
      aria-label="关闭大图"
      @click="zoom = ''"
      @keydown.esc="zoom = ''"
    >
      <img :src="zoom" alt="文章插图" />
    </button>
  </div>
</template>
<style>
.prose {
  line-height: 1.95;
  overflow-wrap: anywhere;
  font-size: 17px;
}
.prose :is(h1, h2, h3) {
  scroll-margin-top: 90px;
  line-height: 1.45;
  margin: 1.6em 0 0.65em;
}
.prose p {
  white-space: pre-wrap;
}
.prose blockquote {
  border-left: 3px solid #75a793;
  padding-left: 1em;
  margin-inline: 0;
}
.prose pre {
  padding: 18px;
  background: #162e29;
  color: #e3f1ec;
  border-radius: 10px;
  overflow: auto;
}
.prose pre button {
  float: right;
  color: white;
  background: #32524a;
  padding: 6px 12px;
  border: none;
  border-radius: 6px;
  cursor: pointer;
}
.prose .scroll {
  overflow: auto;
}
.prose table {
  border-collapse: collapse;
  width: 100%;
}
.prose :is(td, th) {
  padding: 4px 12px;
  border: 1px solid #879a9655;
  min-width: 85px;
}
.prose .task {
  list-style: none;
}
.prose .task p {
  display: inline;
}
.prose img {
  max-width: 100%;
  border-radius: 10px;
}
.prose .picture {
  padding: 0;
  border: none;
  background: none;
  cursor: zoom-in;
}
.prose .lightbox {
  position: fixed;
  inset: 0;
  z-index: 12;
  background: #000c;
  display: grid;
  place-items: center;
  width: 100%;
  cursor: zoom-out;
  border: 0;
}
.prose .lightbox img {
  max-height: 90vh;
}
</style>
