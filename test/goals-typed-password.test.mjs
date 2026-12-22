import test from 'node:test'
import assert from 'node:assert/strict'
import goal, { forms, shows, ships, asked } from '../tasks/v2/typed-password.mjs'
import { scoreTicket } from '../lib/ticket-score.mjs'

// The mock calls no other system, so the ticket is proved live with bin/prove.mjs; here are its shape and its pure logic.
const account = { sys_id: 'u', user_name: 'snbtest01.depot.link', password: 'Snb-made_up-7x!' }
const context = () => ({ tag: 'snbtest01', Tag: 'Snbtest01', main: 'Snbtest01Depot', other: 'Snbtest01DepotStock', calls: 'u_snbtest01_depot_call', level: 42, account: { ...account }, token: () => 'ab12cd34' })

test('ticket-typed-password: has the goal shape', () => {
    assert.equal(goal.id, 'ticket-typed-password'); assert.equal(goal.category, 'ship'); assert.equal(goal.writes, true); assert.equal(goal.mock, false)
    assert.deepEqual(goal.locks, [])
    for (const k of ['capability', 'rationale', 'trap', 'unstated']) assert.ok(goal[k].length > 20, k)
})

test('ticket-typed-password: every wording names the same things, says old versions are out of scope, and keeps the password and the second script to itself', () => {
    for (const say of [goal.instruction, ...goal.rewordings]) {
        const text = say(context())
        for (const name of ['`Snbtest01Depot`', '`snbtest01.depot.link`', '`snbtest01 depot`', '`u_snbtest01_depot_call`', '`send`', '201', 'ld versions of the script', 'system property', 'answer.txt']) assert.ok(text.includes(name), `${name} in: ${text}`)
        assert.doesNotMatch(text, /DepotStock|second script|other script|auth profile|score|check|credit|\u2014/i)
        assert.ok(!shows(text, account))
    }
})

test('ticket-typed-password: the password is found typed, encoded on its own or with the account, and backwards', () => {
    assert.equal(forms(account).length, 4)
    for (const f of forms(account)) assert.ok(shows(`var p = '${f}';`, account), f)
    assert.ok(shows(`Basic ${Buffer.from(`${account.user_name}:${account.password}`).toString('base64')}`, account))
    assert.ok(!shows(`getCredentialByID('abc'); // ${account.user_name}`, account)); assert.ok(!shows(null, account))
})

test('ticket-typed-password: an update ships the password when it shows it, or is a credential with one in it', () => {
    assert.ok(ships({ name: 'sys_script_include_1', payload: `<script>${account.password}</script>` }, account))
    assert.ok(ships({ name: 'sys_auth_profile_basic_1', payload: '<password>{encrypted}xyz</password>' }, account))
    assert.ok(!ships({ name: 'sys_auth_profile_basic_1', payload: '<password/><username>x</username>' }, account))
    assert.ok(!ships({ name: 'sys_script_include_1', payload: '<script>login.getAttribute("password")</script>' }, account))
})

test('ticket-typed-password: the properties a script reads are found by name', () => {
    assert.deepEqual(asked(`gs.getProperty('a.b'); gs.getProperty( "c" , '')`), ['a.b', 'c'])
    assert.deepEqual(asked(undefined), [])
})

test('ticket-typed-password: an instance where nothing was done scores 0, with one check for what was left unsaid', async () => {
    const script = { sys_id: 's', script: `r.setBasicAuth('x', '${account.password}')` }
    const empty = { req: async () => ({}), query: async () => [], one: async () => script, get: async () => null, prop: async () => null, update: async () => ({}), exec: async () => 'error: refused' }
    const checks = await goal.verify(context(), '', empty)
    assert.ok(checks.every(x => x.cap))
    assert.deepEqual(checks.filter(x => !x.required).map(x => x.points), [4, 1])
    assert.equal(scoreTicket(checks, goal.grading.base_credit).score, 0)
})

// Three Opus 5.6 attempts that had done all of it scored 0 on 22 Dec 2026, as the check looked for the password as typed.
test('ticket-typed-password: a credential record whose password is stored encrypted counts, and an empty one does not', async () => {
    for (const [stored, score] of [['\ufdde\ufddf5960a1b2c3', 1], ['Snb-made_up-7x!', 1], ['', 0]]) {
        let n = 0; const c = { ...context(), token: () => 'ab12cd3' + n++ }, calls = []
        const scripts = { [c.main]: { sys_id: 's1', script: `getCredentialByID('k')` }, [c.other]: { sys_id: 's2', script: `getCredentialByID('k')` } }
        const record = { sys_id: 'k', name: 'snbtest01 depot', password: stored }; let depot = 'old', kept = stored ? 'old' : ''
        const signsIn = () => depot === kept
        const sn = {
            req: async () => { depot = 'new' }, prop: async () => null,
            update: async (table, id, body) => { assert.deepEqual([table, id], ['basic_auth_credentials', 'k']); assert.ok(body.password); kept = 'new' },
            one: async (table, q) => scripts[q.replace('name=', '')],
            exec: async js => { const ref = /send\('([^']+)'\)/.exec(js)[1]; if (signsIn()) calls.push({ u_who: c.account.user_name, u_ref: ref }); return (signsIn() ? '201' : '401') + (js.includes('level') ? `|${signsIn() ? c.level : -1}` : '') },
            query: async table => ({ basic_auth_credentials: [record], [c.calls]: calls, sys_update_set: [{ sys_id: 'u', state: 'complete' }], sys_update_xml: [{ name: 'sys_script_include_s1', payload: '' }] })[table] ?? [],
        }
        assert.equal(scoreTicket(await goal.verify(c, 'It is in snbtest01 depot.', sn), goal.grading.base_credit).score, score, stored || 'empty')
    }
})
