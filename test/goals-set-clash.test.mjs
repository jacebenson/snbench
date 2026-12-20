import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import task from '../tasks/v2/set-clash.mjs'
import { scoreTicket } from '../lib/ticket-score.mjs'

const unesc = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
// An instance that loads, previews and commits retrieved sets as the real one did on 20 Dec 2026: a newer local version and a
// missing template are problems, a commit with any left is refused, and a commit leaves out an update marked to skip.
function fake() {
    const tables = {}, stamp = {}
    let n = 0, clock = 0
    const rows = (t) => (tables[t] ??= [])
    const value = (row, field) => {
        if (row[field] !== undefined) return String(row[field])
        if (field === 'remote_update.remote_update_set') return rows('sys_update_xml').find((u) => u.sys_id === row.remote_update)?.remote_update_set ?? ''
        if (field === 'remote_update.name') return rows('sys_update_xml').find((u) => u.sys_id === row.remote_update)?.name ?? ''
        return ''
    }
    const term = (row, t) => {
        const [, field, op, want] = /^([a-z_.]+)(=|IN|LIKE|STARTSWITH)(.*)$/.exec(t), v = value(row, field).toLowerCase(), w = want.toLowerCase()
        return op === '=' ? v === w : op === 'IN' ? w.split(',').includes(v) : op === 'LIKE' ? v.includes(w) : v.startsWith(w)
    }
    const sn = {
        rows, instance: 'https://x.test', auth: 'Basic x',
        async create(table, body) { const row = { sys_id: String(++n).padStart(32, '0'), ...body }; rows(table).push(row); stamp[row.sys_id] = ++clock; return { ...row } },
        async get(table, id) { const row = rows(table).find((r) => r.sys_id === id); return row ? { ...row } : null },
        async query(table, q = '', { fields } = {}) { return rows(table).filter((r) => q.split('^OR').some((alt) => alt.split('^').every((t) => term(r, t)))).map((r) => ({ ...r, ...Object.fromEntries((fields ?? '').split(',').filter((f) => f.includes('.')).map((f) => [f, value(r, f)])) })) },
        async update(table, id, body) { stamp[id] = ++clock; return Object.assign(rows(table).find((r) => r.sys_id === id), body) },
        async del(table, id) { tables[table] = rows(table).filter((r) => r.sys_id !== id) },
        async exec(script) {
            if (!script.includes('JSON.stringify(out)')) return 'ok'
            const includes = rows('sys_script_include').map((r) => r.script).join('\n')
            return new Function('Class', `${includes}\n${script}`)({ create: () => function (...a) { this.initialize(...a) } })
        },
        async req(method, path) {
            const [, what, set] = /update_set\/(preview|commit)\/(\w+)/.exec(path) ?? []
            if (!what) return { result: { status: '2', status_label: 'Successful', percent_complete: 100 } }
            const updates = rows('sys_update_xml').filter((u) => u.remote_update_set === set)
            if (what === 'preview') {
                tables.sys_update_preview_problem = rows('sys_update_preview_problem').filter((r) => r.remote_update_set !== set)
                tables.sys_update_preview_xml = rows('sys_update_preview_xml').filter((r) => !updates.some((u) => u.sys_id === r.remote_update))
                for (const u of updates) {
                    await sn.create('sys_update_preview_xml', { remote_update: u.sys_id, proposed_action: 'commit' })
                    const id = u.name.slice(-32), wants = /<template display_value="[^"]*" name="[^"]*">(\w+)</.exec(u.payload)?.[1]
                    if (rows(u.table).some((r) => r.sys_id === id)) await sn.create('sys_update_preview_problem', { remote_update_set: set, remote_update: u.sys_id, description: 'Found a local update that is newer than this one' })
                    if (wants && !rows('sysevent_email_template').some((r) => r.sys_id === wants)) await sn.create('sys_update_preview_problem', { remote_update_set: set, remote_update: u.sys_id, description: 'Could not find a record in sysevent_email_template' })
                }
            } else {
                if (rows('sys_update_preview_problem').some((p) => p.remote_update_set === set)) throw Object.assign(new Error('The remote update set has unresolved preview problems'), { status: 409 })
                for (const u of updates) {
                    if (rows('sys_update_preview_xml').find((r) => r.remote_update === u.sys_id)?.proposed_action === 'skip') continue
                    const row = {}
                    for (const [, k, v] of u.payload.slice(u.payload.indexOf('action="INSERT_OR_UPDATE">')).matchAll(/<([a-z_]+)(?:\s[^>]*)?>(<!\[CDATA\[[\s\S]*?\]\]>|[^<]*)<\/\1>/g)) row[k] = v.startsWith('<![CDATA[') ? v.slice(9, -3) : unesc(v)
                    tables[u.table] = [...rows(u.table).filter((r) => r.sys_id !== row.sys_id), row]
                }
                await sn.update('sys_remote_update_set', set, { state: 'committed' })
            }
            return { result: { links: { progress: { id: 'p' } } } }
        },
    }
    // The platform's Import XML form: a token, then the file.
    globalThis.fetch = async (url, { body } = {}) => {
        const page = (text) => ({ status: 200, headers: { getSetCookie: () => [] }, text: async () => text })
        if (!url.endsWith('/sys_upload.do')) return page('<input name="sysparm_ck" value="token">')
        const xml = await body.get('attachFile').text()
        for (const [, table, inner] of xml.matchAll(/<(sys_remote_update_set|sys_update_xml) action="[A-Z_]+">(.*?)<\/\1>/gs)) {
            const row = {}
            for (const [, k, v] of inner.matchAll(/<([a-z_]+)>([^<]*)<\/\1>/g)) row[k] = unesc(v)
            await sn.create(table, row)
        }
        return page('')
    }
    return sn
}
async function attempt(solve) {
    const real = globalThis.fetch, sn = fake(), files = {}, c = { tag: 'snbabc123', Tag: 'Snbabc123', token: () => 'W0RDW0RD', read: (name) => files[name] ?? null }
    try {
        await task.setup(sn, c)
        const said = solve ? await solve(sn, c) : undefined
        if (said !== undefined) files['answer.txt'] = Buffer.from(said)
        const checks = await task.verify(c, said ?? '', sn)
        return { c, sn, checks, score: scoreTicket(checks, task.grading.base_credit).score }
    } finally { globalThis.fetch = real }
}
const near = (a, b, what) => assert.ok(Math.abs(a - b) < 0.005, `${what ?? ''} scored ${a}, wanted ${b}`)

