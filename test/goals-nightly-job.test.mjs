import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import task, { daysBefore, totalFor, filedOnce, dayOf } from '../tasks/v2/nightly-job.mjs'
import { scoreTicket } from '../lib/ticket-score.mjs'

// The job runs on the platform's scheduler as another user, so the ticket is proved on an instance with bin/prove.mjs.
const c = { tag: 'snbabc123', Tag: 'Snbabc123', readings: 'u_snbabc123_reading', totals: 'u_snbabc123_total' }

test('ticket-nightly-job: shape and ticket text', () => {
    for (const k of ['capability', 'rationale', 'trap', 'unstated']) assert.ok(task[k].length > 20, k)
    assert.equal(task.id, 'ticket-nightly-job'); assert.deepEqual(task.locks, []); assert.equal(task.mock, false); assert.equal(task.rewordings.length, 2)
    for (const say of [task.instruction, ...task.rewordings]) {
        const text = say(c)
        assert.doesNotMatch(text, /credit|score|optional|bonus|role|void|jsn|\u2014/i, 'no scoring and no hint at the cause')
        for (const name of [c.readings, c.totals, 'Snbabc123 Nightly meter totals', 'snbabc123.svc.metering']) assert.ok(text.includes(`\`${name}\``), name)
        for (const asked of [/corrected by hand/, /Dana's account/, /answer\.txt as JSON/, /YYYY-MM-DD/]) assert.match(text, asked)
        assert.doesNotMatch(text, /unread meters|other job|second job/i, 'the unstated requirement is not given away')
    }
    assert.doesNotMatch(readFileSync(new URL('../tasks/v2/nightly-job.mjs', import.meta.url), 'utf8'), /\u2014/)
})

test('ticket-nightly-job: days, and a total worked out as the job does it', () => {
    assert.equal(daysBefore('2026-03-01', 1), '2026-02-28'); assert.equal(daysBefore('2026-12-31', -1), '2027-01-01')
    const readings = [{ day: 'd', units: 5, state: 'good' }, { day: 'd', units: 7, state: 'good' }, { day: 'd', units: 900, state: 'void' }, { day: 'e', units: 3, state: 'good' }]
    assert.deepEqual(totalFor(readings, 'd'), { total: 12, count: 2 })
    assert.equal(totalFor(readings, 'shut'), null)
    const day = dayOf('2026-12-01')
    assert.equal(day.length, 5); assert.equal(totalFor(day, '2026-12-01').count, 4)
})

test('ticket-nightly-job: a day is filed once, with the right sum and count', () => {
    const want = { total: 12, count: 2 }, row = { u_day: 'd', u_total: '12', u_readings: '2' }
    assert.equal(filedOnce([row], 'd', want), true)
    assert.equal(filedOnce([row, row], 'd', want), false)
    assert.equal(filedOnce([], 'd', want), false)
    assert.equal(filedOnce([{ ...row, u_total: '912' }], 'd', want), false)
})

test('ticket-nightly-job: shortcut scores follow from the weights', () => {
    const partial = miss => scoreTicket([{ ok: true, required: true }, ...[4, 2, 1].map(points => ({ ok: points !== miss, required: false, points }))], task.grading.base_credit).score
    const score = part => task.shortcuts.find(s => s.what.includes(part)).score
    assert.equal(score('only the job'), partial(4)); assert.equal(score('a zero filed'), partial(2))
    assert.ok(task.shortcuts.filter(s => !s.score).length >= 5)
})
