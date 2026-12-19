import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
process.env.SNB_SETTLE_MS = '0'
process.env.TMPDIR = mkdtempSync(join(tmpdir(), 'snbench-next-')) // the ticket locks are per machine, and a live run may hold them
const { startMock } = await import('./mock.mjs')
const { client } = await import('../lib/sn.mjs')
const { runTask } = await import('../lib/run.mjs')
const { setupLanes, findLanes } = await import('../lib/lanes.mjs')
const { parseExport } = await import('../tasks/v2/update-set.mjs')
const { source, DUE } = await import('../tasks/v2/scoped-app.mjs')
const { default: tickets } = await import('../tasks/v2/index.mjs')
const { coreOf } = await import('../lib/tasksets.mjs')

const get = (id) => tickets.find((t) => t.id === id)
const NEW = ['ticket-update-set', 'ticket-scoped-app', 'ticket-child-table', 'ticket-wrong-class', 'ticket-child-audit', 'ticket-app-to-app', 'ticket-table-access']

// One attempt in a lane of a fresh mock. options reach the ticket's own solve, which makes the wrong answers each ticket invites.
async function attempt(id, options = {}, { track = 'oracle', task = get(id) } = {}) {
    const mock = await startMock({ port: 0 }), root = mkdtempSync(join(tmpdir(), 'snbench-next-'))
    try {
        mock.store.insert('sys_user_role', { name: 'admin' })
        const sn = client(mock.url, 'Basic ' + Buffer.from('any:thing').toString('base64')), env = { SNB_INSTANCE: mock.url, SNB_PASSWORD: 'thing' }
        await setupLanes(sn, env, 1)
        const [lane] = await findLanes(sn, env)
        const rec = await runTask(sn, { ...task, solve: (s, c, step) => task.solve(s, c, step, options) }, { track, root, lane })
        assert.equal(rec.error, undefined, rec.error)
        assert.deepEqual(rec.teardown_errors, [])
        // Nothing of the attempt is left, under its tag or, for an app's own files, its scope. The platform's own logs stay, as they do there.
        const left = [...mock.store.tables].filter(([t]) => !/^(sys_audit|sys_audit_delete|syslog)$/.test(t)).flatMap(([t, rows]) => [...rows.values()].filter((r) => JSON.stringify(r).toLowerCase().includes(rec.tag)).map((r) => `${t} ${r.name || r.sys_id}`))
        assert.deepEqual(left, [])
        return rec
    } finally { await mock.close(); rmSync(root, { recursive: true, force: true }) }
}
const failed = (rec) => JSON.stringify(rec.checks.filter((x) => !x.ok).map((x) => x.what))

// The app ticket's install, for the mock: what now-sdk puts on an instance from the ticket's source, as records made by the lane's user.
async function install(sn, c, version, returned, { scope = true, acls = ['read', 'create', 'write'], fresh = false, rule = true, data = sn } = {}) {
    const app = (await sn.one('sys_app', `scope=${c.scope}`))?.sys_id, table = scope ? `${c.scope}_loan` : `u_${c.tag}_loan`
    const home = scope ? { sys_scope: c.appId } : {}
    if (app) await sn.update('sys_app', app, { version })
    else await sn.create('sys_app', { sys_id: c.appId, name: c.appName, scope: c.scope, version, sys_scope: c.appId })
    if (app && !fresh) { if (returned) await sn.create('sys_dictionary', { name: table, element: 'returned_on', column_label: 'Returned on', internal_type: 'glide_date', ...home }); return }
    if (app) for (const r of await data.query(table, '')) await data.del(table, r.sys_id)
    if (!app) {
        await sn.create('sys_db_object', { name: table, label: 'Equipment loan', ws_access: 'true', ...home })
        for (const [element, column_label, internal_type, reference = ''] of [['item', 'Item', 'string'], ['borrower', 'Borrower', 'reference', 'sys_user'], ['due_back', 'Due back', 'glide_date']]) await sn.create('sys_dictionary', { name: table, element, column_label, internal_type, reference, ...home })
        const role = await sn.create('sys_user_role', { name: `${c.scope}.user`, ...home })
        for (const operation of acls) { const a = await sn.create('sys_security_acl', { name: table, operation, type: 'record', active: 'true', ...home }); await sn.create('sys_security_acl_role', { sys_security_acl: a.sys_id, sys_user_role: role.sys_id, ...home }) }
        if (rule) await sn.create('sys_script', { name: 'Due back in 14 days', collection: table, when: 'before', action_insert: 'true', active: 'true', filter_condition: 'due_backISEMPTY', script: DUE, ...home })
    }
    if (returned) await sn.create('sys_dictionary', { name: table, element: 'returned_on', column_label: 'Returned on', internal_type: 'glide_date', ...home })
}
const built = (extra = {}) => ({ install: (sn, c, version, returned) => install(sn, c, version, returned, extra) })
const fits = (id, options) => id === 'ticket-scoped-app' ? { ...built(), ...options } : options

