import test from 'node:test'
import assert from 'node:assert/strict'
import { attemptPlan } from '../lib/tasksets.mjs'

const tasks = [{ id: 'a' }, { id: 'core', core: true }, { id: 'b' }]
const show = (plan) => plan.map(({ task, n }) => `${task.id}${n}`).join(' ')

test('a ticket set runs every first attempt before any second when the counts are equal', () => {
    assert.equal(show(attemptPlan(tasks, () => 2)), 'a1 core1 b1 a2 core2 b2')
})

test('the always-run tickets spread their extra attempts through the run instead of leaving them to the end', () => {
    const plan = attemptPlan(tasks, (t) => (t.core ? 9 : 3))
    assert.equal(plan.length, 15)
    assert.equal(show(plan), 'core1 core2 a1 core3 b1 core4 core5 a2 core6 b2 core7 core8 a3 core9 b3')
})

test('a v1 run keeps ticket by ticket order', () => {
    assert.equal(show(attemptPlan(tasks, () => 2, false)), 'a1 a2 core1 core2 b1 b2')
})
