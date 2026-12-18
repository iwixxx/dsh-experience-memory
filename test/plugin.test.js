import {test} from 'node:test'
import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'
import {mkdtempSync, rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {execFileSync} from 'node:child_process'
import {Context} from '@deepseek-ai/cordis'
import Data from '@deepseek-ai/dsh-session-data-persisted'
import Projection from '@deepseek-ai/dsh-session-projection'
import Prompt from '@deepseek-ai/dsh-system-prompt'
import Tools from '@deepseek-ai/dsh-tools'
import * as Registry from '@deepseek-ai/dsh-tool-registry-native'
import * as plugin from '../index.js'
import {bridge} from '../bridge.js'

const file = fileURLToPath(import.meta.url)
const base = {python:process.execPath, database:file, server:file, embeddingMode:'test'}
function fixture(config, decision) {
  const tools = {}
  let cleanup
  const ctx = {
    tools: {register(tool) { tools[tool.name]=tool }},
    effect(fn) { cleanup = fn() },
    get(key) {
      assert.equal(key,'approval')
      return decision && {request: decision}
    },
  }
  plugin.apply(ctx,config)
  return {tools, cleanup}
}
const exec = {signal:new AbortController().signal, agent:{}, callId:'test'}
const example = {title:'Lesson',memory:'Test only'}
test('no write tool by default', async () => {
  const f = fixture(base)
  assert.deepEqual(Object.keys(f.tools),['experience_search'])
  await f.cleanup()
})
test('reject invalid queries and budgets before starting Python', async () => {
  const f=fixture(base)
  for (const args of [{query:' '}, {query:'test',top_k:0}, {query:'test',top_k:11}, {query:'test',top_k:1.2}])
    await assert.rejects(f.tools.experience_search.execute(args,exec), /text|top_k/)
  await f.cleanup()
})
test('no unapproved writes',async () => {
  for (const policy of [undefined,async ()=>'rejected', async ()=>'unavailable', async ()=>'cancelled']) {
    const f=fixture({...base,allowWrite:true},policy)
    await assert.rejects(f.tools.experience_submit.execute(example,exec),/approval required|not approved/)
    await f.cleanup()
  }
})
test('abort, invalid paths and disposal fail closed',async () => {
  assert.throws(()=>bridge({...base,database:'relative.db'}))
  const b=bridge(base)
  await assert.rejects(b.call('search_memory',{},AbortSignal.abort()),{name:'AbortError'})
  await b.close()
  await assert.rejects(b.call('search_memory',{}),/unloaded/)
})
const python=process.env.EM_PYTHON
const root=process.env.EM_REPO
test('native DSH dispatch and approved MCP submit on a fresh synthetic database',
  {skip: !python || !root,timeout:60000}, async () => {
  const tmp=mkdtempSync(join(tmpdir(),'dsh-em-'))
  const database=join(tmp,'demo.db')
  const config={python, database, embeddingMode:'test',server:join(root,'scripts','start_mcp.py')}
  const ctx=new Context()
  try {
    execFileSync(python,[join(root,'scripts','demo.py'),'build-demo-db','--db',database])
    for (const p of [Data, Projection, Prompt, Tools, Registry]) await ctx.plugin(p)
    await ctx.plugin(plugin, config)
    const call=async (id)=> {
      const batch=await ctx.tools.execute({calls:[{type:'tool-call',id,name:'experience_search',
        arguments:JSON.stringify({query:'HTTP timeout retry deadline',top_k:1})}],signal:exec.signal})
      const result=batch.results[0].result
      assert.equal(result.isError,false,JSON.stringify(result.error))
      return JSON.parse(result.value).results[0]
    }
    const hit=await call('first')
    assert.match(hit.title,/HTTP timeouts/)
    const payload={title:hit.title,memory:hit.memory,source_ref:'demo:dsh-integration'}
    const f=fixture({...config,allowWrite:true},async req=>{
      assert.equal(req.toolName,'experience_submit')
      assert.ok(req.reason.includes(JSON.stringify(payload)))
      return 'allowed-once'
    })
    try {
      const data=JSON.parse(await f.tools.experience_submit.execute(payload,exec))
      assert.ok(data.receipt.submission_id)
      for (let n=0;n<40;n++) {
        if ((await call('check'+n)).source_refs.includes(payload.source_ref)) return
        await new Promise(resolve=>setTimeout(resolve,250))
      }
      assert.fail('Expected merged source on the original lesson')
    } finally { await f.cleanup() }
  } finally {
    await ctx.fiber.dispose()
    rmSync(tmp,{force:true,recursive:true,maxRetries:5})
  }
})
