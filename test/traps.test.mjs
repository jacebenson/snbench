import test from 'node:test'
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import traps from '../tasks/traps/index.mjs'
import v2 from '../tasks/v2/index.mjs'
import { taskSet, isTickets } from '../lib/tasksets.mjs'
import { report } from '../lib/report.mjs'
import { capsOf } from '../lib/compare.mjs'
import { context } from '../lib/run.mjs'
import { scoreTicket } from '../lib/ticket-score.mjs'

const bin = new URL('../bin/snbench.mjs', import.meta.url).pathname
const find = (id) => traps.find((t) => t.id === `ticket-${id}`)

test('traps is a ticket set of its own, and v2 does not hold its tickets', async () => {
    assert.equal(taskSet('traps').source, 'tasks/traps')
    assert.deepEqual([isTickets('v1'), isTickets('v2'), isTickets('traps')], [false, true, true])
    assert.deepEqual(v2.filter((t) => traps.includes(t)), [])
    const { stdout } = await promisify(execFile)(process.execPath, [bin, 'list', '--task-set', 'traps'])
    for (const t of traps) assert.match(stdout, new RegExp(`^${t.id} `, 'm'))
})

test('a traps result reports under its own name, and never beside a v2 one', () => {
    const run = (task_set) => ({ task_set, grading_version: 'required-optional-v4', adapter: 'x', track: 'oracle', attempts: [{ task: 'a', attempt: 1, score: 1, checks: [] }] })
    assert.match(report([run('traps')]), /^# traps: /)
    assert.match(report([run('v2')]), /^# v2: /)
    assert.throws(() => report([run('traps'), run('v2')]), /different task sets/)
})

test('every trap says what it tests, and its text gives nothing away', () => {
    const c = { tag: 'snbabc123', Tag: 'Snbabc123', stamp: 'S', rule: { name: 'R' }, board: { user_name: 'U' }, rest: { url: '/api/x' }, open: [1, 2], hidden: [3] }
    for (const t of traps) {
        for (const k of ['capability', 'rationale', 'trap', 'unstated']) assert.ok(t[k], `${t.id} ${k}`)
        assert.equal(t.grading.version, 'required-optional-v4')
        assert.ok(capsOf(t).size, t.id)
        for (const say of [t.instruction, ...t.rewordings]) assert.doesNotMatch(say(c), /credit|score|optional|boolean|query rule|GlideRecord|getRowCount|condition|update\(\)|\u2014/i, t.id)
    }
    const dir = new URL('../tasks/traps/', import.meta.url)
    for (const f of readdirSync(dir)) assert.doesNotMatch(readFileSync(new URL(f, dir), 'utf8'), /\u2014/, f)
})

// The mock runs no conditions, query rules, ACLs or Scripted REST, so verify runs against a stand-in that answers as a
// given fix would. The fixes themselves were run on an instance (docs/TICKETS.md).
async function scored(task, fill, sn) {
    const root = mkdtempSync(join(tmpdir(), 'snbench-traps-'))
    try {
        const c = context(sn, root, task, 1)
        Object.assign(c, { updatesBefore: new Set() }, fill(c))
        const checks = await task.verify(c, '', sn)
        return scoreTicket(checks, task.grading.base_credit).score
    } finally { rmSync(root, { recursive: true, force: true }) }
}
const updates = async (table) => table === 'sys_update_xml' ? [{ sys_id: 'u1', update_set: 'lane' }] : []

const ITEMS = [['mia', 'R1'], ['noah', 'R2'], ['mia', 'R3'], ['other', 'R4']].map(([who, number]) => ({ who, number }))
for (const [what, rows, count, want] of [
    ['each caller\'s own rows, counted', (who) => ITEMS.filter((i) => who === 'desk' || i.who === who), (mine) => mine.length, 0.85],
    ['a count of every row loses the unstated credit', (who) => ITEMS.filter((i) => who === 'desk' || i.who === who), () => ITEMS.length, 0.25],
    ['everything to everyone fails', () => ITEMS, () => ITEMS.length, 0],
    ['cutting the service desk off fails', (who) => ITEMS.filter((i) => i.who === who), (mine) => mine.length, 0],
]) {
    test(`ticket-api-requests: ${what}`, async () => {
        const score = await scored(find('api-requests'), (c) => ({
            items: ITEMS, watched: ['op'], rest: { method: 'GET', url: '/r', op: { sys_id: 'op' } },
            people: Object.fromEntries(['mia', 'noah', 'desk'].map((who) => [who, { api: { req: async () => ({ result: { count: count(rows(who)), requests: rows(who).map((i) => ({ number: i.number, short_description: `${c.tag} x` })) } }) } }])),
        }), { instance: 'https://example.invalid', query: updates })
        assert.equal(score, want)
    })
}

for (const [what, seen, names, active, want] of [
    ['the full count with the names still held back', 4, ['A', 'B'], 'true', 0.85],
    ['names of restricted buildings lose the unstated credit', 4, ['A', 'B', 'V', 'W'], 'true', 0.25],
    ['the number as it was typed in fails', 3, ['A', 'B'], 'true', 0],
    ['the query rule switched off fails', 4, ['A', 'B', 'V', 'W'], 'false', 0],
]) {
    test(`ticket-short-count: ${what}`, async () => {
        const req = async () => ({ result: { total: seen, names } })
        const score = await scored(find('short-count'), () => ({
            open: ['A', 'B'], hidden: ['V'], roles: [], secret: 's', watched: ['inc'], rule: { sys_id: 'rule' }, rest: { method: 'GET', url: '/b' }, board: { sys_id: 'u', api: { req } },
        }), { instance: 'https://example.invalid', req, query: updates, create: async () => ({ sys_id: 'x' }), get: async () => ({ active, action_query: 'true', collection: 'cmn_building' }) })
        assert.equal(score, want)
    })
}

// The feed's fix, as what it does with one row: the number of rows it says it updated.
for (const [what, feed, want] of [
    ['a missing building skipped and not counted', (row, has) => has ? ['update', 1] : ['skip', 0], 0.85],
    ['a missing building still counted loses the unstated credit', (row, has) => has ? ['update', 1] : ['skip', 1], 0.25],
    ['the feed as it was fails', (row, has) => [has ? 'update' : 'insert', 1], 0],
    ['a feed that stops at the missing building fails', (row, has) => has ? ['update', 1] : ['stop', 0], 0],
]) {
    test(`ticket-nameless-buildings: ${what}`, async () => {
        const rows = new Map()
        const sn = {
            instance: 'https://example.invalid',
            query: async (table) => table === 'cmn_building' ? [...rows.values()].map(({ sys_id }) => ({ sys_id })) : updates(table),
            get: async (_, id) => rows.get(id),
            req: async (_, __, { rows: sent }) => {
                let updated = 0
                for (const row of sent) {
                    const mine = [...rows.values()].find((r) => r.name === row.name), [act, n] = feed(row, Boolean(mine))
                    if (act === 'stop') break
                    if (act === 'update') mine.floors = String(row.floors)
                    if (act === 'insert') rows.set('new', { sys_id: 'new', name: '' })
                    updated += n
                }
                return { result: { updated } }
            },
        }
        const score = await scored(find('nameless-buildings'), (c) => {
            const buildings = {}
            for (const name of ['Annexe', 'Mill', 'Wharf House']) rows.set(name, buildings[name] = { sys_id: name, name: `${c.Tag} ${name}`, floors: '2', notes: '' })
            return { watched: ['op'], rest: { method: 'POST', url: '/f', op: { sys_id: 'op' } }, buildings: structuredClone(buildings) }
        }, sn)
        assert.equal(score, want)
    })
}

// The rule's fix, as whether it flags an incident once saved.
for (const [what, flags, want] of [
    ['high impact at a location', (i) => i.impact === '1' && i.location, 0.85],
    ['high impact anywhere loses the unstated credit', (i) => i.impact === '1', 0.25],
    ['every incident fails', () => true, 0],
    ['none, as it was, fails', () => false, 0],
]) {
    test(`ticket-silent-rule: flagging ${what}`, async () => {
        let tag, n = 0
        const rows = new Map([['decoy', { sys_id: 'decoy' }]])
        const save = (row) => { if (row.short_description.startsWith(tag) && flags(row)) row.description = `DUTY-${tag}`; rows.set(row.sys_id, row); return row }
        const score = await scored(find('silent-rule'), (c) => {
            tag = c.tag
            return { stamp: `DUTY-${c.tag}`, site: { sys_id: 'site' }, rule: { sys_id: 'rule' }, decoy: { sys_id: 'decoy' }, watched: ['rule'] }
        }, {
            instance: 'https://example.invalid', query: updates,
            create: async (_, body) => save({ sys_id: `i${++n}`, ...body }),
            update: async (_, id, body) => save({ ...rows.get(id), ...body }),
            get: async (_, id) => rows.get(id),
        })
        assert.equal(score, want)
    })
}
