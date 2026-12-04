import test from 'node:test'
import assert from 'node:assert/strict'
import { progressTable } from '../lib/progress.mjs'

test('progress columns align and numbering follows task and attempt, not completion order', () => {
    const tasks = [{ id: 'get-by-number' }, { id: 'create-script-include' }]
    const p = progressTable(tasks, 2)
    const a = p.start(tasks[0], 1)
    const b = p.result(tasks[1], 2, 'PASS', 12.3, 0)
    assert.match(a, /^1\/4 \| get-by-number\s+\|\s+1 \| RUNNING$/)
    assert.match(b, /^4\/4 \| create-script-include \|\s+2 \| PASS \(12.3s, \$0.0000\)$/)
    assert.deepEqual([...a.matchAll(/\|/g)].map(x => x.index), [...b.matchAll(/\|/g)].map(x => x.index))
    assert.match(p.result(tasks[0], 1, 'FAIL: mismatch', 3, null, ' (second pass)'), /^1\/4 .*FAIL: mismatch \(second pass\) \(3s\)$/)
    assert.equal(p.start(tasks[0], 1), a)
})

test('formatting is pure and retains errors without inventing missing cost', () => {
    const task = Object.freeze({ id: 'query-filtered' })
    const p = progressTable(Object.freeze([task]))
    assert.match(p.result(task, 1, 'SETUP ERROR (setup: unavailable)', 0.1), /SETUP ERROR \(setup: unavailable\) \(0.1s\)$/)
    assert.ok(!p.result(task, 1, 'ERROR', 1).includes('$'))
    assert.match(p.header, /#.*Test.*Attempt.*Status/)
})
