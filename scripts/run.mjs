import { spawn } from 'node:child_process'
import { resolve } from 'node:path'

const commands = {
  owner: ['--filter', '@axie/api', 'exec', 'tsx', 'src/owner.ts'],
  dev: ['--parallel', '--filter', '@axie/web', '--filter', '@axie/api', 'dev'],
  migrate: ['--filter', '@axie/api', 'exec', 'prisma', 'migrate', 'deploy'],
  mini: ['--filter', '@axie/mini', 'dev']
}
const args = commands[process.argv[2]]
if (!args || !process.env.npm_execpath) throw Error('Run via pnpm')
process.env.UPLOAD_ROOT = resolve(process.env.UPLOAD_ROOT || 'data/uploads')
const child = spawn(process.execPath, [process.env.npm_execpath, ...args], { stdio: 'inherit' })
child.on('exit', code => { process.exitCode = code ?? 1 })
