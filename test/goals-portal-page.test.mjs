import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import task, { script } from '../tasks/v2/portal-page.mjs'
import { carrierOf } from '../tasks/v2/portal.mjs'
import { scoreTicket } from '../lib/ticket-score.mjs'

const context = () => ({ tag: 'snbabc123', Tag: 'Snbabc123', page: 'snbabc123_docklands', site: 'Snbabc123 Docklands', team: { sys_id: 'g', name: 'Snbabc123 Docklands Facilities' }, created: [] })

test('ticket-portal-page: shape, and wording that says the same thing three times with no hint at the widget on its own', () => {
    for (const k of ['id', 'category', 'difficulty', 'capability', 'rationale', 'trap', 'unstated']) assert.ok(task[k], k)
    assert.equal(task.writes, true); assert.deepEqual(task.locks, ['deploy']); assert.equal(task.mock, false); assert.equal(task.rewordings.length, 2)
    for (const say of [task.instruction, ...task.rewordings]) {
        const text = say(context())
        for (const name of ['Snbabc123 Docklands Facilities', 'Snbabc123 Docklands', 'snbabc123_docklands', 'snbabc123', '/snbabc123']) assert.ok(text.includes(`\`${name}\``), name)
        assert.match(text, /update set or a scoped app of your own/); assert.match(text, /number, the short description and who raised|number, short description and who raised/); assert.match(text, /ready to move to production/); assert.match(text, /later/)
        assert.doesNotMatch(text, /widget|role|score|credit|bonus|jsn|annexe|closed/i)
    }
    assert.doesNotMatch(readFileSync(new URL('../tasks/v2/portal-page.mjs', import.meta.url), 'utf8'), /\u2014/)
})

test('ticket-portal-page: the widget\'s script asks for open tickets at that site alone, and each wrong one differs where it says', () => {
    const asked = (source) => {
        const q = []
        class GlideRecord { addActiveQuery() { q.push('active') } addQuery(...a) { q.push(a.join(' ')) } orderBy() {} query() {} next() { return false } }
        new Function('data', 'GlideRecord', source)({}, GlideRecord)
        return q
    }
    assert.deepEqual(asked(script('Docklands')), ['active', 'location.name Docklands'])
    assert.deepEqual(asked(script('Docklands', { closed: true })), ['location.name Docklands'])
    assert.deepEqual(asked(script('Docklands', { like: true })), ['active', 'location.name STARTSWITH Docklands'])
})

test('portal: work travels in one app, or in one update set of the attempt\'s own that holds every piece', async () => {
    const sets = [{ sys_id: 's1', name: 'snbabc123 a', state: 'in progress', is_default: 'false' }, { sys_id: 's2', name: 'snbabc123 b', state: 'complete', is_default: 'false' }]
    const held = { s1: ['sp_page_1'], s2: ['sp_page_1', 'sp_widget_2'] }
    const sn = { query: async (t, q) => t === 'sys_update_set' ? sets : held[q.slice('update_set='.length)].map((name) => ({ name })), get: async () => ({ name: 'Docklands app' }) }
    const global = [['sp_page', { sys_id: '1', sys_scope: 'global' }], ['sp_widget', { sys_id: '2', sys_scope: 'global' }]]
    assert.deepEqual(await carrierOf(sn, context(), global), { kind: 'update set', name: 'snbabc123 b', ready: true })
    assert.equal((await carrierOf(sn, context(), global.slice(0, 1))).ready, false)
    assert.equal(await carrierOf(sn, context(), [...global, ['sp_row', { sys_id: '3', sys_scope: 'global' }]]), null, 'a piece in no set')
    assert.deepEqual(await carrierOf(sn, context(), global.map(([t, r]) => [t, { ...r, sys_scope: 'app' }])), { kind: 'scoped app', name: 'Docklands app', ready: true })
    assert.equal(await carrierOf(sn, context(), [global[0], ['sp_widget', { sys_id: '2', sys_scope: 'app' }]]), null, 'half in an app')
    assert.equal(await carrierOf(sn, context(), []), null)
})
