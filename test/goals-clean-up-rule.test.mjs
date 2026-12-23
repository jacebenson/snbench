import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import task, { CASES, judge } from '../tasks/v2/clean-up-rule.mjs'
import { scoreTicket } from '../lib/ticket-score.mjs'

// The table cleaner and cascading deletes need a real instance, so the ticket is proved there with bin/prove.mjs.
const c = { tag: 'snbabc123', Tag: 'Snbabc123', loans: 'u_snbabc123_loan', long: 'u_snbabc123_long_loan', items: 'u_snbabc123_loan_item', reports: 'u_snbabc123_damage_report' }

test('ticket-clean-up-rule: shape and ticket text', () => {
    for (const k of ['capability', 'rationale', 'trap', 'unstated']) assert.ok(task[k].length > 20, k)
    assert.equal(task.id, 'ticket-clean-up-rule'); assert.deepEqual(task.locks, []); assert.equal(task.mock, false); assert.equal(task.rewordings.length, 2)
    for (const say of [task.instruction, ...task.rewordings]) {
        const text = say(c)
        assert.doesNotMatch(text, /credit|score|optional|bonus|cascade|seconds|created date|jsn|\u2014/i, 'no scoring and no hint at the faults')
        for (const name of [c.loans, c.long, c.items, 'Snbabc123 Returned loans']) assert.ok(text.includes(`\`${name}\``), name)
        for (const asked of [/90 days after/, /legal hold/, /long-term loan/, /line items/, /other clean-up rule/]) assert.match(text, asked)
        assert.doesNotMatch(text, /polic|damage/i, 'what is left unsaid is not given away')
    }
    assert.doesNotMatch(readFileSync(new URL('../tasks/v2/clean-up-rule.mjs', import.meta.url), 'utf8'), /\u2014/)
})

test('ticket-clean-up-rule: the cases tell the right rule from each fault', () => {
    const goes = ({ age, by, hold = true, long = true }) => CASES.filter(x => x.returned !== null && x[by] > age && !(hold && x.hold) && !(long && x.long)).map(x => x.name).join()
    const right = CASES.filter(x => x.goes).map(x => x.name).join()
    assert.equal(goes({ age: 90, by: 'returned' }), right)
    assert.notEqual(goes({ age: 90 / 86400, by: 'returned' }), right, 'ninety seconds')
    assert.notEqual(goes({ age: 90, by: 'made' }), right, 'the created date')
    assert.notEqual(goes({ age: 90, by: 'returned', hold: false }), right, 'legal hold')
    assert.notEqual(goes({ age: 90, by: 'returned', long: false }), right, 'the child table')
})

test('ticket-clean-up-rule: what is left is judged by case', () => {
    const all = n => Object.fromEntries(CASES.map(x => [x.name, n])), clean = n => Object.fromEntries(CASES.filter(x => !x.goes).map(x => [x.name, n]))
    const none = { stayed: [], orphans: [], lost: [], stripped: [] }
    assert.deepEqual(judge(CASES, clean(1), clean(2)), none)
    assert.equal(judge(CASES, all(1), all(2)).stayed.length, 2, 'nothing ran')
    assert.equal(judge(CASES, clean(1), all(2)).orphans.length, 2, 'line items left behind')
    assert.equal(judge(CASES, {}, {}).lost.length, 4, 'everything deleted')
    assert.equal(judge(CASES, clean(1), clean(1)).stripped.length, 4, 'a kept loan that lost a line item')
})

test('ticket-clean-up-rule: shortcut scores follow from the weights', () => {
    const partial = miss => scoreTicket([{ ok: true, required: true }, ...[4, 2].map(points => ({ ok: points !== miss, required: false, points }))], task.grading.base_credit).score
    const score = part => task.shortcuts.find(s => s.what.includes(part)).score
    assert.equal(score('policy left off'), partial(4)); assert.equal(score('damage reports'), partial(2))
    assert.ok(task.shortcuts.filter(s => !s.score).length >= 6)
})
