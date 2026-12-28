import { base, privatePhoto } from './api'
import type { ArticleNode } from '@axie/contracts'
export type Node = Omit<ArticleNode, 'marks' | 'content'> & {
  attrs?: Record<string, unknown>
  marks?: (string | { type: string })[]
  content?: Node[]
}
type Rich =
  { type: 'text'; text: string } | { name: string; attrs?: Record<string, string>; children?: Rich[] }
const tags: Record<string, string> = {
  paragraph: 'p',
  heading: 'h3',
  codeBlock: 'pre',
  orderedList: 'ol',
  bulletList: 'ul',
  listItem: 'li',
  blockquote: 'blockquote',
  taskList: 'ul',
  taskItem: 'li',
  table: 'table',
  tableRow: 'tr',
  tableHeader: 'th',
  tableCell: 'td',
  hardBreak: 'br',
  horizontalRule: 'hr',
}
const style: Record<string, string> = {
  p: 'margin:0 0 12px',
  pre: 'padding:12px;background:#193e35;color:white;white-space:pre-wrap',
  blockquote: 'border-left:3px solid #8db39b;padding-left:10px',
  table: 'border-collapse:collapse;width:100%',
  th: 'border:1px solid #acc4b6;padding:5px',
  td: 'border:1px solid #acc4b6;padding:5px',
}
export async function rich(doc: Node, privateMode = false) {
  async function render(n: Node): Promise<Rich> {
    if (n.type === 'image') {
      const path = String(n.src || n.attrs?.src || '')
      try {
        const src = privateMode ? await privatePhoto(path) : base + path
        return { name: 'img', attrs: { src, style: 'max-width:100%;height:auto;border-radius:8px' } }
      } catch {
        return { type: 'text', text: '[图片加载失败]' }
      }
    }
    if (n.type === 'text') {
      let result: Rich = { type: 'text', text: n.text || '' }
      for (const mark of n.marks || []) {
        const type = typeof mark === 'string' ? mark : mark.type
        const name = (
          { bold: 'strong', italic: 'em', underline: 'u', strike: 's', code: 'code' } as Record<
            string,
            string
          >
        )[type]
        if (name) result = { name, children: [result] }
      }
      return result
    }
    const name = tags[n.type] || 'div'
    const children: Rich[] = []
    if (n.type === 'taskItem')
      children.push({ type: 'text', text: (n.checked ?? n.attrs?.checked) ? '☑ ' : '☐ ' })
    for (const c of n.content || []) children.push(await render(c))
    return { name, attrs: { style: style[name] || '' }, children }
  }
  return [await render(doc)]
}
