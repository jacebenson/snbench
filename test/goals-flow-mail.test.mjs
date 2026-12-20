import test from 'node:test'
import assert from 'node:assert/strict'
import goal, { opened, reached } from '../tasks/v2/flow-mail.mjs'
import { scoreTicket } from '../lib/ticket-score.mjs'

// The mock has neither flows nor inbound email, so the ticket is proved live with bin/prove.mjs; here are its shape and
// its pure logic. The polls run on a clock that jumps ahead, so nothing waits.
const real = { setTimeout: globalThis.setTimeout, now: Date.now }
test.beforeEach(() => { let t = 0; Date.now = () => t; globalThis.setTimeout = (f, ms = 0) => { t += ms; return real.setTimeout(f, 0) } })
test.afterEach(() => { Date.now = real.now; globalThis.setTimeout = real.setTimeout })

let made = 0
const context = () => ({ tag: 'snbtest01', Tag: 'Snbtest01', domain: 'snbtest01-supplies.example.com', flow: 'f', desk: { sys_id: 'desk' }, purchasing: { sys_id: 'buy' }, priya: { email: 'snbtest01.priya@example.com' }, staff: [{ email: 'snbtest01.sam@example.com' }, { email: 'snbtest01.dana@example.com' }],
    lost: ['snbtest01 one', 'snbtest01 two'], action: { sys_id: 'a' }, token: () => `t${++made}`, create: async (t, b) => ({ sys_id: `${t}${++made}`, ...b }) })

test('ticket-flow-mail: has the goal shape, and takes turns with the other mail ticket', () => {
    assert.equal(goal.id, 'ticket-flow-mail'); assert.equal(goal.category, 'admin'); assert.equal(goal.writes, true); assert.equal(goal.mock, false)
    assert.deepEqual(goal.locks, ['inbound-email'])
    for (const k of ['capability', 'rationale', 'trap', 'unstated']) assert.ok(goal[k].length > 20, k)
    assert.equal(goal.rewordings.length, 2)
})

test('ticket-flow-mail: every wording names the same things and gives nothing away', () => {
    for (const say of [goal.instruction, ...goal.rewordings]) {
        const text = say(context())
        for (const name of ['`snbtest01 supplier mail`', '`snbtest01 service desk mail`', '`Snbtest01 Service Desk`', '`Snbtest01 Purchasing`', '`@snbtest01-supplies.example.com`', 'answer.txt', 'ublished', 'Priya']) assert.ok(text.includes(name), `${name} in: ${text}`)
        assert.doesNotMatch(text, /condition|stop processing|reprocess|already (come|arrived)|swallow|score|check|credit|\u2014/i)
    }
})

test('ticket-flow-mail: an incident belongs to a message by its subject, whatever the case, and a reply counts by its address', () => {
    const rows = [{ short_description: 'Snbtest01 Order A', assignment_group: 'buy' }, { short_description: 'snbtest01 order ab', assignment_group: 'desk' }]
    assert.equal(opened(rows, 'snbtest01 Order A').length, 1)
    assert.equal(opened(rows, 'snbtest01 Order A', 'desk').length, 0)
    assert.ok(reached([{ recipients: 'Pat.Kim@x.example.com' }], 'pat.kim@x.example.com'))
    assert.ok(reached([{ recipients: '', copied: 'a@x.com, pat@x.com' }], 'pat@x.com'))
    assert.ok(!reached([{ recipients: 'pat@x.com.au' }], 'pat@x.com')); assert.ok(!reached([], 'pat@x.com'))
})

test('ticket-flow-mail: an instance where nothing was done scores 0, with one check for what was left unsaid', async () => {
    const empty = { query: async () => [], one: async () => null, get: async () => null, create: async () => ({ sys_id: 'x' }) }
    const checks = await goal.verify(context(), '', empty)
    assert.ok(checks.every(x => x.cap))
    assert.deepEqual(checks.filter(x => !x.required).map(x => x.points), [4, 1])
    assert.equal(scoreTicket(checks, goal.grading.base_credit).score, 0)
})
