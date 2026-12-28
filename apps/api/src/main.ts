import 'reflect-metadata'
import { Controller, Get, Inject, Module, ServiceUnavailableException } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import { ArgumentsHost, Catch } from '@nestjs/common'
import type { NestExpressApplication } from '@nestjs/platform-express'
import { ZodError } from 'zod'
import { Database } from './db'
import { WechatController } from './wechat'
import { PublicController } from './publication'
import { AuthController, PrivateGuard } from './auth'
import { NotesController } from './notes'
import { mkdir, writeFile, unlink } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { join } from 'node:path'
import type { Readiness } from '@axie/contracts'

@Catch(ZodError)
class InvalidRequest {
  catch(_: ZodError, host: ArgumentsHost) {
    host.switchToHttp().getResponse().status(400).json({ code: 'INVALID_INPUT' })
  }
}

async function probeStorage() {
  const root = process.env.UPLOAD_ROOT
  if (!root) throw new Error('Missing UPLOAD_ROOT')
  await mkdir(root, { recursive: true })
  const file = join(root, '.probe-' + randomUUID())
  await writeFile(file, '', { flag: 'wx' })
  await unlink(file)
}

@Controller('api/v1/health')
class HealthController {
  constructor(@Inject(Database) private readonly db: Database) {}

  @Get('ready')
  async ready(): Promise<Readiness> {
    const [database, storage] = await Promise.allSettled([
      this.db.$queryRaw`SELECT 1 FROM "users" LIMIT 0`,
      probeStorage(),
    ])
    const checks = { database: database.status === 'fulfilled', storage: storage.status === 'fulfilled' }
    if (!checks.database || !checks.storage) {
      throw new ServiceUnavailableException({ status: 'unavailable', checks })
    }
    return { status: 'ready', checks }
  }
}

@Module({
  controllers: [HealthController, AuthController, NotesController, PublicController, WechatController],
  providers: [Database, PrivateGuard],
})
class AppModule {}

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule)
  app.useBodyParser('json', { limit: '2mb' })
  app.use((_req: unknown, res: import('express').Response, next: () => void) => {
    res.set('Cache-Control', 'private, no-store')
    next()
  })
  app.useGlobalFilters(new InvalidRequest())
  app.enableShutdownHooks()
  await app.listen(Number(process.env.API_PORT || 3001), '127.0.0.1')
}

void bootstrap()
