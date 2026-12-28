import 'reflect-metadata'
import { Controller, Get, Inject, Injectable, Module, ServiceUnavailableException } from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import { PrismaClient } from '@prisma/client'
import { mkdir, writeFile, unlink } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { join } from 'node:path'
import type { Readiness } from '@axie/contracts'

@Injectable()
class Database extends PrismaClient {
  async onModuleDestroy() { await this.$disconnect() }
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
      probeStorage()
    ])
    const checks = { database: database.status === 'fulfilled', storage: storage.status === 'fulfilled' }
    if (!checks.database || !checks.storage) {
      throw new ServiceUnavailableException({ status: 'unavailable', checks })
    }
    return { status: 'ready', checks }
  }
}

@Module({ controllers: [HealthController], providers: [Database] })
class AppModule {}

async function bootstrap() {
  const app = await NestFactory.create(AppModule)
  app.enableShutdownHooks()
  await app.listen(Number(process.env.API_PORT || 3001), '127.0.0.1')
}

void bootstrap()
