import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
import { isAbsolute, dirname } from 'node:path'
import { statSync } from 'node:fs'

export function validate(config) {
  for (const key of ['python', 'server', 'database']) {
    const path = config[key]
    if (!path || !isAbsolute(path) || !statSync(path, { throwIfNoEntry: false })?.isFile())
      throw new Error('Experience Memory requires an existing absolute file path for ' + key)
  }
  if (!['test', 'real', 'auto'].includes(config.embeddingMode)) throw new Error('Invalid embeddingMode')
}

export function bridge(config) {
  validate(config)
  let pending, active, closed = false

  async function open() {
    const client = new Client({ name: 'dsh-experience-memory', version: '0.1.0' })
    const transport = new StdioClientTransport({
      command: config.python,
      args: [config.server, '--db', config.database, '--embedding-mode', config.embeddingMode],
      cwd: dirname(config.server),
      env: { PYTHONUTF8: '1', PYTHONDONTWRITEBYTECODE: '1' },
      stderr: 'ignore',
    })
    active = client
    client.onclose = () => { if (active === client) { active = undefined; pending = undefined } }
    try {
      await client.connect(transport, { timeout: 20000 })
      if (closed) throw new Error('Plugin unloaded')
      return client
    } catch (error) {
      await transport.close().catch(() => {})
      throw error
    }
  }

  return {
    async call(name, args, signal) {
      if (closed) throw new Error('Plugin unloaded')
      signal?.throwIfAborted()
      pending ??= open().catch(error => { pending = undefined; throw error })
      const client = await pending
      signal?.throwIfAborted()
      const response = await client.callTool({ name, arguments: args }, undefined, { signal, timeout: 30000 })
      if (response.isError) throw new Error('Experience Memory MCP reported an error in ' + name)
      const data = response.structuredContent ?? JSON.parse(response.content[0].text)
      if (!data || typeof data !== 'object') throw new Error('Unexpected MCP response')
      return data
    },
    async close() {
      closed = true
      await active?.close()
    },
  }
}
