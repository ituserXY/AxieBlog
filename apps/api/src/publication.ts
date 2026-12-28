import {
  BadRequestException,
  ConflictException,
  Controller,
  Get,
  Inject,
  NotFoundException,
  Param,
  Query,
  StreamableFile,
} from '@nestjs/common'
import { Prisma } from '@prisma/client'
import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { z } from 'zod'
import type { ArticleNode } from '@axie/contracts'
import { Database } from './db'
import { digest } from './auth'

type Tx = Prisma.TransactionClient
export const publicFields = {
  title: true,
  summary: true,
  slug: true,
  category: true,
  tags: true,
  pinned: true,
  publishedAt: true,
  updatedAt: true,
} as const
const label = z
  .string()
  .trim()
  .min(1)
  .max(32)
  .regex(/^[\p{L}\p{N}._+# -]+$/u)
  .refine((s) => s !== '.' && s !== '..')
const options = z.object({
  baseRevision: z.number().int().positive(),
  generation: z.number().int().nonnegative(),
  slug: z
    .string()
    .trim()
    .max(72)
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
  category: label,
  tags: z
    .array(label)
    .max(8)
    .transform((a) => [...new Set(a)]),
  pinned: z.boolean(),
  summary: z.string().trim().max(240),
})

// Copy only visible content. Editor attributes, links and private identifiers are never passed through.
type Raw = {
  type: string
  attrs?: Record<string, unknown>
  text?: string
  marks?: { type: string }[]
  content?: Raw[]
}
function render(raw: Raw, image: (src: string) => string, text: string[]): ArticleNode {
  const n: ArticleNode = { type: raw.type }
  if (raw.type === 'image') n.src = image(String(raw.attrs?.src))
  if (raw.type === 'heading') n.level = Number(raw.attrs?.level)
  if (raw.type === 'taskItem') n.checked = raw.attrs?.checked === true
  if (raw.type === 'text') {
    n.text = raw.text!
    text.push(n.text)
    n.marks =
      raw.marks
        ?.map((m) => m.type)
        .filter((k) => ['bold', 'italic', 'underline', 'strike', 'code'].includes(k)) || []
  }
  if (raw.content) n.content = raw.content.map((child) => render(child, image, text))
  return n
}

async function prepare(tx: Tx, ownerId: string, noteId: string, input: unknown) {
  const config = options.parse(input)
  const note = await tx.note.findFirst({
    where: { id: noteId, ownerId, deletedAt: null },
    include: { post: { select: { generation: true, slug: true } } },
  })
  if (!note) throw new NotFoundException()
  if (note.revision !== config.baseRevision || (note.post?.generation ?? 0) !== config.generation)
    throw new ConflictException('笔记或发布状态已变化，请关闭并重新打开。')
  if (note.post && note.post.slug !== config.slug) throw new BadRequestException('永久链接不可修改')
  if (!note.post && (await tx.post.count({ where: { slug: config.slug } })))
    throw new ConflictException('该永久链接已被占用')
  const title = note.title.trim()
  if (!title) throw new BadRequestException('请先填写笔记标题')
  const images = new Set<string>(),
    fragments: string[] = []
  const body = render(
    note.doc as Raw,
    (src) => {
      images.add(src)
      return src
    },
    fragments,
  )
  const text = fragments.join(' ').trim()
  if (!text && !images.size) throw new BadRequestException('正文不能为空')
  const summary = config.summary || Array.from(text).slice(0, 120).join('')
  const fields = { ...config, title, summary }
  const token = digest(JSON.stringify({ noteId, fields, body }))
  return { note, body, fields, images: [...images], text, token }
}
export async function preview(tx: Tx, owner: string, id: string, input: unknown) {
  const { fields, body, images, token } = await prepare(tx, owner, id, input)
  return { ...fields, body, images, token }
}
export async function publish(tx: Tx, owner: string, id: string, input: unknown) {
  const { token, approved } = z.object({ token: z.string(), approved: z.array(z.string()) }).parse(input)
  const p = await prepare(tx, owner, id, input)
  if (token !== p.token) throw new ConflictException('预览已失效')
  if (approved.length !== p.images.length || p.images.some((src) => !approved.includes(src)))
    throw new BadRequestException('请逐一确认图片')
  const { slug, title, category, tags, pinned, summary } = p.fields
  const paths = new Map<string, string>()
  const images: { id: string; data: Buffer }[] = []
  let bytes = 0
  for (const src of p.images) {
    const key = z.uuid().parse(src.split('/').pop())
    if (!(await tx.asset.count({ where: { id: key, ownerId: owner } })))
      throw new BadRequestException('图片无效')
    const data = await readFile(join(process.env.UPLOAD_ROOT!, key)).catch(() => {
      throw new BadRequestException('无法读取图片')
    })
    bytes += data.byteLength
    if (bytes > 24 * 1024 * 1024) throw new BadRequestException('单篇图片总量超过 24 MiB')
    const publicId = randomUUID()
    paths.set(src, '/api/v1/public/posts/' + slug + '/assets/' + publicId)
    images.push({ id: publicId, data })
  }
  const body = render(p.note.doc as Raw, (s) => paths.get(s)!, [])
  const data = {
    title,
    category,
    tags,
    pinned,
    summary,
    live: true,
    body: body as Prisma.InputJsonObject,
    text: p.text,
    sourceRevision: p.note.revision,
  }
  if (pinned)
    await tx.post.updateMany({
      where: { pinned: true, live: true, NOT: { noteId: id } },
      data: { pinned: false, generation: { increment: 1 } },
    })
  const result = await tx.post.upsert({
    where: { noteId: id },
    create: { ...data, slug, noteId: id, images: { create: images } },
    update: { ...data, generation: { increment: 1 }, images: { deleteMany: {}, create: images } },
    select: { slug: true, sourceRevision: true },
  })
  const revision = p.note.revision
  await tx.version.upsert({
    where: { noteId_revision: { noteId: id, revision } },
    update: {},
    create: {
      noteId: id,
      revision,
      title: p.note.title,
      doc: p.note.doc as Prisma.InputJsonObject,
    },
  })
  return result
}
export async function withdraw(tx: Tx, ownerId: string, id: string, input: unknown) {
  const { generation } = z.object({ generation: z.number().int().positive() }).parse(input)
  const { count } = await tx.post.updateMany({
    where: { id, live: true, generation, note: { ownerId } },
    data: { live: false, pinned: false, generation: { increment: 1 } },
  })
  if (!count) throw new ConflictException('发布状态已变化')
  await tx.publicImage.deleteMany({ where: { postId: id } })
  return { ok: true }
}

@Controller('api/v1/public')
export class PublicController {
  constructor(@Inject(Database) private db: Database) {}
  @Get('posts')
  async list(@Query() query: unknown) {
    const { page, q, tag, category } = z
      .object({
        page: z.coerce.number().int().min(1).max(100000).default(1),
        q: z.string().trim().max(100).default(''),
        tag: label.optional(),
        category: label.optional(),
      })
      .parse(query)
    const term = { contains: q.replace(/[\\%_]/g, '\\$&'), mode: 'insensitive' as const }
    const where: Prisma.PostWhereInput = {
      live: true,
      category,
      tags: tag ? { has: tag } : undefined,
      OR: q ? [{ title: term }, { summary: term }, { text: term }] : undefined,
    }
    const [items, total] = await this.db.$transaction([
      this.db.post.findMany({
        where,
        select: publicFields,
        take: 12,
        skip: (page - 1) * 12,
        orderBy: [{ pinned: 'desc' }, { publishedAt: 'desc' }, { slug: 'asc' }],
      }),
      this.db.post.count({ where }),
    ])
    return { items, total, page }
  }
  @Get('archive')
  archive() {
    return this.db.post.findMany({
      where: { live: true },
      select: { slug: true, title: true, publishedAt: true, updatedAt: true, tags: true, category: true },
      orderBy: [{ publishedAt: 'desc' }, { slug: 'asc' }],
    })
  }
  @Get('posts/:slug')
  async article(@Param('slug') slug: string) {
    const post = await this.db.post.findFirst({
      where: { slug, live: true },
      select: { ...publicFields, body: true },
    })
    if (!post) throw new NotFoundException()
    const adjacent = (older: boolean) =>
      this.db.post.findFirst({
        where: { live: true, publishedAt: older ? { lt: post.publishedAt } : { gt: post.publishedAt } },
        select: { slug: true, title: true },
        orderBy: { publishedAt: older ? 'desc' : 'asc' },
      })
    const [previous, next] = await Promise.all([adjacent(true), adjacent(false)])
    return { ...post, previous, next }
  }
  @Get('posts/:slug/assets/:id')
  async image(@Param('slug') slug: string, @Param('id') id: string) {
    if (!z.uuid().safeParse(id).success) throw new NotFoundException()
    const img = await this.db.publicImage.findFirst({
      where: { id, post: { slug, live: true } },
      select: { data: true },
    })
    if (!img) throw new NotFoundException()
    return new StreamableFile(img.data, { type: 'image/webp' })
  }
}
