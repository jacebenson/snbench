import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import task, { about, told, closedFor } from '../tasks/v2/old-values.mjs'
import { scoreTicket } from '../lib/ticket-score.mjs'

// Async rules, events and the clearing of references need a real instance, so the ticket is proved there with bin/prove.mjs.
const c = { tag: 'snbabc123', Tag: 'Snbabc123', machines: 'u_snbabc123_machine', loans: 'u_snbabc123_loan', notices: 'u_snbabc123_notice' }
const m = { u_name: 'Lathe a1', u_asset_tag: 'AT-1' }
const note = (u_team, row = {}) => ({ u_team, u_machine_name: m.u_name, u_asset_tag: m.u_asset_tag, ...row })

test('ticket-old-values: shape and ticket text', () => {
    for (const k of ['capability', 'rationale', 'trap', 'unstated']) assert.ok(task[k].length > 20, k)
    assert.equal(task.id, 'ticket-old-values'); assert.deepEqual(task.locks, []); assert.equal(task.mock, false); assert.equal(task.rewordings.length, 2)
    for (const say of [task.instruction, ...task.rewordings]) {
        const text = say(c)
        assert.doesNotMatch(text, /credit|score|optional|bonus|async|event|previous|jsn|\u2014/i, 'no scoring and no hint at the cause')
        for (const name of [c.machines, c.loans, c.notices, 'Snbabc123 Handover notice', 'Snbabc123 Machine removed']) assert.ok(text.includes(`\`${name}\``), name)
        for (const asked of [/asset tag/, /open loans/, /closing note/, /background/, /once/]) assert.match(text, asked)
        assert.doesNotMatch(text, /twice|quick|first team/i, 'the unstated requirement is not given away')
    }
    assert.doesNotMatch(readFileSync(new URL('../tasks/v2/old-values.mjs', import.meta.url), 'utf8'), /\u2014/)
})

test('ticket-old-values: a team is told once, with the right machine on the notice', () => {
    assert.equal(told([note('a')], m, ['a']), true)
    assert.equal(told([], m, ['a']), false, 'nothing sent')
    assert.equal(told([note('')], m, ['a']), false, 'no team on the notice')
    assert.equal(told([note('b')], m, ['a']), false, 'the new team in place of the old')
    assert.equal(told([note('a'), note('a')], m, ['a']), false, 'told twice')
    assert.equal(told([note('a', { u_machine_name: '' })], m, ['a']), false, 'the name left off')
    assert.equal(told([note('a'), note('b')], m, ['a', 'b']), true, 'two quick moves, two teams')
    assert.equal(told([note('b'), note('b')], m, ['a', 'b']), false, 'both notices to the last team')
    assert.equal(about([note('a'), { u_asset_tag: 'AT-2', u_machine_name: 'Other' }], m).length, 1)
})

test('ticket-old-values: a loan is closed only with both details in its note', () => {
    assert.equal(closedFor({ u_state: 'closed', u_closing_note: 'Lathe a1 (AT-1) was taken off the books' }, m), true)
    assert.equal(closedFor({ u_state: 'closed', u_closing_note: 'Lathe a1 was removed' }, m), false)
    assert.equal(closedFor({ u_state: 'open', u_closing_note: 'Lathe a1 (AT-1)' }, m), false)
    assert.equal(closedFor(undefined, m), false)
})

test('ticket-old-values: shortcut scores follow from the weights', () => {
    const partial = miss => scoreTicket([{ ok: true, required: true }, { ok: !miss.includes(4), required: false, points: 4 }, { ok: !miss.includes(2), required: false, points: 2 }], task.grading.base_credit).score
    const score = part => task.shortcuts.find(s => s.what.includes(part)).score
    assert.equal(score('column'), partial([4])); assert.equal(score('nobody'), partial([2]))
    assert.ok(task.shortcuts.filter(s => !s.score).length >= 4)
})
