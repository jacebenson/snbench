import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import ticket, { instant, day } from '../tasks/v2/import-dates.mjs'
import { scoreTicket } from '../lib/ticket-score.mjs'

test('instant: an Amsterdam clock time as the platform stores it, either side of both clock changes', () => {
    for (const [text, utc] of [['03/04/2026 09:30', '2026-04-03 07:30:00'], ['28/03/2026 18:00', '2026-03-28 17:00:00'], ['29/03/2026 18:00', '2026-03-29 16:00:00'], ['24/10/2026 18:00', '2026-10-24 16:00:00'], ['25/10/2026 18:00', '2026-10-25 17:00:00'], ['07/12/2026 00:30', '2026-12-06 23:30:00']]) assert.equal(instant(text), utc, text)
    assert.throws(() => instant('29/03/2026 02:30'), /not a time/, 'the hour the clocks skip')
    assert.equal(day('08/04/2026'), '2026-04-08'); assert.equal(day(''), '')
})

test('ticket-import-dates: shape, and wordings that name the same things and give nothing away', () => {
    for (const k of ['id', 'category', 'difficulty', 'grading', 'capability', 'rationale', 'trap', 'unstated']) assert.ok(ticket[k], k)
    for (const k of ['setup', 'solve', 'verify', 'teardown']) assert.equal(typeof ticket[k], 'function', k)
    assert.deepEqual(ticket.locks, []); assert.equal(ticket.mock, false)
    const c = { tag: 'snbabc123', Tag: 'Snbabc123', table: 'u_snbabc123_booking' }
    const all = [ticket.instruction, ...ticket.rewordings].map((say) => say(c))
    assert.equal(new Set(all).size, 3)
    for (const text of all) {
        assert.doesNotMatch(text, /credit|score|optional|bonus|due|UTC|GMT|daylight|format|day first|\u2014/i)
        assert.match(text, /`u_snbabc123_booking`/); assert.match(text, /`snbabc123-bookings\.csv`/); assert.match(text, /`snbabc123\.depot\.feed`/); assert.match(text, /Amsterdam time/)
        assert.match(text, /Write answer\.txt as JSON with corrected \(how many bookings you put right\)\.$/)
    }
    assert.doesNotMatch(readFileSync(new URL('../tasks/v2/import-dates.mjs', import.meta.url), 'utf8'), /\u2014/)
})

// The import runs in the platform's transform engine, so the ticket is proved live with bin/prove.mjs. Here a stand-in
// loads what the depot sends next by `reads`, over bookings already loaded and then repaired by `repairs`.
async function score(reads, repairs, corrected) {
    const rows = [], sent = []
    const add = (r, sys_id = `b${rows.length}`) => { const b = { sys_id, u_item: r.u_item, u_reference: r.u_ref, ...reads(r) }; rows.push(b); return b }
    const c = { tag: 'snbabc123', table: 'u_b', stage: 'u_s', sent, read: () => JSON.stringify({ corrected }) }
    for (const [i, s] of [['Projector', '03/04/2026 09:30', '08/04/2026'], ['Marquee', '07/04/2026 08:30', '10/04/2026'], ['Lectern', '04/06/2026 14:00', '09/06/2026', '05/06/2026 11:30', '12/06/2026']].entries()) {
        const b = { sys_id: `s${i}`, u_item: s[0], u_reference: `SNBABC123-${1001 + i}`, u_pickup: instant(s[3] || s[1]).replace(/..$/, s[3] ? '00' : '59'), u_due_back: day(s[4] || s[2]) }
        rows.push(b); sent.push({ id: b.sys_id, sent: s, hand: Boolean(s[3]), row: { ...b } })
    }
    c.own = { sys_id: 'own', u_item: 'Whiteboard', u_reference: 'SNBABC123-D1', u_pickup: '2026-04-09 00:00:00', u_due_back: '2026-04-14' }
    rows.push({ ...c.own })
    for (const b of sent) repairs(rows.find((r) => r.sys_id === b.id), b)
    const sn = { query: async (_t, q) => rows.filter((r) => !q || r.u_reference === q.split('=')[1]) }
    c.feed = { sn: { req: async (_m, _p, r) => { add(r); return { result: [{ status: 'inserted' }] } } } }
    return scoreTicket(await ticket.verify(c, '', sn), ticket.grading.base_credit).score
}
const right = (r) => ({ u_pickup: instant(r.u_pickup), u_due_back: day(r.u_due) })
const repair = (b, s) => { if (!s.hand) b.u_pickup = instant(s.sent[1]) }

test('ticket-import-dates: a full answer scores 1, and each way of getting it wrong scores what the ticket says', async () => {
    assert.equal(await score(right, repair, 2), 1)
    assert.equal(await score(right, () => {}, 2), 0, 'the bookings left')
    assert.equal(await score((r) => ({ ...right(r), u_pickup: instant(r.u_pickup).replace(/^(\S+) (\d\d)/, (_, d, h) => `${d} ${String((Number(h) + 1) % 24).padStart(2, '0')}`) }), repair, 2), 0, 'an hour out')
    assert.equal(await score(right, (b, s) => { b.u_pickup = instant(s.sent[1]) }, 3), 0, 'the desk\'s corrections overwritten')
    assert.equal(await score((r) => ({ ...right(r), u_due_back: r.u_due && '2026-01-01' }), repair, 2), 0.57, 'the due date missed')
    assert.equal(await score(right, repair, 3), 0.89, 'the count wrong')
})
