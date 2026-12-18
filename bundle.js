import { homedir } from 'node:os'
import { join } from 'node:path'
import { readFileSync } from 'node:fs'
import { apply as register, Config, inject, name } from './index.js'

export { inject, name }

export function settingsPath() {
  return process.env.DSH_EXPERIENCE_CONFIG || join(homedir(), '.dsh-experience-memory.json')
}

export function apply(ctx) {
  const path = settingsPath()
  try {
    const config = Config(JSON.parse(readFileSync(path, 'utf8')))
    register(ctx, config)
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
    console.warn('[experience-memory] No settings file. Run node configure.js --bundle with your backend paths.')
  }
}
