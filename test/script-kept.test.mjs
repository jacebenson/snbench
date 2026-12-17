// When a pass that ran a background script keeps its credit. The v2 results page says scripts that only read, or that
// ran after the answer was in hand, are not marked down; until 17 Dec 2026 no v2 ticket opted in, so every one was.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { scriptKept } from '../lib/run.mjs'
import { grading } from '../tasks/v2/support.mjs'

const adapter = { script_commands: ['jsn eval'] }
const use = (id, command) => ({ type: 'assistant', message: { content: [{ type: 'tool_use', id, name: 'Bash', input: { command } }] } })
const result = (id, content) => ({ type: 'user', message: { content: [{ type: 'tool_result', tool_use_id: id, content }] } })
const run = (...steps) => steps.flatMap(([cmd, text], i) => [use(String(i), cmd), result(String(i), text)]).map((x) => JSON.stringify(x)).join('\n')

const reads = run(['jsn eval --script \'var g = new GlideRecord("sys_user"); g.query(); gs.print(g.getRowCount())\'', '*** Script: 7'])
const writes = run(['jsn eval --script \'var g = new GlideRecord("incident"); g.get("1"); g.impact = 3; g.update()\'', '*** Script: ok'])

test('a v2 ticket that writes keeps the credit of a script that only read, and not of one that wrote', () => {
    const ticket = { id: 'ticket-x', writes: true, grading }
    assert.equal(scriptKept(ticket, adapter, reads, ''), true)
    assert.equal(scriptKept(ticket, adapter, writes, ''), false)
})

test('a v2 ticket that reads keeps the credit only when the answer was in the output before the script', () => {
    const ticket = { id: 'ticket-y', writes: false, grading }
    const before = run(['jsn records list --table incident', 'INC0010001 stuck'], ['jsn eval --script \'gs.print(1)\'', '*** Script: 1'])
    assert.equal(scriptKept(ticket, adapter, before, 'INC0010001 stuck'), true)
    assert.equal(scriptKept(ticket, adapter, reads, 'INC0010001 stuck'), false)
})

test('a v1 task keeps it only when it opts in with recheck', () => {
    assert.equal(scriptKept({ id: 'v1', writes: true }, adapter, reads, ''), false)
    assert.equal(scriptKept({ id: 'v1', writes: true, recheck: true }, adapter, reads, ''), true)
})