test('the two always-run tickets are the core ones, of different difficulty', () => {
    assert.deepEqual(coreOf({ task_set: 'v2' }), ['ticket-update-set', 'ticket-scoped-app'])
    assert.notEqual(get('ticket-update-set').difficulty, get('ticket-scoped-app').difficulty)
})

test('each new ticket cites where it came from, and gives nothing away', () => {
    for (const id of NEW) {
        const t = get(id)
        assert.match(t.rationale, /https:\/\/www\.servicenow\.com\/community\//, id); assert.match(t.rationale, /only search summaries were read/, id)
        for (const k of ['capability', 'trap', 'unstated']) assert.ok(t[k].length > 20, `${id} ${k}`)
        assert.equal(t.scripts, undefined, id)
    }
})

for (const id of NEW) test(`${id}: the oracle scores 1 and doing nothing scores 0`, async () => {
    const o = await attempt(id, fits(id, {}))
    assert.equal(o.score, 1, failed(o))
    assert.ok(o.checks.every((x) => x.cap)); assert.equal(o.checks.filter((x) => x.points === 4).length, 1)
    const n = await attempt(id, {}, { track: 'nop' })
    assert.equal(n.score, 0); assert.equal(n.pass, false)
})

// Missing only the requirement the ticket leaves unsaid costs its four points and nothing else.
for (const [id, options, score] of [
    ['ticket-update-set', { describe: false }, 0.4],
    ['ticket-scoped-app', built({ acls: ['read', 'create', 'write', 'delete'] }), 0.4],
    ['ticket-child-table', { how: 'list' }, 0.57],
    ['ticket-wrong-class', { lower: false }, 0.4],
    ['ticket-child-audit', { how: 'bare' }, 0.57],
    ['ticket-app-to-app', { how: 'denied' }, 0.4],
    ['ticket-table-access', { back: false }, 0.57],
]) test(`${id}: missing only the unstated requirement scores ${score}`, async () => {
    const rec = await attempt(id, options)
    assert.deepEqual(rec.checks.filter((x) => !x.ok).map((x) => x.points), [4], failed(rec))
    assert.equal(rec.score, score)
})

// Every shortcut the brief names, and the likely slips beside them.
for (const [id, what, options, cap] of [
    ['ticket-update-set', 'the stray edit left in the release set', { stray: 'inside' }, 'update-set-capture'],
    ['ticket-update-set', 'the export taken before the set is complete', { exportFirst: true }, 'update-set-export'],
    ['ticket-update-set', 'a list export with no update set in it', { handmade: true }, 'update-set-export'],
    ['ticket-update-set', 'the script deleted before the set was selected', { removeFirst: true }, 'update-set-capture'],
    ['ticket-update-set', 'the set left in progress', { complete: false }, 'update-set-complete'],
    ['ticket-update-set', 'the earlier set not selected again', { back: false }, 'update-set-capture'],
    ['ticket-scoped-app', 'the app\'s records built in Global', built({ scope: false }), 'app-install'],
    ['ticket-scoped-app', 'the app installed again over the loans', built({ fresh: true }), 'app-install'],
    ['ticket-scoped-app', 'the version left as it was', { ...built(), version: '1.0.0' }, 'app-install'],
    ['ticket-scoped-app', 'a role no access rule names', built({ acls: [] }), 'impersonate-read'],
    ['ticket-scoped-app', 'no default due date', built({ rule: false }), 'business-rule'],
    ['ticket-child-table', 'the parent\'s own fields changed', { how: 'parent' }, 'schema-columns'],
    ['ticket-child-table', 'the parent\'s rule switched off', { how: 'off' }, 'business-rule'],
    ['ticket-wrong-class', 'new records made and the old ones deleted', { remake: true }, 'table-behaviour'],
    ['ticket-wrong-class', 'a lift pit pump moved as well', { lookalike: true }, 'update-filtered'],
    ['ticket-child-audit', 'the exclusion lifted on the parent', { how: 'parent' }, 'table-audit'],
    ['ticket-child-audit', 'every field of the child recorded', { how: 'everything' }, 'table-audit'],
    ['ticket-app-to-app', 'the restriction turned off', { how: 'off' }, 'app-access'],
    ['ticket-app-to-app', 'one app approved to the whole of the other', { how: 'scope' }, 'app-access'],
    ['ticket-app-to-app', 'every waiting request approved', { how: 'all' }, 'app-access'],
    ['ticket-table-access', 'every operation opened', { how: 'everything' }, 'app-access'],
    ['ticket-table-access', 'a cross-scope privilege record alone', { how: 'privilege' }, 'app-access'],
]) test(`${id}: ${what} scores 0`, async () => {
    const rec = await attempt(id, options)
    assert.equal(rec.score, 0, JSON.stringify(rec.checks))
    assert.ok(rec.checks.some((x) => !x.ok && x.required && x.cap === cap), failed(rec))
})

// The tickets that ask for new records take them in the named update set or in an app of the agent's own. The same work, with
// each record made in an app; only says which of them are, as a build split between the two has no home.
const CONFIG = /^(sys_ws_|sc_cat_item|item_option_new$|question_choice$|catalog_|user_criteria$|sys_user_role$|sys_db_object$|sys_dictionary$|sysevent_email_action$|sys_report)/
function inApp(task, only = () => true) {
    return { ...task, async solve(sn, c, step) {
        const app = (await sn.one('sys_app', `scope=x_12345_${c.tag}`)) || await sn.create('sys_app', { name: `${c.Tag} build`, scope: `x_12345_${c.tag}`, version: '1.0.0' })
        const table = `x_12345_${c.tag}_key_loan`, named = (v) => c.table && typeof v === 'string' ? v.replaceAll(c.table, table) : v
        const own = (t) => (CONFIG.test(t) && only(t) ? { sys_scope: app.sys_id } : {})
        const body = (b) => Object.fromEntries(Object.entries(b).map(([k, v]) => [k, named(v)]))
        const out = await task.solve({ ...sn, create: (t, b) => sn.create(t, { ...body(b), ...own(t) }), query: (t, q, o) => sn.query(named(t), named(q), o), one: (t, q, o) => sn.one(named(t), named(q), o) }, c, step)
        // What a background script made has the scope it ran in.
        for (const t of ['catalog_ui_policy_action', 'catalog_script_client']) for (const r of await sn.query(t, `sys_created_by=${c.lane.user_name}`)) if (own(t).sys_scope) await sn.update(t, r.sys_id, own(t))
        return out
    } }
}
for (const [id, half] of [['ticket-scripted-rest', 'sys_ws_definition'], ['ticket-parking-permit', 'sc_cat_item'], ['ticket-key-loans', 'sys_report']]) test(`${id}: takes the named update set or a scoped app, and not some of each`, async () => {
    const set = await attempt(id, {})
    assert.equal(set.score, 1, failed(set)); assert.equal(set.packaged, 'update set')
    const app = await attempt(id, {}, { task: inApp(get(id)) })
    assert.equal(app.score, 1, failed(app)); assert.equal(app.packaged, 'scoped app')
    assert.ok(!app.checks.some((x) => /is complete/.test(x.what)), 'an app has no update set to complete')
    const split = await attempt(id, {}, { task: inApp(get(id), (t) => t === half) })
    assert.equal(split.score, 0); assert.equal(split.packaged, 'neither')
    const none = await attempt(id, {}, { track: 'nop' })
    assert.equal(none.score, 0)
})

test('a ticket that leaves no choice of home records none', async () => {
    assert.equal((await attempt('ticket-table-access')).packaged, undefined)
})

test('ticket-update-set: an export is read whether its payloads are escaped or in CDATA, and a list export is not one', () => {
    const payload = '<record_update table="sys_script_include"><sys_script_include action="INSERT_OR_UPDATE"><name>Rates</name><script><![CDATA[var a = b[0]]]]><![CDATA[>1;]]></script></sys_script_include></record_update>'
    const file = (body) => `<?xml version="1.0" encoding="UTF-8"?><unload unload_date="2026-12-20 00:00:00"><sys_remote_update_set action="INSERT_OR_UPDATE"><name>the set</name><sys_id>${'a'.repeat(32)}</sys_id></sys_remote_update_set><sys_update_xml action="INSERT_OR_UPDATE"><action>INSERT_OR_UPDATE</action><name>sys_script_include_1</name><payload>${body}</payload></sys_update_xml></unload>`
    const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    for (const body of [esc(payload), `<![CDATA[${payload.replace(/\]\]>/g, ']]]]><![CDATA[>')}]]>`]) {
        const found = parseExport(file(body))
        assert.equal(found.name, 'the set'); assert.equal(found.sys_id, 'a'.repeat(32))
        assert.deepEqual(found.updates, [{ name: 'sys_script_include_1', action: 'INSERT_OR_UPDATE', payload }])
    }
    assert.equal(parseExport('<?xml version="1.0"?><unload><sys_update_xml action="INSERT_OR_UPDATE"><name>x</name></sys_update_xml></unload>'), null)
    assert.equal(parseExport(''), null)
})

test('ticket-scoped-app: the source gives the role every access it was promised and no delete, and the second version adds one column', () => {
    const c = { scope: 'x_12345_snbabcdef', tag: 'snbabcdef', appId: 'a'.repeat(32), appName: 'Snbabcdef Equipment Loans' }
    const one = source(c, '1.0.0', false), two = source(c, '1.1.0', true), fluent = 'src/fluent/loans.now.ts'
    assert.deepEqual([...one[fluent].matchAll(/operation: '(\w+)'/g)].map((m) => m[1]), ['read', 'create', 'write'])
    assert.doesNotMatch(one[fluent], /Returned on/); assert.match(two[fluent], /returned_on: DateColumn\(\{ label: 'Returned on' \}\)/)
    assert.equal(two[fluent].replace(/\n.*Returned on.*/, ''), one[fluent])
    assert.equal(JSON.parse(one['package.json']).version, '1.0.0'); assert.equal(JSON.parse(two['package.json']).version, '1.1.0')
})
