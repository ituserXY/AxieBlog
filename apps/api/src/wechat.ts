import {
  Body,
  Controller,
  Get,
  Post,
  Inject,
  Req,
  UseGuards,
  ConflictException,
  UnauthorizedException,
  ServiceUnavailableException,
  HttpException,
  ForbiddenException,
} from '@nestjs/common'
import { randomBytes } from 'node:crypto'
import { verify } from '@node-rs/argon2'
import { z } from 'zod'
import { digest, PrivateGuard, type OwnerRequest } from './auth'
import { Database } from './db'

function configuration() {
  const appid = process.env.WECHAT_APP_ID
  const secret = process.env.WECHAT_APP_SECRET
  if (!appid || !secret) throw new ServiceUnavailableException('微信登录未配置')
  return { appid, secret }
}
async function exchange(code: string) {
  const { appid, secret } = configuration()
  const params = new URLSearchParams({ appid, secret, js_code: code, grant_type: 'authorization_code' })
  const data = await fetch('https://api.weixin.qq.com/sns/jscode2session?' + params, {
    signal: AbortSignal.timeout(6000),
    redirect: 'error',
  })
    .then(async (r) => (r.ok ? await r.json() : null))
    .catch(() => null)
  if (!data) throw new ServiceUnavailableException('微信服务暂不可用')
  const identity = z.object({ openid: z.string().min(1), errcode: z.literal(0).optional() }).safeParse(data)
  if (!identity.success) throw new UnauthorizedException()
  return digest(appid + ':' + identity.data.openid)
}

@Controller('api/v1/auth')
export class WechatController {
  constructor(@Inject(Database) private db: Database) {}
  private calls = new Map<string, number[]>()
  private limit(group: string, max: number) {
    const now = Date.now()
    const recent = (this.calls.get(group) || []).filter((t) => now - t < 60000)
    if (recent.length >= max) throw new HttpException('请稍后再试', 429)
    this.calls.set(group, [...recent, now])
  }
  @Get('binding')
  @UseGuards(PrivateGuard)
  async status(@Req() req: OwnerRequest) {
    const row = await this.db.wechatBinding.findUnique({
      where: { userId: req.owner },
      select: { createdAt: true },
    })
    return {
      configured: !!(process.env.WECHAT_APP_ID && process.env.WECHAT_APP_SECRET),
      bound: !!row,
      createdAt: row?.createdAt,
    }
  }
  @Post('bind-codes')
  @UseGuards(PrivateGuard)
  async manage(@Req() req: OwnerRequest, @Body() raw: unknown) {
    this.limit('password', 6)
    const { password, unlink } = z
      .object({ password: z.string().max(128), unlink: z.boolean().default(false) })
      .parse(raw)
    const userId = req.owner
    const owner = await this.db.user.findUniqueOrThrow({ where: { id: userId } })
    if (!(await verify(owner.passwordHash, password))) throw new ForbiddenException('密码错误')
    return this.db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM users WHERE id=${userId}::uuid FOR UPDATE`
      await tx.bindChallenge.deleteMany({ where: { userId } })
      if (unlink) {
        await tx.wechatBinding.deleteMany({ where: { userId } })
        await tx.session.deleteMany({ where: { userId, mini: true } })
        return { bound: false }
      }
      configuration()
      if (await tx.wechatBinding.count({ where: { userId } })) throw new ConflictException('已有绑定')
      const code = randomBytes(6).toString('hex').toUpperCase()
      const expires = new Date(Date.now() + 300000)
      await tx.bindChallenge.create({ data: { userId, digest: digest(code), expires } })
      return { code, expires }
    })
  }
  @Post('wechat')
  async login(@Body() raw: unknown) {
    this.limit('wechat', 30)
    const { code, bindCode } = z
      .object({
        code: z.string().min(1).max(256),
        bindCode: z
          .string()
          .trim()
          .toUpperCase()
          .regex(/^[A-F0-9]{12}$/)
          .optional(),
      })
      .strict()
      .parse(raw)
    if (bindCode) this.limit('binding', 8)
    const identity = await exchange(code)
    return this.db.$transaction(async (tx) => {
      const user = await tx.user.findFirst({ select: { id: true } })
      if (!user) throw new ForbiddenException()
      const userId = user.id
      await tx.$queryRaw`SELECT id FROM users WHERE id=${userId}::uuid FOR UPDATE`
      const existing = await tx.wechatBinding.findUnique({ where: { userId } })
      if (bindCode) {
        if (existing) throw new ConflictException('已有绑定')
        const used = await tx.bindChallenge.deleteMany({
          where: { userId, digest: digest(bindCode), expires: { gt: new Date() } },
        })
        if (used.count !== 1) throw new ForbiddenException('绑定码无效或已过期')
        await tx.wechatBinding.create({ data: { userId, identity } })
      } else if (existing?.identity !== identity) throw new ForbiddenException('请先绑定站主微信')
      const token = randomBytes(32).toString('hex')
      const expires = new Date(Date.now() + 12 * 3600000)
      await tx.session.deleteMany({ where: { userId, mini: true } })
      await tx.session.create({ data: { userId, mini: true, token: digest(token), expires } })
      return { token, expires }
    })
  }
}
