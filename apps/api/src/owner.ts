import { input, password } from '@inquirer/prompts'
import { hash } from '@node-rs/argon2'
import { PrismaClient } from '@prisma/client'

const db = new PrismaClient()
async function main() {
  if (await db.user.count()) throw Error('已存在站主，未修改账号。')
  const login = (await input({ message: '站主账号（1–64 字符）' })).trim()
  const secret = await password({ message: '密码（12–128 字符）' })
  if (!login || login.length > 64 || secret.length < 12 || secret.length > 128)
    throw Error('账号或密码长度不符合要求')
  if (secret !== (await password({ message: '再次输入密码' }))) throw Error('密码不一致')
  const passwordHash = await hash(secret, { memoryCost: 65536, timeCost: 3 })
  await db.user.create({ data: { login, passwordHash } })
  console.log('站主已创建，请访问 /studio')
}
main()
  .catch((error) => {
    console.error(error.message)
    process.exitCode = 1
  })
  .finally(() => db.$disconnect())
