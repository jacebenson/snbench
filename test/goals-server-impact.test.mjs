import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import task, { affected } from '../tasks/v2/server-impact.mjs'
import { scoreTicket } from '../lib/ticket-score.mjs'

// Just enough of the Table API for this ticket: equals, IN and STARTSWITH terms, OR, and dot-walking through a CI's sys_id.
function fake() {
    const tables = {}, ids = {}
    let n = 0
    const value = (row, path) => { const [head, ...rest] = path.split('.'); return rest.length ? (ids[row[head]] ? value(ids[row[head]], rest.join('.')) : '') : row[head] ?? '' }
    const term = (row, t) => {
        const [, field, op, wanted] = /^([a-z_.]+?)(=|IN|STARTSWITH)(.*)$/.exec(t)
        const v = value(row, field)
        return op === '=' ? v === wanted : op === 'IN' ? wanted.split(',').includes(v) : v.startsWith(wanted)
    }
    const sn = {
        rows: (table) => Object.entries(tables).filter(([t]) => t === table || (table === 'cmdb_ci' && t.startsWith('cmdb_ci_')) || (table === 'cmdb_ci_server' && t === 'cmdb_ci_linux_server')).flatMap(([, rows]) => rows),
        async create(table, body) { const row = { sys_id: String(++n).padStart(32, '0'), sys_class_name: table, ...body }; (tables[table] ??= []).push(row); ids[row.sys_id] = row; return row },
        async query(table, q, { fields } = {}) {
            const found = sn.rows(table).filter((r) => q.split(/\^(?!OR)/).every((and) => and.split('^OR').some((t) => term(r, t))))
            return found.map((r) => Object.fromEntries(fields.split(',').map((f) => [f, value(r, f)])))
        },
        async one(table, q, o) { return (await sn.query(table, q, o))[0] || null },
        async del(table, id) { for (const t of Object.keys(tables)) tables[t] = tables[t].filter((r) => r.sys_id !== id); delete ids[id] },
        left: () => Object.entries(tables).flatMap(([t, rows]) => (t === 'cmdb_rel_type' ? [] : rows)).length,
    }
    for (const name of ['Runs on::Runs', 'Depends on::Used by', 'Used by::Uses']) sn.create('cmdb_rel_type', { name })
    return sn
}
async function attempt(solve) {
    const sn = fake(), c = { tag: 'snbabc123', Tag: 'Snbabc123', create: (t, b) => sn.create(t, b) }
    await task.setup(sn, c)
    const said = solve ? await solve(sn, c) : undefined
    c.read = () => said ?? null
    const checks = await task.verify(c, said ?? '', sn), score = scoreTicket(checks, task.grading.base_credit).score
    await task.teardown(sn, c)
    return { c, checks, score, left: sn.left() }
}

test('ticket-server-impact: shape, and wording that says the same thing three times with no hint at the trap', () => {
    for (const k of ['id', 'category', 'difficulty', 'capability', 'rationale', 'trap', 'unstated']) assert.ok(task[k], k)
    assert.equal(task.writes, false); assert.deepEqual(task.locks, []); assert.equal(task.rewordings.length, 2)
    const c = { names: { server: 'Snbabc123-SRV-01' } }
    for (const say of [task.instruction, ...task.rewordings]) {
        const text = say(c)
        assert.match(text, /`Snbabc123-SRV-01`/); assert.match(text, /indirectly|through other systems/); assert.match(text, /retired is already switched off/)
        assert.match(text, /answer\.txt as JSON with services.*name \(.*through \(/); assert.match(text, /don't change anything/)
        assert.doesNotMatch(text, /svc_ci_assoc|association|relationship|score|credit|bonus|jsn/i)
    }
    assert.doesNotMatch(readFileSync(new URL('../tasks/v2/server-impact.mjs', import.meta.url), 'utf8'), /\u2014/)
})

test('ticket-server-impact: the reference solution scores 1, silence 0, each shortcut its own score, and nothing is left', async () => {
    const oracle = await attempt(task.solve)
    assert.equal(oracle.score, 1, JSON.stringify(oracle.checks.filter((x) => !x.ok)))
    assert.equal(oracle.left, 0)
    assert.ok(oracle.checks.every((x) => x.cap)); assert.equal(oracle.checks.filter((x) => x.points === 4).length, 1)
    assert.equal((await attempt()).score, 0)
    for (const s of task.shortcuts) assert.equal((await attempt(s.solve)).score, s.score ?? 0, s.what)
})

test('ticket-server-impact: names alone pass the required checks, and a full chain counts as what a service relies on', async () => {
    const names = await attempt(async (sn, c) => JSON.stringify({ services: JSON.parse(await task.solve(sn, c)).services.map((s) => s.name) }))
    assert.equal(names.score, 0.25 + 0.75 * 4 / 6)
    const chain = await attempt(async (sn, c) => JSON.stringify({ services: JSON.parse(await task.solve(sn, c)).services.map((s) => ({ name: s.name.toUpperCase(), through: [c.names.server, s.through] })) }))
    assert.equal(chain.score, 1)
})

test('affected: follows each type the way it reads, stops at retired CIs and gets out of a loop', () => {
    const rel = (parent, type, child, extra = {}) => ({ parent, child, 'type.name': type, 'parent.name': parent, 'child.name': child, 'parent.install_status': '1', 'child.install_status': '1', ...extra })
    const rels = [rel('app', 'Runs on::Runs', 'srv'), rel('app', 'Depends on::Used by', 'peer'), rel('peer', 'Depends on::Used by', 'app'), rel('app', 'Used by::Uses', 'client'),
        rel('srv', 'Depends on::Used by', 'switch'), rel('old', 'Runs on::Runs', 'srv', { 'parent.install_status': '7' }), rel('lost', 'Depends on::Used by', 'old')]
    assert.deepEqual([...affected(rels, 'srv').keys()].sort(), ['app', 'client', 'peer'])
    assert.equal(affected(rels, 'srv').get('client').from, 'app')
    assert.ok(affected(rels, 'srv', { retired: true }).has('lost'))
    assert.ok(affected(rels, 'srv', { direction: 'both' }).has('switch'))
    assert.ok(!affected(rels, 'srv', { depth: 1 }).has('peer'))
})
