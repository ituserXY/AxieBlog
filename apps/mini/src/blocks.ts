import type { Node } from './render'
export type Block = { type: 'text' | 'todo' | 'image'; value: string; checked?: boolean }
export function decode(doc: Node): Block[] {
  const blocks: Block[] = []
  for (const n of doc.content || []) {
    if (n.type === 'paragraph') blocks.push({ type: 'text', value: n.content?.[0]?.text || '' })
    else if (n.type === 'image') blocks.push({ type: 'image', value: String(n.attrs?.src) })
    else if (n.type === 'taskList') {
      for (const item of n.content || [])
        blocks.push({
          type: 'todo',
          value: item.content?.[0]?.content?.[0]?.text || '',
          checked: item.attrs?.checked === true,
        })
    } else throw new Error('该文档需在网页编辑')
  }
  return blocks
}
function paragraph(value: string): Node {
  return value ? { type: 'paragraph', content: [{ type: 'text', text: value }] } : { type: 'paragraph' }
}
export function encode(blocks: Block[]): Node {
  const content: Node[] = []
  for (const b of blocks) {
    if (b.type === 'text') content.push(paragraph(b.value))
    else if (b.type === 'image') content.push({ type: 'image', attrs: { src: b.value } })
    else {
      const last = content[content.length - 1]
      const task = { type: 'taskItem', attrs: { checked: !!b.checked }, content: [paragraph(b.value)] }
      if (last?.type === 'taskList') last.content!.push(task)
      else content.push({ type: 'taskList', content: [task] })
    }
  }
  return { type: 'doc', content }
}
