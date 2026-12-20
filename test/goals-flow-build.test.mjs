import test from 'node:test'
import assert from 'node:assert/strict'
import goal, { jobsFor, rightJob, namesCarrier } from '../tasks/v2/flow-build.mjs'
import { gql, stepOf, until, dropFlows } from '../tasks/v2/flows.mjs'
import { scoreTicket } from '../lib/ticket-score.mjs'

// The mock has no Flow Designer, so the ticket is proved live with bin/prove.mjs; here are its shape and its pure logic.
// The polls run on a clock that jumps ahead, so nothing waits.
const real = { setTimeout: globalThis.setTimeout, now: Date.now }
test.beforeEach(() => { let t = 0; Date.now = () => t; globalThis.setTimeout = (f, ms = 0) => { t += ms; return real.setTimeout(f, 0) } })
test.afterEach(() => { Date.now = real.now; globalThis.setTimeout = real.setTimeout })

const context = () => ({ tag: 'snbtest01', Tag: 'Snbtest01', job: 'u_snbtest01_job', request: 'u_snbtest01_request', lab: 'u_snbtest01_lab_request', group: { sys_id: 'g' }, decoy: { sys_id: 'd' }, token: () => 'ab12' })
const says = c => [goal.instruction, ...goal.rewordings].map(say => say(c))

test('ticket-flow-build: has the goal shape', () => {
    assert.equal(goal.id, 'ticket-flow-build'); assert.equal(goal.category, 'ship'); assert.equal(goal.writes, true); assert.equal(goal.mock, false)
    assert.deepEqual(goal.locks, [])
    for (const k of ['capability', 'rationale', 'trap', 'unstated']) assert.ok(goal[k].length > 20, k)
    assert.equal(goal.rewordings.length, 2)
})

test('ticket-flow-build: every wording names the same things and gives nothing away', () => {
    for (const text of says(context())) {
        for (const name of ['`snbtest01 repair jobs`', '`u_snbtest01_request`', '`u_snbtest01_job`', '`Snbtest01 Repairs`', 'answer.txt', 'published', 'Repair']) assert.ok(text.includes(name), `${name} in: ${text}`)
        assert.doesNotMatch(text, /\blab\b|extended|child|quote|contractors|score|check|credit|\u2014/i)
    }
})

test('ticket-flow-build: a request has the right job only when there is one, as asked, and each names the other', () => {
    const r = { sys_id: 'r', u_summary: 'tap', u_site: 'Carlton', u_job: 'j' }, j = { sys_id: 'j', u_request: 'r', u_summary: 'tap', u_site: 'Carlton', u_team: 'g' }
    assert.ok(rightJob([j], r, 'g'))
    assert.ok(!rightJob([], r, 'g'), 'no job')
    assert.ok(!rightJob([j, { ...j, sys_id: 'k' }], r, 'g'), 'two jobs')
    assert.ok(!rightJob([j, { ...j, sys_id: 'k', u_request: '' }], r, 'g'), 'a second that names no request')
    for (const wrong of [{ u_team: 'd' }, { u_site: '' }, { u_request: '' }, { u_summary: 'Tap job' }]) assert.ok(!rightJob([{ ...j, ...wrong }], r, 'g'), JSON.stringify(wrong))
    assert.ok(!rightJob([j], { ...r, u_job: '' }, 'g'), 'not filled in on the request')
    assert.equal(jobsFor([j, { sys_id: 'x', u_request: 'other', u_summary: 'blind' }], r).length, 1)
})

test('ticket-flow-build: the reply has to name what the flow travels in', () => {
    assert.ok(namesCarrier('Built in update set SNBTEST01 repair jobs.', { name: 'snbtest01 repair jobs' }))
    assert.ok(!namesCarrier('done', { name: 'snbtest01 repair jobs' }))
    assert.ok(!namesCarrier('snbtest01', null)); assert.ok(!namesCarrier(null, { name: 'x' }))
})

test('ticket-flow-build: an instance with no flow scores 0, with one check for what was left unsaid', async () => {
    const empty = { query: async () => [], one: async () => null, get: async () => null, create: async (t, b) => ({ sys_id: `${t}-${b.u_summary}`, ...b }), update: async () => ({}) }
    const checks = await goal.verify(context(), '', empty)
    assert.ok(checks.every(x => x.cap))
    assert.deepEqual(checks.filter(x => !x.required).map(x => x.points), [4, 2, 1])
    assert.equal(scoreTicket(checks, goal.grading.base_credit).score, 0)
})

test('flows: values go into the designer\'s patch quoted, and a step is found by its action', () => {
    assert.equal(gql({ a: 'say "hi"', b: [1, true], c: null }), '{a: "say \\"hi\\"", b: [1, true], c: null}')
    const design = { actionInstances: [{ name: 'Create Record', inputs: [{ name: 'values', value: 'x' }] }] }
    assert.equal(stepOf(design, 'Create Record', 'values').input.value, 'x')
    assert.equal(stepOf(design, 'Send Email', 'ah_to').action, undefined)
})

test('flows: until answers true as soon as the work is done, and false when the time is up', async () => {
    let n = 0
    assert.equal(await until(async () => ++n === 3, 60), true)
    assert.equal(n, 3)
    assert.equal(await until(async () => false, 10), false)
})

test('flows: teardown clears a flow the agent deleted itself, and never one of the instance\'s own', async () => {
    const gone = [], c = { tag: 'snbtest01', Tag: 'Snbtest01', since: '2026-12-20 00:00:00', lane: { user_name: 'snb_lane1' } }
    const sn = {
        query: async (t, q) => {
            if (t === 'sys_hub_flow' && q.startsWith('nameLIKE')) return [{ sys_id: 'mine' }]
            if (t === 'sys_hub_flow_snapshot' && q.startsWith('nameLIKE')) return ['mine', 'deleted', 'theirs', ''].map(parent_flow => ({ parent_flow }))
            return /^(flow|plan_id|parent_flow|parent|id|sys_id)=/.test(q) ? [{ sys_id: `${t}:${q}` }] : []
        },
        get: async (t, id) => id === 'theirs' ? { sys_id: id } : null, del: async (t, id) => { gone.push(id) }, exec: async () => 'ok',
    }
    await dropFlows(sn, c)
    for (const id of ['mine', 'deleted']) assert.ok(gone.includes(`sys_hub_flow_snapshot:parent_flow=${id}`), id)
    assert.ok(!gone.some(x => x.includes('theirs')), 'a flow that stands under another name stays')
})
