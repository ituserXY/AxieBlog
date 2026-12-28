import {
  Body,
  CanActivate,
  Controller,
  ExecutionContext,
  ForbiddenException,
  Get,
  HttpException,
  Inject,
  Injectable,
  Post,
  Req,
  Res,
  SetMetadata,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common'
import { verify } from '@node-rs/argon2'
import { createHash, randomBytes } from 'node:crypto'
import type { Request, Response } from 'express'
import { z } from 'zod'
import { Database } from './db'

export type OwnerRequest = Request & { owner: string; token: string; mini: boolean }
const miniAccess = Symbol('miniAccess')
export const MiniAllowed = () => SetMetadata(miniAccess, true)
export const digest = (input: string) => createHash('sha256').update(input).digest('hex')
const ttl = 7 * 86400000
const site = new URL(process.env.SITE_URL || 'http://localhost:3000')
const cookie = { httpOnly: true, sameSite: 'strict' as const, secure: site.protocol === 'https:', path: '/' }

function checkOrigin(req: Request) {
  if (req.method !== 'GET' && (req.get('origin') !== site.origin || req.get('x-axie') !== 'studio'))
    throw new ForbiddenException()
}

@Injectable()
export class PrivateGuard implements CanActivate {
  constructor(@Inject(Database) private db: Database) {}
  async canActivate(ctx: ExecutionContext) {
    const req = ctx.switchToHttp().getRequest<OwnerRequest>()
    const bearer = req.get('authorization')
    const mini = bearer !== undefined
    if (!mini) checkOrigin(req)
    const raw = mini
      ? bearer.match(/^Bearer ([a-f0-9]{64})$/)?.[1]
      : req.headers.cookie?.match(/(?:^|; *)axie=([a-f0-9]{64})(?:;|$)/)?.[1]
    if (!raw) throw new UnauthorizedException()
    const token = digest(raw)
    const session = await this.db.session.findUnique({ where: { token } })
    if (!session || session.mini !== mini || session.expires <= new Date()) throw new UnauthorizedException()
    if (mini && !Reflect.getMetadata(miniAccess, ctx.getHandler())) throw new ForbiddenException()
    req.mini = mini
    req.owner = session.userId
    req.token = token
    return true
  }
}

@Controller('api/v1/auth')
export class AuthController {
  constructor(@Inject(Database) private db: Database) {}
  private attempts: number[] = []

  @Post('login')
  async login(@Body() body: unknown, @Req() req: Request, @Res({ passthrough: true }) res: Response) {
    checkOrigin(req)
    this.attempts = this.attempts.filter((time) => time > Date.now() - 60000)
    if (this.attempts.length >= 8) throw new HttpException('稍后再试', 429)
    this.attempts.push(Date.now())
    const data = z.object({ login: z.string().trim().max(64), password: z.string().max(128) }).parse(body)
    const user = await this.db.user.findFirst()
    if (!user || !(await verify(user.passwordHash, data.password)) || user.login !== data.login)
      throw new UnauthorizedException()
    this.attempts = []
    const raw = randomBytes(32).toString('hex')
    await this.db.session.deleteMany({ where: { expires: { lte: new Date() } } })
    await this.db.session.create({
      data: { token: digest(raw), userId: user.id, expires: new Date(Date.now() + ttl) },
    })
    res.cookie('axie', raw, { ...cookie, maxAge: ttl })
    return { login: user.login }
  }

  @UseGuards(PrivateGuard)
  @MiniAllowed()
  @Get('me')
  me(@Req() req: OwnerRequest) {
    return this.db.user.findUniqueOrThrow({ where: { id: req.owner }, select: { login: true } })
  }

  @UseGuards(PrivateGuard)
  @MiniAllowed()
  @Post('logout')
  async logout(@Req() req: OwnerRequest, @Res({ passthrough: true }) res: Response) {
    await this.db.session.deleteMany({ where: { token: req.token } })
    if (!req.mini) res.clearCookie('axie', cookie)
    return { ok: true }
  }
}
