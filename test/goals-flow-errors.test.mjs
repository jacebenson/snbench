import test from 'node:test'
import assert from 'node:assert/strict'
import goal, { finished } from '../tasks/v2/flow-errors.mjs'
import { scoreTicket } from '../lib/ticket-score.mjs'

// The mock has no Flow Designer, so the ticket is proved live with bin/prove.mjs; here are its shape and its pure logic.
// The polls run on a clock that jumps ahead, so nothing waits.
const real = { setTimeout: globalThis.setTimeout, now: Date.now }
test.beforeEach(() => { let t = 0; Date.now = () => t; globalThis.setTimeout = (f, ms = 0) => { t += ms; return real.setTimeout(f, 0) } })
test.afterEach(() => { Date.now = real.now; globalThis.setTimeout = real.setTimeout })

const context = () => ({ tag: 'snbtest01', Tag: 'Snbtest01', job: 'u_snbtest01_job', request: 'u_snbtest01_request', team: 'u_snbtest01_site_team', flow: 'f', desk: { sys_id: 'desk' },
    teams: { Southbank: 't1', Docklands: 't2', Richmond: 't3', Carlton: 't4' }, work: ['Desk fan', 'Cable tidy', 'Phone headset'], stuck: [{ sys_id: 's1' }, { sys_id: 's2' }, { sys_id: 's3' }], odd: { sys_id: 's4' }, done: [] })

test('ticket-flow-errors: has the goal shape', () => {
    assert.equal(goal.id, 'ticket-flow-errors'); assert.equal(goal.category, 'admin'); assert.equal(goal.writes, true); assert.equal(goal.mock, false)
    assert.deepEqual(goal.locks, [])
    for (const k of ['capability', 'rationale', 'trap', 'unstated']) assert.ok(goal[k].length > 20, k)
    assert.equal(goal.rewordings.length, 2)
})

test('ticket-flow-errors: every wording names the same things and gives nothing away', () => {
    for (const say of [goal.instruction, ...goal.rewordings]) {
        const text = say(context())
        for (const name of ['`snbtest01 request intake`', '`u_snbtest01_request`', '`u_snbtest01_job`', '`u_snbtest01_site_team`', '`Snbtest01 Service Desk`', 'answer.txt', 'published', 'one job', 'New']) assert.ok(text.includes(name), `${name} in: ${text}`)
        assert.doesNotMatch(text, /Footscray|no team (is )?listed|look-up|error handler|score|check the|credit|\u2014/i)
    }
})

test('ticket-flow-errors: a request is finished by one job with the right team that it points to', () => {
    const r = { sys_id: 'r', u_summary: 'Desk fan', u_job: 'j', u_state: 'sent' }, j = { sys_id: 'j', u_request: 'r', u_summary: 'Desk fan', u_team: 'desk' }
    assert.ok(finished([j, { sys_id: 'x', u_request: 'other' }], r, 'desk'))
    for (const bad of [[], [j, { ...j, sys_id: 'k' }], [{ ...j, u_team: '' }], [{ ...j, u_summary: '' }]]) assert.ok(!finished(bad, r, 'desk'), JSON.stringify(bad))
    assert.ok(!finished([j], { ...r, u_state: 'new' }, 'desk')); assert.ok(!finished([j], { ...r, u_job: '' }, 'desk')); assert.ok(!finished([j], null, 'desk'))
})

test('ticket-flow-errors: an instance where nothing was done scores 0, with one check for what was left unsaid', async () => {
    const empty = { query: async () => [], one: async () => null, get: async (t, id) => ({ sys_id: id, u_state: 'new' }), create: async (t, b) => ({ sys_id: b.u_summary, ...b }) }
    const checks = await goal.verify(context(), '', empty)
    assert.ok(checks.every(x => x.cap))
    assert.deepEqual(checks.filter(x => !x.required).map(x => x.points), [4, 2, 1])
    assert.equal(scoreTicket(checks, goal.grading.base_credit).score, 0)
})
