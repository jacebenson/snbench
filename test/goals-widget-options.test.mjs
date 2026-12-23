import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import task, { script, fixed, SCHEMA, optionNames } from '../tasks/v2/widget-options.mjs'

// The widget's server script run in node: which team it asks for, how many rows, and the heading.
function run(source, options) {
    const asked = {}
    class GlideRecord { addActiveQuery() {} addQuery(f, v) { asked[f] = v } orderByDesc() {} setLimit(n) { asked.limit = n } query() {} next() { return false } }
    const data = {}
    new Function('data', 'options', '$sp', 'gs', 'GlideRecord', source)(data, options, { getParameter: () => 'tag_facilities' }, { getMessage: (s) => s }, GlideRecord)
    return { team: asked.assignment_group, limit: asked.limit, heading: data.heading }
}

test('ticket-widget-options: shape, and wording that says the same thing three times with no hint at the row limit', () => {
    for (const k of ['id', 'category', 'difficulty', 'capability', 'rationale', 'trap', 'unstated']) assert.ok(task[k], k)
    assert.equal(task.writes, true); assert.deepEqual(task.locks, []); assert.equal(task.mock, false); assert.equal(task.rewordings.length, 2)
    for (const say of [task.instruction, ...task.rewordings]) {
        const text = say({ tag: 'snbabc123', Tag: 'Snbabc123' })
        for (const name of ['Snbabc123 Team tickets', 'Snbabc123 Facilities', 'snbabc123_service_desk', 'snbabc123_facilities', 'snbabc123_front_desk']) assert.ok(text.includes(`\`${name}\``), name)
        assert.match(text, /one widget|single widget/); assert.doesNotMatch(text, /limit|rows|heading|schema|score|credit|bonus|jsn/i)
    }
    assert.doesNotMatch(readFileSync(new URL('../tasks/v2/widget-options.mjs', import.meta.url), 'utf8'), /\u2014/)
})

test('ticket-widget-options: the seeded script ignores every option, and the fix honours each and keeps the old answer without them', () => {
    const set = { team: 'fac', limit: '3', heading: 'Ours' }, was = { team: 'desk', limit: 20, heading: 'Open tickets' }
    assert.deepEqual(run(script('desk'), set), was); assert.deepEqual(run(script('desk'), {}), was)
    assert.deepEqual(run(fixed(script('desk')), set), { team: 'fac', limit: 3, heading: 'Ours' }); assert.deepEqual(run(fixed(script('desk')), {}), was)
    assert.deepEqual(SCHEMA.map((o) => o.name), ['team', 'limit', 'heading'])
})

test('ticket-widget-options: the next page is set up by the names the schema has now', () => {
    assert.deepEqual(optionNames(JSON.stringify(SCHEMA)), { team: 'team', limit: 'limit' })
    assert.deepEqual(optionNames(JSON.stringify([{ name: 'assignment_group', label: 'Team' }, { name: 'max', label: 'Most rows to show' }])), { team: 'assignment_group', limit: 'max' })
    for (const broken of ['', undefined, 'not json', '{}']) assert.deepEqual(optionNames(broken), { team: 'team', limit: 'limit' })
})

test('ticket-widget-options: the script shortcuts each change the script into one that still runs', async () => {
    const c = { tag: 'tag', teams: { desk: { group: 'desk' }, facilities: { group: 'fac' } } }
    const scripted = []
    for (const s of task.shortcuts) {
        let sent = null
        await s.solve({ one: async () => ({ sys_id: 'w', script: script('desk') }), get: async () => null, create: async () => ({}), update: async (_, __, body) => { sent = body.script } }, c).catch(() => {})
        if (sent) { assert.notEqual(sent, script('desk'), s.what); scripted.push([s.score ?? 0, run(sent, { team: 'fac', limit: '3', heading: 'Ours' })]) }
    }
    assert.equal(scripted.length, 5)
    assert.deepEqual(scripted.filter(([score]) => score).map(([score, r]) => [score, r.limit]), [[0.25, 20], [0.5, 20]], 'what earns part misses the row limit')
})
