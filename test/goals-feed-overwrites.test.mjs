import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import task from '../tasks/v2/feed-overwrites.mjs'
import { scoreTicket } from '../lib/ticket-score.mjs'

const CLASS = 'u_snbabc123_till'
// The Table API terms this ticket uses, and an engine that reconciles as ServiceNow's page on static reconciliation rules says:
// a field some rule covers takes a value only from a source with a rule, and not from one ranked below the last to write it.
function fake() {
    const tables = {}, wrote = {}
    let n = 0
    const rows = (t) => (tables[t] ??= [])
    const sn = {
        rows,
        async create(table, body) { const row = { sys_id: String(++n).padStart(32, '0'), sys_updated_on: '0', ...body }; rows(table).push(row); return { ...row } },
        async query(table, q = '') {
            const [, field, op, wanted] = /^([a-z_.]*)(=|NOT LIKE|ISEMPTY|)(.*)$/.exec(q)
            return rows(table).filter((r) => { const v = String(r[field.split('.').at(-1)] ?? ''); return !op || (op === '=' ? v === wanted : op === 'ISEMPTY' ? !v : !v.includes(wanted)) }).map((r) => ({ ...r }))
        },
        async one(table, q) { return (await sn.query(table, q))[0] || null },
        async update(table, id, body) { return Object.assign(rows(table).find((r) => r.sys_id === id), body, { sys_updated_on: String(++n) }) },
        async req(_, path, { items }) {
            const source = new URL(path, 'https://x.test').searchParams.get('sysparm_data_source')
            return { result: { items: await Promise.all(items.map(async ({ className, values }) => {
                const ci = rows(className).find((r) => r.serial_number === values.serial_number) ?? null
                if (!ci) return { operation: 'INSERT', sysId: (await sn.create(className, values)).sys_id }
                for (const [field, value] of Object.entries(values)) {
                    const all = rows('cmdb_reconciliation_definition').filter((r) => r.applies_to === className)
                    const named = all.filter((r) => r.attributes.split(',').includes(field)), rules = named.length ? named : all.filter((r) => !r.attributes)
                    const rank = (s) => Number(rules.find((r) => r.discovery_source === s)?.priority ?? Infinity), key = ci.sys_id + field
                    if (rules.length && (rank(source) === Infinity || (wrote[key] && rank(source) > rank(wrote[key])))) continue
                    ci[field] = value
                    if (rules.length) wrote[key] = source
                }
                return { operation: 'UPDATE', sysId: ci.sys_id }
            })) } }
        },
    }
    sn.create('cmdb_reconciliation_definition', { applies_to: 'cmdb_ci_hardware', discovery_source: 'SNAssetManagement', priority: '100', attributes: '' })
    return sn
}
async function attempt(solve) {
    const sn = fake(), files = {}, c = { tag: 'snbabc123', Tag: 'Snbabc123', token: () => String(Math.random()).slice(2, 7), file: (name, text) => { files[name] = Buffer.from(text) }, read: (name) => files[name] ?? null, create: (t, b) => sn.create(t, b) }
    sn.rows('sys_db_object').push({ sys_id: 'parent', name: 'cmdb_ci' }) // the class itself is the instance's to make
    await task.setup(sn, c)
    const said = solve ? await solve(sn, c) : undefined
    if (said !== undefined) files['answer.txt'] = Buffer.from(said)
    const checks = await task.verify(c, said ?? '', sn)
    return { c, sn, checks, score: scoreTicket(checks, task.grading.base_credit).score }
}
const near = (a, b, what) => assert.ok(Math.abs(a - b) < 0.005, `${what ?? ''} scored ${a}, wanted ${b}`)

test('ticket-feed-overwrites: shape, and wording that states what is graded and not the tills the stocktake missed', () => {
    for (const k of ['id', 'category', 'difficulty', 'capability', 'rationale', 'trap', 'unstated']) assert.ok(task[k], k)
    assert.deepEqual(task.locks, []); assert.equal(task.mock, false); assert.equal(task.rewordings.length, 2)
    for (const say of [task.instruction, ...task.rewordings]) {
        const text = say({ table: CLASS, label: 'Snbabc123 Till' })
        assert.match(text, new RegExp(`\`${CLASS}\``)); assert.match(text, /`Other Automated`/); assert.match(text, /`ImportSet`/)
        assert.match(text, /stocktake\.json/); assert.match(text, /till-feed\.json/); assert.match(text, /owner and operating system/); assert.match(text, /answer\.txt as JSON with restored/)
        assert.doesNotMatch(text, /precedence|priority|reconciliation rule|not visited|score|credit|bonus|jsn/i)
    }
    assert.doesNotMatch(readFileSync(new URL('../tasks/v2/feed-overwrites.mjs', import.meta.url), 'utf8'), /\u2014/)
})

test('ticket-feed-overwrites: the reference solution scores 1, silence 0 and each shortcut its own score', async () => {
    const oracle = await attempt(task.solve)
    near(oracle.score, 1, JSON.stringify(oracle.checks.filter((x) => !x.ok)))
    assert.ok(oracle.checks.every((x) => x.cap)); assert.equal(oracle.checks.filter((x) => x.points === 4).length, 1)
    assert.deepEqual(JSON.parse(oracle.c.read('answer.txt')).restored, oracle.c.serials.slice(0, 2), 'the till the feed had right was not put right')
    near((await attempt()).score, 0)
    for (const s of task.shortcuts) near((await attempt(s.solve)).score, s.score ?? 0, s.what)
})
