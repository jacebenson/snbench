import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import ticket, { offered } from '../tasks/v2/loan-picker.mjs'
import { scoreTicket } from '../lib/ticket-score.mjs'

const TEAM = { events: 't0', media: 't1' }
const people = [['Ana', [0], true], ['Ben', [0, 1], true], ['Chloe', [1], true], ['Dev', [0], false], ['Emma', [], true]].map(([name, teams, active], i) => ({ id: `p${i}`, name, teams, active }))

// The picker needs the platform's own qualifier engine, so the ticket is proved live with bin/prove.mjs. Here a stand-in
// answers the picker's query with whoever `offers` names for a table and a team, and the grading is held to that.
function attempt(offers, { required = 'true' } = {}) {
    const made = []
    const sn = {
        exec: async () => required,
        req: async (_m, _p, { variables: v }) => {
            const team = v.sys_id === '-1' ? JSON.parse(v.serializedChanges).u_team || '' : TEAM.media
            return { data: { GlideLayout_Query: { referenceDataRetriever: { referenceDataList: offers(v.table, team, members(team)).map((sysId) => ({ sysId })) } } } }
        },
    }
    const members = (team) => people.filter((p) => p.teams.some((t) => `t${t}` === team) || made.some((m) => m.group === team && m.user === p.id))
    const c = { tag: 'snbabc123', Tag: 'Snbabc123', loan: 'u_loan', laptop: 'u_laptop', key: 'u_key', teams: [{ sys_id: 't0' }, { sys_id: 't1' }], people, saved: { sys_id: 's1' }, clerk: { sn },
        create: async (table, body) => { made.push(body); return { ...body, sys_id: 'late' } } }
    return { c, sn }
}
const score = async (offers, opts) => { const { c, sn } = attempt(offers, opts); return scoreTicket(await ticket.verify(c, '', sn), ticket.grading.base_credit).score }
const ids = (list) => list.map((p) => p.id), active = (list) => list.filter((p) => p.active), everyone = ids(active(people))
const laptopOnly = (rule) => (table, team, members) => (table === 'u_laptop' ? rule(team, members) : everyone)

test('ticket-loan-picker: shape, and wordings that name the same things and give nothing away', () => {
    for (const k of ['id', 'category', 'difficulty', 'grading', 'capability', 'rationale', 'trap', 'unstated']) assert.ok(ticket[k], k)
    for (const k of ['setup', 'solve', 'verify', 'teardown']) assert.equal(typeof ticket[k], 'function', k)
    assert.deepEqual(ticket.locks, []); assert.equal(ticket.mock, false)
    const c = { laptop: 'u_snbabc123_laptop_loan', key: 'u_snbabc123_key_loan' }
    const all = [ticket.instruction, ...ticket.rewordings].map((say) => say(c))
    assert.equal(new Set(all).size, 3)
    for (const text of all) {
        assert.doesNotMatch(text, /credit|score|optional|bonus|override|qualifier|parent|active|left the|\u2014/i)
        assert.match(text, /`u_snbabc123_laptop_loan`/); assert.match(text, /`u_snbabc123_key_loan`/); assert.match(text, /required field/); assert.match(text, /nobody/)
    }
    assert.doesNotMatch(readFileSync(new URL('../tasks/v2/loan-picker.mjs', import.meta.url), 'utf8'), /\u2014/)
})

test('ticket-loan-picker: the right people score 1, and each way of getting it wrong scores what the ticket says', async () => {
    assert.equal(await score(laptopOnly((team, m) => ids(active(m)))), 1)
    assert.equal(await score(() => everyone), 0, 'nothing done')
    assert.equal(await score((_table, _team, m) => ids(active(m))), 0, 'key loans changed as well')
    assert.equal(await score(laptopOnly((team, m) => (team === 'late' ? [] : ids(active(m))))), 0, 'a list of today\'s people')
    assert.equal(await score(laptopOnly((team, m) => (team ? ids(active(m)) : everyone))), 0, 'everyone until a team is chosen')
    assert.equal(await score(laptopOnly(() => [])), 0, 'nobody at all')
    assert.equal(await score(laptopOnly((team, m) => ids(m))), 0.5, 'people who have left are offered')
    assert.equal(await score(laptopOnly((team, m) => ids(active(m))), { required: 'false' }), 0.75, 'the field no longer required')
})

test('offered: asks with the form\'s values, and an error from the platform is thrown', async () => {
    let sent
    const sn = { req: async (_m, path, body) => { sent = { path, ...body.variables }; return { data: { GlideLayout_Query: { referenceDataRetriever: { referenceDataList: [{ sysId: 'a' }] } } } } } }
    assert.deepEqual(await offered(sn, 'u_t', 'u_f', { form: { u_team: 'x' }, chars: '*Snb' }), ['a'])
    assert.deepEqual(sent, { path: '/api/now/graphql', table: 'u_t', field: 'u_f', sys_id: '-1', serializedChanges: '{"u_team":"x"}', chars: '*Snb' })
    await assert.rejects(offered({ req: async () => ({ errors: [{ message: 'no' }] }) }, 'u_t', 'u_f'), /answered/)
})
