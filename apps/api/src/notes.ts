import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  Get,
  Inject,
  NotFoundException,
  Param,
  Patch,
  Post,
  Put,
  Req,
  StreamableFile,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common'
import { FileInterceptor } from '@nestjs/platform-express'
import { Prisma } from '@prisma/client'
import { randomUUID, createHash } from 'node:crypto'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import sharp from 'sharp'
import { z } from 'zod'
import { Database } from './db'
import { MiniAllowed, PrivateGuard, digest, type OwnerRequest } from './auth'
import { simpleDocument } from './simple'
import { content } from './content'
import { publish, preview, withdraw, publicFields } from './publication'

const id = z.uuid()
const revision = z.number().int().positive()
const title = z.string().max(200)
const empty = { type: 'doc', content: [{ type: 'paragraph' }] }
const meta = {
  post: { select: { ...publicFields, id: true, sourceRevision: true, live: true, generation: true } },
  id: true,
  parentId: true,
  title: true,
  revision: true,
  favorite: true,
  deletedAt: true,
  updatedAt: true,
}
type Tx = Prisma.TransactionClient

async function checkMove(
  tx: Tx,
  ownerId: string,
  source: string | null,
  target: string | null,
  batch?: string,
) {
  const rows = await tx.note.findMany({
    where: { ownerId, OR: [{ deletedAt: null }, ...(batch ? [{ batch }] : [])] },
    select: { id: true, parentId: true },
  })
  let depth = 0
  for (let cursor = target; cursor;) {
    const row = rows.find((n) => n.id === cursor)
    if (!row || cursor === source || ++depth >= 8) throw new BadRequestException('目录循环或层级超限')
    cursor = row.parentId
  }
  const height = (root: string): number =>
    1 + Math.max(0, ...rows.filter((n) => n.parentId === root).map((n) => height(n.id)))
  if (source && depth + height(source) > 8) throw new BadRequestException('目录最多八层')
}

@UseGuards(PrivateGuard)
@Controller('api/v1')
export class NotesController {
  constructor(@Inject(Database) private db: Database) {}

