import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { writeFileSync } from 'node:fs'
import { validate } from './bridge.js'

const args = process.argv.slice(2)
const bundle = args[0] === '--bundle'
if (bundle) args.shift()
const [python, repo, database, mode = 'test', write] = args
if (args.length > 5 || !database || (write && write !== '--write')) throw new Error('Usage: node configure.js [--bundle] PYTHON REPO DB [test|real|auto] [--write]')
const config = { python: resolve(python), server: resolve(repo, 'scripts/start_mcp.py'),
  database: resolve(database), embeddingMode: mode, allowWrite: write === '--write' }
validate(config)
if (bundle) {
  const { settingsPath } = await import('./bundle.js')
  const path = settingsPath()
  writeFileSync(path, JSON.stringify(config, null, 2) + '\n', { flag: 'wx', mode: 0o600 })
  console.log('Created', path)
} else {
  const plugin = { id: 'experience-memory', name: fileURLToPath(new URL('./index.js', import.meta.url)), config }
  writeFileSync('memory.local.yml', JSON.stringify([{ insert: [plugin] }], null, 2) + '\n', { flag: 'wx' })
  console.log('Created memory.local.yml. Run dsh web --patch ./memory.local.yml')
}