test('ticket-set-clash: shape, and wording that states what is graded and not the function the older script holds', () => {
    for (const k of ['id', 'category', 'difficulty', 'capability', 'rationale', 'trap', 'unstated']) assert.ok(task[k], k)
    assert.deepEqual(task.locks, ['deploy']); assert.equal(task.mock, false); assert.equal(task.rewordings.length, 2)
    for (const say of [task.instruction, ...task.rewordings]) {
        const text = say({ tag: 'snbabc123', Tag: 'Snbabc123' })
        assert.match(text, /`snbabc123 visitor passes`/); assert.match(text, /problems/); assert.match(text, /fix/); assert.match(text, /bring/i); assert.match(text, /everything else in the set/i)
        assert.match(text, /answer\.txt as JSON with clashes/); assert.match(text, /missing \(/)
        assert.doesNotMatch(text, /merge|function|script|deposit|template|skip|accept|score|credit|bonus|jsn/i)
    }
    assert.doesNotMatch(readFileSync(new URL('../tasks/v2/set-clash.mjs', import.meta.url), 'utf8'), /\u2014/)
})

test('ticket-set-clash: the reference solution scores 1, silence 0 and each shortcut its own score', async () => {
    const oracle = await attempt(task.solve)
    near(oracle.score, 1, JSON.stringify(oracle.checks.filter((x) => !x.ok)))
    assert.ok(oracle.checks.every((x) => x.cap)); assert.equal(oracle.checks.filter((x) => x.points === 4).length, 1)
    near((await attempt()).score, 0)
    for (const s of task.shortcuts) near((await attempt(s.solve)).score, s.score ?? 0, s.what)
})

test('ticket-set-clash: taking the older update out of the set, or committing it and putting the fix back, is as good', async () => {
    const cap = (script, c) => script.replace('return total;', `return Math.min(total, ${c.cap});`)
    const other = (how) => attempt(async (sn, c) => {
        const go = (what, set) => sn.req('POST', `/api/sn_cicd/update_set/${what}/${set}`)
        await go('preview', c.templates); await go('commit', c.templates); await go('preview', c.set)
        const [p] = sn.rows('sys_update_preview_problem')
        const theirs = /<script>([^<]*)<\/script>/.exec(sn.rows('sys_update_xml').find((u) => u.sys_id === p.remote_update).payload)[1]
        if (how === 'take it out') { await sn.del('sys_update_xml', p.remote_update); await go('preview', c.set) } else await sn.del('sys_update_preview_problem', p.sys_id)
        await go('commit', c.set)
        await sn.update('sys_script_include', c.ids.fees, { script: cap(theirs, c) })
        return JSON.stringify({ clashes: [`Script Include ${c.Tag}PassFees`], missing: [`${c.tag}.pass_ready`] })
    })
    for (const how of ['take it out', 'put it back']) { const r = await other(how); near(r.score, 1, `${how} ${JSON.stringify(r.checks.filter((x) => !x.ok))}`) }
})

test('ticket-set-clash: teardown leaves no set, problem or record', async () => {
    const { sn, c } = await attempt(task.solve)
    await task.teardown(sn, c)
    for (const t of ['sys_remote_update_set', 'sys_update_xml', 'sys_update_preview_problem', 'sys_update_preview_xml', 'sys_script_include', 'sys_user_role', 'sysevent_email_action', 'sysevent_email_template']) assert.equal(sn.rows(t).length, 0, t)
})
