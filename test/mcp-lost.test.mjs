// An attempt that ran without its MCP server is spotted and run again, whatever it scored, and a session waits for the server.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { mcpReady, parseStream, runAgent } from '../lib/agents.mjs'
import { dodgy } from '../lib/run.mjs'

const init = (status) => ({ type: 'system', subtype: 'init', model: 'm', mcp_servers: status ? [{ name: 'gptim', status }] : [] })
const call = (name, content, is_error = true) => [
    { type: 'assistant', message: { content: [{ type: 'tool_use', id: name, name, input: {} }] } },
    { type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: name, content, is_error }] } },
]
const end = { type: 'result', total_cost_usd: 0.1, num_turns: 2, usage: {} }
const parse = (...events) => parseStream(events.map((e) => JSON.stringify(e)).join('\n'))

test('a server that did not connect, or refused a call for its rate, is counted; other failures are not', () => {
    assert.equal(parse(init('connected'), end).mcp_errors, 0)
    assert.equal(parse(init('failed'), end).mcp_errors, 1)
    assert.equal(parse(init('failed')).mcp_errors, 1)
    assert.equal(parse(init('connected'), ...call('mcp__gptim__search_guidance', 'Rate limit exceeded. Retry after 42 seconds.'), end).mcp_errors, 1)
    assert.equal(parse(init('connected'), ...call('mcp__gptim__search_guidance', 'Input validation error'), end).mcp_errors, 0)
    assert.equal(parse(init('connected'), ...call('Bash', 'Rate limit exceeded'), end).mcp_errors, 0)
    assert.equal('mcp_errors' in parse(init(null), end), false)
})

test('an attempt that lost its server is rerun even when it passed', () => {
    assert.equal(dodgy({ pass: true, mcp_errors: 1 }), true)
    assert.equal(dodgy({ pass: true, mcp_errors: 0, instance_errors: 0 }), false)
})

test('a session waits as long as the server says, then starts; a server that never answers is an error', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'snbench-mcp-'))
    let n = 0
    const server = createServer((req, res) => {
        n++
        if (n === 1) return res.writeHead(429).end('{"error":{"message":"Rate limit exceeded. Retry after 42 seconds."}}')
        res.end('data: {"result":{"serverInfo":{"name":"x"}}}')
    })
    await new Promise((r) => server.listen(0, r))
    const file = join(dir, 'mcp.json')
    writeFileSync(file, JSON.stringify({ mcpServers: { x: { type: 'http', url: `http://localhost:${server.address().port}` }, local: { command: 'true' } } }))
    const waits = []
    const opts = { log: () => {}, sleep: async (ms) => waits.push(ms) }
    await mcpReady(file, opts)
    assert.deepEqual([n, waits], [2, [44000]])
    n = 0
    await assert.rejects(mcpReady(file, { ...opts, limit: 0 }), /did not answer/)
    server.close()
})

test('an agent whose server failed to connect is stopped at once', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'snbench-mcp-'))
    const script = `console.log(${JSON.stringify(JSON.stringify(init('failed')))}); setTimeout(() => {}, 20000)`
    const started = Date.now()
    const rec = await runAgent({ executable: [process.execPath, '-e', script], adapter: { mcp: 'x', tool: 'jsn', allowed_tools: ['Bash(jsn:*)'] }, dir, text: 'x', env: process.env, timeout: 30 })
    assert.equal(rec.mcp_errors, 1)
    assert.ok(Date.now() - started < 10000)
})
