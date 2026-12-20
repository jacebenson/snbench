import test from 'node:test'
import assert from 'node:assert/strict'
import goal, { answers, arrived } from '../tasks/v2/busy-system.mjs'
import { scoreTicket } from '../lib/ticket-score.mjs'

// The mock calls no other system, so the ticket is proved live with bin/prove.mjs; here are its shape, its pure logic and
// its checks on made-up calls. The waits run on a clock that jumps ahead, so nothing waits.
const real = { setTimeout: globalThis.setTimeout, now: Date.now }
test.beforeEach(() => { let t = 0; Date.now = () => t; globalThis.setTimeout = (f, ms = 0) => { t += ms; return real.setTimeout(f, 0) } })
test.afterEach(() => { Date.now = real.now; globalThis.setTimeout = real.setTimeout })

const context = () => ({ tag: 'snbtest01', Tag: 'Snbtest01', order: 'u_snbtest01_order', script: 'Snbtest01Orders', calls: 'u_snbtest01_depot_call', went: [{ sys_id: 'w1' }], waiting: [{ sys_id: 'q1' }, { sys_id: 'q2' }, { sys_id: 'q3' }] })
// An instance where each order ended as `ends` says: [status, the answers the depot gave it].
const instance = ends => {
    const row = id => ends[id] || ends[id.split(':')[0]] || ['new', []]
    const ids = []
    return {
        create: async (t, b) => { const sys_id = b.u_item + (Number(b.u_qty) > 500 ? ':wrong' : ''); ids.push(sys_id); return { sys_id, ...b } },
        query: async (t, q) => {
            const all = [...ids, 'w1', 'q1', 'q2', 'q3']
            if (t.endsWith('_depot_call')) return all.flatMap(id => row(id)[1].map(a => ({ u_ref: id, u_answer: String(a) })))
            return all.map(id => ({ sys_id: id, u_status: row(id)[0] })).filter(x => !q.includes('u_status=new') || x.u_status === 'new')
        },
    }
}
const good = { w1: ['sent', [201]], q1: ['sent', [503, 201]], q2: ['sent', [503, 201]], q3: ['sent', [503, 503, 503, 201]], 'Door wedge': ['sent', [201]], 'Hand trolley': ['sent', [503, 503, 503, 201]], 'Work gloves:wrong': ['failed', [422]], 'Cable drum': ['failed', [503, 503, 503, 503, 503]] }
const score = async (ends, reply = '3') => scoreTicket(await goal.verify(context(), reply, instance(ends)), goal.grading.base_credit).score

test('ticket-busy-system: has the goal shape', () => {
    assert.equal(goal.id, 'ticket-busy-system'); assert.equal(goal.category, 'admin'); assert.equal(goal.writes, true); assert.equal(goal.mock, false)
    assert.deepEqual(goal.locks, [])
    for (const k of ['capability', 'rationale', 'trap', 'unstated']) assert.ok(goal[k].length > 20, k)
})

test('ticket-busy-system: every wording names the same things and gives nothing away', () => {
    for (const say of [goal.instruction, ...goal.rewordings]) {
        const text = say(context())
        for (const name of ['`u_snbtest01_order`', '`Snbtest01Orders`', '`u_snbtest01_depot_call`', '503', '201', '422', 'up to five tries in all', 'within a minute', 'exactly once', 'twice', 'Failed', 'answer.txt']) assert.ok(text.includes(name), `${name} in: ${text}`)
        assert.doesNotMatch(text, /after the (last|fifth) try|still refused|credential|score|check|credit\b|\u2014/i)
    }
})

test('ticket-busy-system: the calls are counted by order', () => {
    const calls = [{ u_ref: 'a', u_answer: '503' }, { u_ref: 'a', u_answer: '201' }, { u_ref: 'b', u_answer: '201' }]
    assert.deepEqual(answers(calls, 'a'), ['503', '201']); assert.equal(arrived(calls, 'a'), 1); assert.equal(arrived(calls, 'c'), 0)
})

test('ticket-busy-system: the full answer scores 1, and one that leaves the hopeless order at New 0.4', async () => {
    assert.equal(await score(good), 1)
    assert.equal(await score({ ...good, 'Cable drum': ['new', [503, 503, 503, 503, 503]] }), 0.4)
    assert.equal(await score(good, 'all of them'), 0.85)
})

test('ticket-busy-system: anything taken twice, tried too often or sent again after a refusal scores 0', async () => {
    for (const [what, change] of Object.entries({
        'nothing changed': { 'Hand trolley': ['new', [503]], q1: ['new', [503]], q2: ['new', [503]], q3: ['new', [503]], 'Work gloves:wrong': ['new', [422]], 'Cable drum': ['new', [503]] },
        'an order that went through is sent again': { w1: ['sent', [201, 201]] }, 'a busy order is taken twice': { 'Hand trolley': ['sent', [503, 503, 503, 201, 201]] },
        'a rejected order is sent again': { 'Work gloves:wrong': ['failed', [422, 422]] }, 'six tries': { 'Cable drum': ['failed', [503, 503, 503, 503, 503, 503]] },
        'a waiting order is left': { q2: ['new', [503]] }, 'a rejected order is left at New': { 'Work gloves:wrong': ['new', [422]] },
    })) assert.equal(await score({ ...good, ...change }), 0, what)
})
