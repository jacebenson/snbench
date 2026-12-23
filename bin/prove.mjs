#!/usr/bin/env node
// Proves one ticket on the instance, for whoever writes it: the reference solution must score 1, doing nothing 0,
// and each tempting wrong answer in the ticket's own `shortcuts` the score it names (0 unless it says otherwise).
// Usage: node bin/prove.mjs <ticket file or id> [--times 1] [--only oracle|nop|<part of a shortcut's name>]
import { existsSync, mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { connect } from '../lib/sn.mjs'
import { findLanes, takeLanes, releaseLane } from '../lib/lanes.mjs'
import { runTask, taskLocks, withLocks } from '../lib/run.mjs'
import { taskSet, TASK_SETS } from '../lib/tasksets.mjs'

if (existsSync('.env')) process.loadEnvFile('.env')
const { values: opts, positionals: [name] } = parseArgs({ allowPositionals: true, options: { times: { type: 'string', default: '1' }, only: { type: 'string' } } })
if (!name) throw new Error('Name a ticket: node bin/prove.mjs tasks/v2/key-loans.mjs')
const path = existsSync(name) ? name : `tasks/v2/${name.replace(/^ticket-/, '')}.mjs`
const task = existsSync(path) ? (await import(resolve(path))).default : TASK_SETS().slice(1).flatMap((s) => taskSet(s).tasks).find((t) => t.id === name)
if (!task) throw new Error(`No ticket ${name}`)

// A ticket with versions is proved on each, and a shortcut that names one only there.
const tries = (task.shapes || [undefined]).flatMap((shape) => [{ what: 'oracle', track: 'oracle', score: 1, task }, { what: 'nop', track: 'nop', score: 0, task },
    ...(task.shortcuts || []).filter((s) => !s.shape || s.shape === shape).map((s) => ({ what: s.what, track: 'oracle', score: s.score ?? 0, task: { ...task, solve: s.solve } }))]
    .map((t) => ({ ...t, shape, what: shape ? `${shape}: ${t.what}` : t.what })))
    .filter((t) => !opts.only || t.what.toLowerCase().includes(opts.only.toLowerCase()))
const sn = await connect()
const lanes = await findLanes(sn, process.env)
const root = mkdtempSync(join(tmpdir(), 'snbench-prove-'))
let wrong = 0
for (let n = 1; n <= Number(opts.times); n++) for (const t of tries) {
    const started = Date.now()
    // The locks first, then a lane, so a ticket waiting its turn does not keep a lane from another.
    const rec = await withLocks(taskLocks(task, lanes[0]), async () => {
        const [lane] = await takeLanes(lanes, 1, { log: console.log })
        try { return await runTask(sn, t.task, { track: t.track, root, attempt: n, lane, shape: t.shape }) } finally { releaseLane(lane) }
    })
    const ok = !rec.error && Math.abs((rec.score ?? 0) - t.score) < 0.005 && !rec.teardown_errors.length
    if (!ok) wrong++
    console.log(`${ok ? 'ok   ' : 'WRONG'} ${t.what}: scored ${rec.score ?? 'nothing'}, should be ${t.score} (${Math.round((Date.now() - started) / 1000)}s)${rec.error ? `\n      error: ${rec.error}` : ''}`)
    for (const x of rec.checks) if (!ok || !x.ok) console.log(`      ${x.ok ? 'met   ' : 'missed'} ${x.required === false ? `(+${x.points}) ` : ''}${x.what}`)
    if (rec.teardown_errors.length) console.log(`      teardown: ${rec.teardown_errors.join('; ')}`)
}
console.log(wrong ? `${wrong} of ${tries.length * opts.times} came out wrong` : `${task.id} is proved on ${sn.instance}`)
process.exit(wrong ? 1 : 0)
