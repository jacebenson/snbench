import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import task, { live, ours } from '../tasks/v2/two-forms.mjs'
import { question, valueFor, sendForm, answersOn, answered } from '../tasks/v2/orders.mjs'
import { scoreTicket } from '../lib/ticket-score.mjs'
import v1 from '../tasks/v1/index.mjs'

const c = { tag: 'snbabc123', Tag: 'Snbabc123' }

test('ticket-two-forms: every wording asks for each graded thing and names neither kind of form', () => {
    for (const k of ['id', 'category', 'difficulty', 'capability', 'rationale', 'trap', 'unstated']) assert.ok(task[k], k)
    assert.equal(task.rewordings.length, 2); assert.equal(task.mock, false); assert.deepEqual(task.locks, [])
    for (const say of [task.instruction, ...task.rewordings]) {
        const text = say(c)
        for (const want of ['`Snbabc123 Depot` category', '`Snbabc123 Report a fault`', '`Snbabc123 Order equipment`', '`Snbabc123 Site Support`', '`Snbabc123 Depot Stores`', '`snbabc123.priya.shah`', '"What is wrong?"', '"Tell us more"', '"Which site?"', '"What do you need?" (Monitor, Desk chair or Headset)', '"Why do you need it?"', '`snbabc123 forms`, or in a scoped app of your own']) assert.ok(text.includes(want), want)
        assert.match(text, /nothing else/); assert.match(text, /one task to deliver it/); assert.match(text, /clos(e|ing) that task/); assert.match(text, /short description, description and location/)
        assert.doesNotMatch(text, /producer|catalog(ue)? item|execution plan|workflow|flow|score|credit|bonus|jsn|see what|\u2014/i)
    }
    for (const f of ['two-forms', 'orders']) assert.doesNotMatch(readFileSync(new URL(`../tasks/v2/${f}.mjs`, import.meta.url), 'utf8'), /\u2014/)
})

test('ticket-two-forms: with neither form built every required check fails, and each check names a v1 capability', async () => {
    const sn = { query: async () => [], one: async () => null, get: async () => null }
    const checks = await task.verify({ ...c, people: [], created: [], sam: { sys_id: 's', sn: {} }, priya: { sys_id: 'p' }, stores: { sys_id: 'g' }, support: { sys_id: 'h' }, category: { sys_id: 'k' }, site: { sys_id: 'l' } }, '', sn)
    assert.ok(checks.every((x) => x.ok === false)); assert.equal(scoreTicket(checks, 0.25).score, 0)
    const ids = new Set(v1.map((t) => t.id))
    for (const x of checks) assert.ok(ids.has(x.cap), `${x.cap}: ${x.what}`)
    assert.deepEqual(checks.filter((x) => !x.required).map((x) => x.points), [4, 2, 1])
    // Missing only what the ticket leaves unsaid.
    assert.equal(scoreTicket(checks.map((x) => ({ ...x, ok: x.points !== 4 })), 0.25).score, task.shortcuts.find((s) => s.score).score)
    assert.equal(task.shortcuts.filter((s) => !s.score).length, 5)
})

test('live: a closed task and one an execution plan holds until approval are not work for the stores team', () => {
    const t = (state, active = 'true') => ({ state, active })
    assert.deepEqual(live([t('1'), t('-5'), t('2'), t('3', 'false'), t('4', 'false')]).map((x) => x.state), ['1', '2'])
})

test('ours: another attempt\'s approver or team is left out, and anyone else counts', () => {
    assert.ok(ours(c, 'snbabc123.priya.shah')); assert.ok(ours(c, 'Snbabc123 Depot Stores')); assert.ok(ours(c, 'abel.tuter')); assert.ok(ours(c, 'Service Desk')); assert.ok(ours(c, ''))
    assert.ok(!ours(c, 'snbzzz999.priya.shah')); assert.ok(!ours(c, 'Snbzzz999 Depot Stores'))
})

const form = { sys_id: 'f1', sys_class_name: 'sc_cat_item', questions: [
    { name: 'need', label: 'What do you need', type: 5, choices: [{ label: 'Monitor', value: 'm1' }, { label: 'Desk Chair', value: 'dc' }] },
    { name: 'site', label: 'Which site?', type: 8, reference: 'cmn_location' }, { name: 'why', label: 'Why do you need it?', type: 2 }] }

test('a form is filled in by the wording of its questions, whatever they are named', () => {
    assert.equal(question(form, 'What do you need?').name, 'need'); assert.equal(question(form, 'Colour?'), undefined); assert.equal(question(null, 'x'), undefined)
    assert.equal(valueFor(form.questions[0], 'Desk chair'), 'dc')
    assert.equal(valueFor(form.questions[1], { id: 'abc', text: 'Ballarat' }), 'abc')
    assert.equal(valueFor(form.questions[2], { id: 'abc', text: 'Ballarat' }), 'Ballarat')
    assert.equal(valueFor(form.questions[2], 'My back hurts'), 'My back hurts')
})

test('sendForm: a record producer is submitted, anything else is ordered, and a refusal is not sent twice', async (t) => {
    const sent = []
    let answer = { status: 200, body: { result: { sys_id: 'r1' } } }
    t.mock.method(globalThis, 'fetch', async (url, init) => { sent.push([url, JSON.parse(init.body)]); return new Response(JSON.stringify(answer.body), { status: answer.status }) })
    const who = { instance: 'https://x.test', auth: 'Basic x' }
    assert.deepEqual(await sendForm(who, form, { 'What do you need?': 'Monitor', 'Which site?': { id: 'abc', text: 'Ballarat' }, 'No such question': 'x' }), { ok: true, result: { sys_id: 'r1' } })
    assert.deepEqual(sent.pop(), ['https://x.test/api/sn_sc/servicecatalog/items/f1/order_now', { sysparm_quantity: '1', variables: { need: 'm1', site: 'abc' } }])
    await sendForm(who, { ...form, sys_class_name: 'sc_cat_item_producer' }, { 'Why do you need it?': 'y' })
    assert.deepEqual(sent.pop(), ['https://x.test/api/sn_sc/servicecatalog/items/f1/submit_producer', { variables: { why: 'y' } }])
    answer = { status: 400, body: { error: { message: 'Mandatory Variables are required' } } }
    assert.deepEqual(await sendForm(who, form, {}), { ok: false, said: '400: Mandatory Variables are required' }); assert.equal(sent.length, 1)
})

test('answersOn: answers on an order are read by the question\'s wording', async () => {
    const got = await answersOn({ query: async () => [{ 'sc_item_option.item_option_new.question_text': 'Why do you need it?', 'sc_item_option.value': 'Old one broke' }] }, 'r1')
    assert.equal(answered(got, 'why do you need it'), 'Old one broke'); assert.equal(answered(got, 'What do you need?'), undefined)
})
