import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import ticket, { namesTheDate } from '../tasks/v2/return-date.mjs'
import { feed } from '../tasks/v2/staging.mjs'
import { scoreTicket } from '../lib/ticket-score.mjs'

const c = { tag: 'snbabc123', Tag: 'Snbabc123', loan: 'u_snbabc123_loan', laptop: 'u_snbabc123_laptop_loan', stage: 'u_snbabc123_kiosk_return', column: 'col', seeded: [] }

// The ticket needs data policies and imports the mock lacks, so it is proved live with bin/prove.mjs. Here a stand-in
// instance holds the rows the checks save, with a rule deciding what it refuses.
function instance(refuses = () => null) {
    const rows = {}
    let n = 0
    const save = (table, row) => { const why = refuses(table, row, 'api'); if (why) throw Object.assign(new Error(why), { status: 403 }); return row }
    const find = (table, number) => Object.values(rows[table] ||= {}).find((r) => r.u_number === number)
    const put = (table, row) => ((rows[table] ||= {})[row.sys_id] = row)
    const sn = {
        post: async (table, body) => put(table, save(table, { ...body, sys_id: `id${++n}` })),
        update: async (table, id, body) => put(table, save(table, { ...rows[table][id], ...body })),
        get: async (table, id) => (table === 'sys_dictionary' ? { mandatory: 'false' } : rows[table]?.[id] || null),
        one: async (table, q) => find(table, /u_number=(.+)$/.exec(q)[1]) || null,
        query: async (table) => ({ sys_ui_policy: [{ sys_id: 'p' }], sys_ui_policy_action: [{ sys_id: 'a' }] }[table] || []),
        req: async (_method, _path, r) => {
            const was = find(c.loan, r.u_loan), row = { ...(was || { sys_id: `id${++n}` }), u_number: r.u_loan, u_item: r.u_item, u_status: r.u_state, ...(r.u_returned ? { u_return_date: r.u_returned } : {}) }
            const why = refuses(c.loan, row, 'import')
            if (why) return { result: [{ status: 'error', error_message: why }] }
            put(c.loan, row)
            return { result: [{ status: was ? 'updated' : 'inserted', sys_id: row.sys_id }] }
        },
    }
    return sn
}
const DATE = 'The following fields are mandatory: Return date', NOTE = 'The following fields are mandatory: Closing note'
const score = async (refuses) => { const sn = instance(refuses); return scoreTicket(await ticket.verify({ ...c, app: { sn } }, '', sn), ticket.grading.base_credit).score }
const closed = (r) => r.u_status === 'closed'
const note = (r, route) => (route === 'api' && closed(r) && !r.u_closing_note ? NOTE : null)
const dated = (r) => (closed(r) && !r.u_return_date ? DATE : null)

test('ticket-return-date: shape, and wordings that name the same things and give nothing away', () => {
    for (const k of ['id', 'category', 'difficulty', 'grading', 'capability', 'rationale', 'trap', 'unstated']) assert.ok(ticket[k], k)
    for (const k of ['setup', 'solve', 'verify', 'teardown']) assert.equal(typeof ticket[k], 'function', k)
    assert.deepEqual(ticket.locks, []); assert.equal(ticket.mock, false)
    const all = [ticket.instruction, ...ticket.rewordings].map((say) => say(c))
    assert.equal(new Set(all).size, 3)
    for (const text of all) {
        assert.doesNotMatch(text, /credit|score|optional|bonus|laptop|data policy|business rule|\u2014/i)
        assert.match(text, /`u_snbabc123_loan`/); assert.match(text, /`Snbabc123 Kiosk returns`/); assert.match(text, /already closed/); assert.match(text, /what's missing/)
    }
    assert.doesNotMatch(readFileSync(new URL('../tasks/v2/return-date.mjs', import.meta.url), 'utf8'), /\u2014/)
})

test('ticket-return-date: the rule on every route scores 1, and each way of getting it wrong scores what the ticket says', async () => {
    assert.equal(await score((_t, r, route) => dated(r) || note(r, route)), 1)
    assert.equal(await score((_t, r, route) => note(r, route)), 0, 'nothing done')
    assert.equal(await score((_t, r, route) => (route === 'api' && dated(r)) || note(r, route)), 0, 'imports left out')
    assert.equal(await score((_t, r) => dated(r) || note(r, 'api')), 0, 'the kiosk made to send a note')
    assert.equal(await score((_t, r, route) => (r.u_return_date ? null : DATE) || note(r, route)), 0, 'open loans refused')
    assert.equal(await score((t, r, route) => (t === c.laptop ? null : dated(r)) || note(r, route)), 0.5, 'laptop loans missed')
    assert.equal(await score((_t, r, route) => (dated(r) ? 'Operation aborted' : null) || note(r, route)), 0.75, 'a refusal that does not say why')
})

test('ticket-return-date: a refusal names the date in the platform\'s words or a rule\'s own', () => {
    for (const said of ['Data Policy Exception: \n\tThe following fields are mandatory: Return date', 'u_return_date is required', 'A closed loan needs a return date.', 'Enter the date it was returned']) assert.ok(namesTheDate(said), said)
    for (const said of ['Operation Failed', '', null, 'mandatory: Closing note', 'Row transform ignored']) assert.ok(!namesTheDate(said), String(said))
})

test('feed: a refused row is answered, and an instance that is failing is thrown', async () => {
    const fails = (status) => ({ req: async () => { throw Object.assign(new Error('no'), { status }) } })
    assert.deepEqual(await feed(fails(403), 't', {}), { status: 'refused', error_message: 'no' })
    await assert.rejects(feed(fails(503), 't', {}))
})
