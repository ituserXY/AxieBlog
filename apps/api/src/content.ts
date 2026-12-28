import { BadRequestException } from '@nestjs/common'
import { Prisma } from '@prisma/client'
import { z } from 'zod'

const types = new Set(
  'paragraph text heading hardBreak horizontalRule blockquote codeBlock orderedList bulletList listItem taskList taskItem table tableRow tableHeader tableCell image'.split(
    ' ',
  ),
)
const marks = new Set('bold italic underline strike code link'.split(' '))
const fields = new Set(
  'level start type language checked colspan rowspan colwidth align src alt title width height'.split(' '),
)
const record = z.record(z.string(), z.unknown())
const node = z
  .object({
    type: z.string(),
    attrs: record.optional(),
    text: z.string().optional(),
    marks: z.array(z.object({ type: z.string(), attrs: record.optional() })).optional(),
    content: z.array(z.unknown()).optional(),
  })
  .strict()

export async function content(tx: Prisma.TransactionClient, ownerId: string, raw: unknown) {
  const assets = new Set<string>()
  const text: string[] = []
  const invalid = () => {
    throw new BadRequestException('不支持的文档格式')
  }
  function walk(value: unknown, depth = 0) {
    if (depth > 32) invalid()
    const n = node.parse(value)
    if (depth === 0 ? n.type !== 'doc' || !n.content?.length : !types.has(n.type)) invalid()
    if (n.type === 'text' && !n.text) invalid()
    if (n.text) text.push(n.text)
    for (const [key, attr] of Object.entries(n.attrs || {})) {
      if (
        !fields.has(key) ||
        (attr !== null &&
          typeof attr === 'object' &&
          !(key === 'colwidth' && Array.isArray(attr) && attr.every(Number.isFinite)))
      )
        invalid()
    }
    if (n.type === 'heading' && ![1, 2, 3].includes(Number(n.attrs?.level))) invalid()
    if (n.type === 'image') {
      const src = String(n.attrs?.src)
      if (!/^\/api\/v1\/assets\/[a-f0-9-]{36}$/.test(src)) invalid()
      assets.add(z.uuid().parse(src.split('/').pop()))
    }
    for (const mark of n.marks || []) {
      if (!marks.has(mark.type)) invalid()
      if (mark.type === 'link') {
        z.object({
          href: z.string().regex(/^https?:\/\//i),
          target: z.literal('_blank').nullish(),
          rel: z.string().nullish(),
          class: z.string().nullish(),
          title: z.string().nullish(),
        })
          .strict()
          .parse(mark.attrs)
      } else if (mark.attrs && Object.keys(mark.attrs).length) invalid()
    }
    for (const child of n.content || []) walk(child, depth + 1)
  }
  walk(raw)
  if (assets.size && (await tx.asset.count({ where: { ownerId, id: { in: [...assets] } } })) !== assets.size)
    throw new BadRequestException('图片不可用')
  return { text: text.join(' '), doc: raw as Prisma.InputJsonObject }
}
