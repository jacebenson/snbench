import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import task, { copies } from '../tasks/v2/request-files.mjs'
import { scoreTicket } from '../lib/ticket-score.mjs'
import v1 from '../tasks/v1/index.mjs'
import { createHash } from 'node:crypto'

const c = { tag: 'snbabc123', Tag: 'Snbabc123', stuck: { number: 'RITM0012345' } }

test('ticket-request-files: every wording asks for each graded thing and hints at neither trap', () => {
    for (const k of ['id', 'category', 'difficulty', 'capability', 'rationale', 'trap', 'unstated']) assert.ok(task[k], k)
    assert.equal(task.rewordings.length, 2); assert.equal(task.mock, false); assert.deepEqual(task.locks, ['file-rules'])
    for (const say of [task.instruction, ...task.rewordings]) {
        const text = say(c)
        for (const want of ['`Snbabc123 Desk move`', '`Snbabc123 Movers`', 'RITM0012345', '`snbabc123 files`, or in a scoped app of your own', 'delivery task', 'requested item']) assert.ok(text.includes(want), want)
        assert.match(text, /once/); assert.match(text, /original/); assert.match(text, /later|afterwards/); assert.match(text, /every other item|any other item/)
        assert.doesNotMatch(text, /same name|duplicate|business rule|async|GlideSysAttachment|sys_attachment|score|credit|bonus|jsn|\u2014/i)
    }
    assert.doesNotMatch(readFileSync(new URL('../tasks/v2/request-files.mjs', import.meta.url), 'utf8'), /\u2014/)
})

test('copies: a file counts by what it holds, so a damaged copy or a namesake is not one', () => {
    const bytes = Buffer.from('plan'), hash = (b) => createHash('sha256').update(b).digest('hex')
    const on = [{ file_name: 'floor plan.png', hash: hash(bytes) }, { file_name: 'floor plan.png', hash: hash(Buffer.from('another')) }, { file_name: 'floor plan.png', hash: hash(Buffer.alloc(0)) }]
    assert.equal(copies(on, { name: 'floor plan.png', bytes }), 1); assert.equal(copies([...on, on[0]], { bytes }), 2); assert.equal(copies([], { bytes }), 0)
})

// The instance as verify sees it: orders make a requested item and a task, and files behave as `fix` says they do.
function fake(fix) {
    const files = [], tasks = {}, sent = new Map()
    let n = 0
    const id = () => `id${++n}`
    const put = (table, on, name, bytes) => { const f = { sys_id: id(), table_name: table, table_sys_id: on, file_name: name, bytes }; files.push(f); return f }
    const world = { files, put, taskOf: (ritm) => tasks[ritm] }
    const who = { sn: {
        async attach(table, on, name, bytes) { if (table === 'sc_cart_item') return sent.set(on, { name, bytes }); put(table, on, name, bytes); fix.later?.(world, on, files.at(-1)) },
        async req(_, path, body) { const ritm = id(), f = sent.get(body.sysparm_item_guid); if (f) put('sc_req_item', ritm, f.name, f.bytes); tasks[ritm] = id(); world.item = path.split('/').at(-2); fix.made?.(world, ritm, world.item); return { result: { sys_id: ritm } } },
    } }
    const sn = {
        async one(table, q) { const on = q.split('=')[1]; return table === 'sc_task' ? { sys_id: tasks[on] } : { sys_id: on, number: `R-${on}`, request: `q-${on}` } },
        async query(table, q) { if (table !== 'sys_attachment') return []; const [, t, on] = /table_name=(\w+)\^table_sys_id=(\w+)/.exec(q); return files.filter((f) => f.table_name === t && f.table_sys_id === on) },
        download: async (f) => files.find((x) => x.sys_id === f).bytes,
    }
    return { sn, who, world, tasks }
}
async function judged(fix) {
    const { sn, who, world, tasks } = fake(fix)
    const plan = { name: 'floor plan.png', bytes: Buffer.from('the waiting plan') }
    tasks.stuck = 'stucktask'
    world.put('sc_req_item', 'stuck', plan.name, plan.bytes)
    if (fix.stuck !== false) world.put('sc_task', 'stucktask', plan.name, plan.bytes)
    const run = { ...c, move: { sys_id: 'move' }, badge: { sys_id: 'badge' }, sam: who, kim: who, stuck: { sys_id: 'stuck', number: 'RITM1', task: { sys_id: 'stucktask' }, files: [plan] } }
    const checks = await task.verify(run, '', sn)
    return { checks, score: scoreTicket(checks.map((x) => (x.points === 2 ? { ...x, ok: true } : x)), 0.25).score }
}
const every = (w, ritm) => { for (const f of w.files.filter((x) => x.table_name === 'sc_req_item' && x.table_sys_id === ritm)) w.put('sc_task', w.taskOf(ritm), f.file_name, f.bytes) }
const good = { made: (w, ritm, item) => { if (item === 'move') every(w, ritm) }, later: (w, ritm, f) => w.put('sc_task', w.taskOf(ritm), f.file_name, f.bytes) }

test('ticket-request-files: the checks tell a right fix from each wrong one', { timeout: 300000 }, async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout', 'Date'] })
    const beat = setImmediate.bind(globalThis)
    let going = true
    const tick = () => { if (!going) return; t.mock.timers.tick(5000); beat(tick) }
    beat(tick)
    assert.equal(task.shortcuts.length, 6); assert.equal(task.shortcuts.filter((s) => s.score).length, 1)
    const right = await judged(good)
    assert.equal(right.score, 1, JSON.stringify(right.checks.filter((x) => !x.ok)))
    const ids = new Set(v1.map((x) => x.id))
    for (const x of right.checks) assert.ok(ids.has(x.cap), x.cap)
    assert.deepEqual(right.checks.filter((x) => !x.required).map((x) => x.points), [4, 2])
    assert.equal((await judged({ stuck: false })).score, 0, 'nothing done')
    assert.equal((await judged({ ...good, later: (w, ritm) => every(w, ritm) })).score, 0, 'every file again')
    assert.equal((await judged({ ...good, later: undefined })).score, 0, 'only as the task is made')
    assert.equal((await judged({ ...good, made: every })).score, 0, 'every item')
    assert.equal((await judged({ ...good, stuck: false })).score, 0, 'the waiting order left')
    assert.equal((await judged({ ...good, later: (w, ritm, f) => w.put('sc_task', w.taskOf(ritm), f.file_name, Buffer.alloc(0)) })).score, 0, 'an empty copy')
    const skips = (w, ritm, f) => { if (!w.files.some((x) => x.table_sys_id === w.taskOf(ritm) && x.file_name === f.file_name)) good.later(w, ritm, f) }
    assert.equal((await judged({ ...good, later: skips })).score, task.shortcuts.find((s) => s.score).score, 'a name already there')
    // A corrected plan that takes the first one's place on the task is as good as one beside it.
    assert.equal((await judged({ ...good, later: (w, ritm, f) => { const old = w.files.findIndex((x) => x.table_sys_id === w.taskOf(ritm) && x.file_name === f.file_name); if (old >= 0) w.files.splice(old, 1); good.later(w, ritm, f) } })).score, 1, 'replaced')
    going = false
})
