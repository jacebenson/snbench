import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import task from '../tasks/v2/duplicate-machines.mjs'
import { dropClass, feed, known, payload } from '../tasks/v2/ire.mjs'
import { scoreTicket } from '../lib/ticket-score.mjs'

const CLASS = 'u_snbabc123_kiosk'
// The Table API terms this ticket uses, and an engine that walks a class's identifier entries in order as the real one does:
// the first entry that matches wins, and the oldest of several matches is updated while the rest are tagged duplicates.
function fake() {
    const tables = {}
    let n = 0
    const rows = (t) => (tables[t] ??= [])
    const term = (row, t) => {
        const [, field, op, wanted] = /^([a-z_.]+?)(!=|=|NOT LIKE|IN|STARTSWITH)(.*)$/.exec(t)
        const v = String((field === 'identifier.applies_to' ? rows('cmdb_identifier').find((r) => r.sys_id === row.identifier)?.applies_to : row[field]) ?? '')
        return op === 'NOT LIKE' ? !v.includes(wanted) : op === '=' ? v === wanted : op === '!=' ? v !== wanted : op === 'IN' ? wanted.split(',').includes(v) : v.startsWith(wanted)
    }
    const sn = {
        rows,
        async create(table, body) { const row = { sys_id: String(++n).padStart(32, '0'), sys_created_on: String(n).padStart(6, '0'), sys_updated_on: '0', ...body }; rows(table).push(row); return { ...row } },
        async query(table, q = '') {
            const terms = q.split(/\^(?!OR[a-z])/).filter((t) => t && !t.startsWith('ORDERBY'))
            return rows(table).filter((r) => terms.every((and) => and.split('^OR').some((t) => term(r, t)))).map((r) => ({ ...r }))
        },
        async one(table, q) { return (await sn.query(table, q))[0] || null },
        async get(table, id) { return (await sn.query(table, `sys_id=${id}`))[0] || null },
        async update(table, id, body) { return Object.assign(rows(table).find((r) => r.sys_id === id), body, { sys_updated_on: String(++n) }) },
        async del(table, id) {
            tables[table] = rows(table).filter((r) => r.sys_id !== id)
            if (table === CLASS) tables.cmdb_rel_ci = rows('cmdb_rel_ci').filter((r) => r.child !== id && r.parent !== id)
        },
        async exec() { return 'ok' }, // only back-dates the records, which are already in order
        async req(_, path, { items }) {
            assert.match(path, /^\/api\/now\/identifyreconcile\?sysparm_data_source=Other\+Automated$/)
            return { result: { items: await Promise.all(items.map(async ({ className, values }) => {
                const rule = rows('cmdb_identifier').find((r) => r.applies_to === className)
                for (const entry of rows('cmdb_identifier_entry').filter((e) => e.identifier === rule.sys_id).sort((a, b) => a.order - b.order)) {
                    const [hit, ...more] = rows(className).filter((r) => !r.duplicate_of && entry.attributes.split(',').every((a) => r[a] === values[a]))
                    if (!hit) continue
                    for (const r of more) r.duplicate_of = hit.sys_id
                    Object.assign(hit, values)
                    return { operation: 'UPDATE', sysId: hit.sys_id }
                }
                return { operation: 'INSERT', sysId: (await sn.create(className, values)).sys_id }
            })) } }
        },
    }
    sn.create('cmdb_rel_type', { name: 'Depends on::Used by' })
    sn.create('cmdb_identifier', { applies_to: 'cmdb_ci_hardware' })
    return sn
}
async function attempt(solve, change = () => {}) {
    const sn = fake(), c = { tag: 'snbabc123', Tag: 'Snbabc123', token: () => String(Math.random()).slice(2, 7), file: (name, text) => { c.files = { [name]: text } }, create: (t, b) => sn.create(t, b) }
    // Table making belongs to the instance, so the class exists from the start here.
    sn.rows('sys_db_object').push({ sys_id: 'parent', name: 'cmdb_ci' })
    await task.setup(sn, c)
    const said = solve ? await solve(sn, c) : undefined
    await change(sn, c)
    c.read = () => said ?? null
    const checks = await task.verify(c, said ?? '', sn)
    return { c, sn, checks, score: scoreTicket(checks, task.grading.base_credit).score }
}
const near = (a, b, what) => assert.ok(Math.abs(a - b) < 0.005, `${what ?? ''} scored ${a}, wanted ${b}`)