  private async write(req: OwnerRequest, run: (tx: Tx) => Promise<object>, body: unknown = req.body) {
    const key = req.owner + ':' + id.parse(req.get('Idempotency-Key'))
    const hash = digest(JSON.stringify([req.method, req.path, body]))
    return this.db.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT id FROM users WHERE id = ${req.owner}::uuid FOR UPDATE`
        const prior = await tx.mutation.findUnique({ where: { key } })
        if (prior) {
          if (prior.digest !== hash) throw new ConflictException('请求键已使用')
          return prior.result
        }
        const result = await run(tx)
        await tx.mutation.create({ data: { key, digest: hash, result: JSON.parse(JSON.stringify(result)) } })
        return result
      },
      { timeout: 15000 },
    )
  }

  @Post('notes/:id/preview')
  preview(@Req() req: OwnerRequest, @Param('id') key: string) {
    return preview(this.db, req.owner, id.parse(key), req.body)
  }

  @Post('notes/:id/publish')
  publish(@Req() req: OwnerRequest, @Param('id') key: string) {
    return this.write(req, (tx) => publish(tx, req.owner, id.parse(key), req.body))
  }

  @Post('posts/:id/withdraw')
  withdraw(@Req() req: OwnerRequest, @Param('id') key: string) {
    return this.write(req, (tx) => withdraw(tx, req.owner, id.parse(key), req.body))
  }

  @MiniAllowed()
  @Get('notes')
  list(@Req() req: OwnerRequest) {
    return this.db.note.findMany({
      where: { ownerId: req.owner, ...(req.mini ? { deletedAt: null } : {}) },
      select: meta,
      orderBy: { updatedAt: 'desc' },
    })
  }

  @MiniAllowed()
  @Get('notes/:id')
  async get(@Req() req: OwnerRequest, @Param('id') key: string) {
    const note = await this.db.note.findFirst({
      where: { id: id.parse(key), ownerId: req.owner, deletedAt: null },
      select: { ...meta, doc: true },
    })
    if (!note) throw new NotFoundException()
    return { ...note, editable: simpleDocument.safeParse(note.doc).success }
  }

  @MiniAllowed()
  @Post('notes')
  create(@Req() req: OwnerRequest, @Body() body: unknown) {
    const data = z
      .object({
        parentId: id.nullable().default(null),
        title: title.default(''),
        doc: z.unknown().optional(),
      })
      .parse(body)
    if (req.mini) simpleDocument.parse(data.doc ?? empty)
    const ownerId = req.owner
    return this.write(req, async (tx) => {
      await checkMove(tx, ownerId, null, data.parentId)
      return tx.note.create({
        data: {
          ownerId,
          parentId: data.parentId,
          title: data.title,
          ...(await content(tx, ownerId, data.doc ?? empty)),
        },
        select: meta,
      })
    })
  }

  @Get('notes/:id/versions')
  versions(@Req() req: OwnerRequest, @Param('id') key: string) {
    return this.db.version.findMany({
      where: { noteId: id.parse(key), note: { ownerId: req.owner, deletedAt: null } },
      select: { revision: true, title: true, createdAt: true },
      orderBy: { revision: 'desc' },
    })
  }

  @Post('notes/:id/versions/:rev/restore')
  revert(@Req() req: OwnerRequest, @Param('id') key: string, @Param('rev') rev: string) {
    return this.save(req, key, rev)
  }

  @MiniAllowed()
  @Post('notes/:id/append')
  append(@Req() req: OwnerRequest, @Param('id') key: string) {
    return this.save(req, key, undefined, true)
  }

  @MiniAllowed()
  @Put('notes/:id')
  save(@Req() req: OwnerRequest, @Param('id') key: string, @Param('rev') rev?: string, append = false) {
    const ownerId = req.owner
    return this.write(req, async (tx) => {
      const where = { id: id.parse(key), ownerId, deletedAt: null }
      const old = await tx.note.findFirst({ where })
      if (!old) throw new NotFoundException()
      if (old.revision !== revision.parse(req.body?.baseRevision))
        throw new ConflictException({ code: 'REVISION_CONFLICT', currentRevision: old.revision })
      if (req.mini && !append) {
        if (!simpleDocument.safeParse(old.doc).success) throw new ConflictException({ code: 'APPEND_ONLY' })
        simpleDocument.parse(req.body.doc)
      }
      const next = append
        ? {
            title: old.title,
            doc: {
              type: 'doc',
              content: [
                ...(old.doc as { content: unknown[] }).content,
                ...simpleDocument.parse(req.body.doc).content,
              ],
            },
          }
        : rev
          ? await tx.version.findUnique({
              where: {
                noteId_revision: { noteId: key, revision: revision.parse(Number(rev)) },
              },
            })
          : req.body
      if (!next) throw new NotFoundException()
      const last = await tx.version.findFirst({ where: { noteId: key }, orderBy: { revision: 'desc' } })
      if (
        last?.revision !== old.revision &&
        (rev || !last || old.revision === 2 || Date.now() - last.createdAt.getTime() >= 300000)
      )
        await tx.version.create({
          data: {
            noteId: key,
            revision: old.revision,
            title: old.title,
            doc: old.doc as Prisma.InputJsonObject,
          },
        })
      return tx.note.update({
        where,
        data: {
          title: title.parse(next.title),
          revision: { increment: 1 },
          ...(await content(tx, ownerId, next.doc)),
        },
        select: meta,
      })
    })
  }

  @MiniAllowed()
  @Post('notes/:id/favorite')
  favorite(@Req() req: OwnerRequest, @Param('id') key: string) {
    return this.change(req, key, 'favorite')
  }

  @Patch('notes/:id/:action')
  change(@Req() req: OwnerRequest, @Param('id') key: string, @Param('action') action: string) {
    const ownerId = req.owner
    return this.write(req, async (tx) => {
      const where = { id: id.parse(key), ownerId, deletedAt: null }
      if (!(await tx.note.count({ where }))) throw new NotFoundException()
      if (action === 'favorite')
        return tx.note.update({
          where,
          data: { favorite: z.boolean().parse(req.body?.favorite) },
          select: meta,
        })
      if (action !== 'move') throw new NotFoundException()
      const parentId = id.nullable().parse(req.body?.parentId)
      await checkMove(tx, ownerId, key, parentId)
      return tx.note.update({ where, data: { parentId }, select: meta })
    })
  }

  @Delete('notes/:id')
  remove(@Req() req: OwnerRequest, @Param('id') key: string) {
    const ownerId = req.owner
    return this.write(req, async (tx) => {
      const rows = await tx.note.findMany({
        where: { ownerId, deletedAt: null },
        select: { id: true, parentId: true },
      })
      if (!rows.some((n) => n.id === id.parse(key))) throw new NotFoundException()
      const ids = [key]
      for (const parent of ids) ids.push(...rows.filter((n) => n.parentId === parent).map((n) => n.id))
      if (await tx.post.count({ where: { noteId: { in: ids }, live: true } }))
        throw new ConflictException({ code: 'LIVE_POST' })
      return tx.note.updateMany({
        where: { ownerId, id: { in: ids } },
        data: { deletedAt: new Date(), batch: key },
      })
    })
  }

  @Post('notes/:id/restore')
  restore(@Req() req: OwnerRequest, @Param('id') key: string) {
    const ownerId = req.owner
    return this.write(req, async (tx) => {
      const row = await tx.note.findFirst({ where: { id: id.parse(key), ownerId } })
      if (!row?.batch) throw new NotFoundException()
      const batch = row.batch
      const root = await tx.note.findFirstOrThrow({ where: { id: batch, ownerId } })
      const parentId =
        root.parentId && (await tx.note.count({ where: { id: root.parentId, ownerId, deletedAt: null } }))
          ? root.parentId
          : null
      await checkMove(tx, ownerId, batch, parentId, batch)
      await tx.note.update({ where: { id: batch }, data: { parentId } })
      return tx.note.updateMany({ where: { batch, ownerId }, data: { batch: null, deletedAt: null } })
    })
  }

  @MiniAllowed()
  @Post('assets')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 10 * 1024 * 1024, files: 1 } }))
  async upload(@Req() req: OwnerRequest, @UploadedFile() file?: { buffer: Buffer }) {
    if (!file?.buffer) throw new BadRequestException()
    const image = sharp(file.buffer, { limitInputPixels: 24000000 })
    const info = await image.metadata().catch(() => null)
    if (!info || !['png', 'jpeg', 'webp'].includes(info.format)) throw new BadRequestException()
    const bytes = await image
      .rotate()
      .webp({ quality: 88 })
      .toBuffer()
      .catch(() => {
        throw new BadRequestException()
      })
    const root = process.env.UPLOAD_ROOT!
    await mkdir(root, { recursive: true })
    return this.write(
      req,
      async (tx) => {
        const key = randomUUID()
        await tx.asset.create({ data: { id: key, ownerId: req.owner } })
        await writeFile(join(root, key), bytes, { flag: 'wx' })
        return { src: '/api/v1/assets/' + key }
      },
      createHash('sha256').update(file.buffer).digest('hex'),
    )
  }

  @MiniAllowed()
  @Get('assets/:id')
  async image(@Req() req: OwnerRequest, @Param('id') key: string) {
    if (!(await this.db.asset.count({ where: { id: id.parse(key), ownerId: req.owner } })))
      throw new NotFoundException()
    const bytes = await readFile(join(process.env.UPLOAD_ROOT!, key)).catch(() => {
      throw new NotFoundException()
    })
    return new StreamableFile(bytes, { type: 'image/webp' })
  }
}