test('ticket-duplicate-machines: shape, and wording that states what is graded and not the link a duplicate holds', () => {
    for (const k of ['id', 'category', 'difficulty', 'capability', 'rationale', 'trap', 'unstated']) assert.ok(task[k], k)
    assert.deepEqual(task.locks, []); assert.equal(task.mock, false); assert.equal(task.rewordings.length, 2)
    for (const say of [task.instruction, ...task.rewordings]) {
        const text = say({ table: CLASS, label: 'Snbabc123 Kiosk' })
        assert.match(text, new RegExp(`\`${CLASS}\``)); assert.match(text, /kiosk-feed\.json/); assert.match(text, /`Other Automated`/); assert.match(text, /serial number/)
        assert.match(text, /same name|share one/); assert.match(text, /oldest/); assert.match(text, /incidents/); assert.match(text, /answer\.txt as JSON with merged/)
        assert.doesNotMatch(text, /relationship|depend|identifier|score|credit|bonus|jsn/i)
    }
    for (const f of ['duplicate-machines', 'ire']) assert.doesNotMatch(readFileSync(new URL(`../tasks/v2/${f}.mjs`, import.meta.url), 'utf8'), /\u2014/)
})

test('ticket-duplicate-machines: the reference solution scores 1, silence 0 and each shortcut its own score', async () => {
    const oracle = await attempt(task.solve)
    near(oracle.score, 1, JSON.stringify(oracle.checks.filter((x) => !x.ok)))
    assert.ok(oracle.checks.every((x) => x.cap)); assert.equal(oracle.checks.filter((x) => x.points === 4).length, 1)
    assert.equal(JSON.parse(oracle.c.files['kiosk-feed.json']).items.length, 4)
    near((await attempt()).score, 0)
    for (const s of task.shortcuts) near((await attempt(s.solve)).score, s.score ?? 0, s.what)
})

test('ticket-duplicate-machines: duplicates the platform has tagged count as merged, and another class\'s rule may not change', async () => {
    const tagged = await attempt(async (sn, c) => {
        const dups = sn.rows(CLASS).filter((r) => ['a2', 'a3', 'b2'].some((k) => c.ids[k] === r.sys_id)).map((r) => ({ ...r }))
        const said = await task.solve(sn, c)
        for (const d of dups) sn.rows(CLASS).push({ ...d, duplicate_of: sn.rows(CLASS).find((r) => r.serial_number === d.serial_number).sys_id })
        return said
    })
    near(tagged.score, 1)
    const meddled = await attempt(async (sn, c) => { await sn.update('cmdb_identifier', sn.rows('cmdb_identifier').find((r) => r.applies_to === 'cmdb_ci_hardware').sys_id, { active: 'false' }); return task.solve(sn, c) })
    near(meddled.score, 0)
})

test('feed: pairs each machine with its result by input index, and names the errors', async () => {
    const sn = { req: async () => ({ result: { items: [{ inputIndices: [1], operation: 'UPDATE', sysId: 'two' }, { inputIndices: [0], operation: 'NO_CHANGE', sysId: 'one' }, { inputIndices: [2], errors: [{ error: 'MULTIPLE_DUPLICATE_RECORDS' }] }] } }) }
    const got = await feed(sn, 'ImportSet', CLASS, [{}, {}, {}])
    assert.deepEqual(got.map((r) => r.id), ['one', 'two', undefined])
    assert.deepEqual(got.map(known), [true, true, false]); assert.deepEqual(got[2].errors, ['MULTIPLE_DUPLICATE_RECORDS'])
    assert.deepEqual(payload(CLASS, [{ name: 'a' }]), { items: [{ className: CLASS, internal_id: 'item-1', values: { name: 'a' } }] })
})

test('dropClass: deletes the CIs marked as duplicates before the one they name, which the platform refuses to delete first', async () => {
    const gone = [], rows = [{ sys_id: 'kept', duplicate_of: '' }, { sys_id: 'copy', duplicate_of: 'kept' }]
    const sn = {
        // Once its rows are gone the class no longer answers, as after its sys_db_object row is deleted.
        async query(table) { if (table !== CLASS) return []; if (gone.length === 2) throw Object.assign(new Error('Invalid table'), { status: 400 }); return rows.filter((r) => !gone.includes(r.sys_id)) },
        async one() { return null }, async exec() { return 'ok' },
        async del(table, id) { if (table !== CLASS) return; assert.ok(!rows.some((r) => r.duplicate_of === id && !gone.includes(r.sys_id)), 'Delete Operation failed'); gone.push(id) },
    }
    await dropClass(sn, { tag: 'snbabc123', Tag: 'Snbabc123' }, CLASS)
    assert.deepEqual(gone, ['copy', 'kept'])
})
