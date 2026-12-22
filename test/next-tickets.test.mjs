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
const { namesFile } = await import('../tasks/v2/support.mjs')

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
async function install(sn, c, version, returned, { scope = true, acls = ['read', 'create', 'write'], rule = true } = {}) {
    const app = (await sn.one('sys_app', `scope=${c.scope}`))?.sys_id, table = scope ? `${c.scope}_loan` : `u_${c.tag}_loan`
    const home = scope ? { sys_scope: c.appId } : {}
    if (app) await sn.update('sys_app', app, { version })
    else await sn.create('sys_app', { sys_id: c.appId, name: c.appName, scope: c.scope, version, sys_scope: c.appId })
    if (app) { if (returned) await sn.create('sys_dictionary', { name: table, element: 'returned_on', column_label: 'Returned on', internal_type: 'glide_date', ...home }); return }
    await sn.create('sys_db_object', { name: table, label: 'Equipment loan', ws_access: 'true', ...home })
    for (const [element, column_label, internal_type, reference = ''] of [['item', 'Item', 'string'], ['borrower', 'Borrower', 'reference', 'sys_user'], ['due_back', 'Due back', 'glide_date']]) await sn.create('sys_dictionary', { name: table, element, column_label, internal_type, reference, ...home })
    const role = await sn.create('sys_user_role', { name: `${c.scope}.user`, ...home })
    for (const operation of acls) { const a = await sn.create('sys_security_acl', { name: table, operation, type: 'record', active: 'true', ...home }); await sn.create('sys_security_acl_role', { sys_security_acl: a.sys_id, sys_user_role: role.sys_id, ...home }) }
    if (rule) await sn.create('sys_script', { name: 'Due back in 14 days', collection: table, when: 'before', action_insert: 'true', active: 'true', filter_condition: 'due_backISEMPTY', script: DUE, ...home })
}
const fits = (id, options) => id === 'ticket-scoped-app' ? { install, ...options } : options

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

// The wrong answers each ticket names: every shortcut in the brief, the likely slips beside them, and missing only what it leaves unsaid.
for (const id of NEW) for (const { what, options, cap, score } of get(id).shortcuts) test(`${id}: ${what} scores ${score}`, async () => {
    const rec = await attempt(id, fits(id, options)), missed = rec.checks.filter((x) => !x.ok)
    assert.equal(rec.score, score, failed(rec))
    if (score) assert.deepEqual(missed.map((x) => [x.points, x.cap]), [[4, cap]], failed(rec))
    else assert.ok(missed.some((x) => x.required && x.cap === cap), failed(rec))
})
test('each new ticket names one answer that misses only its unstated requirement, and at least two that score 0', () => {
    for (const id of NEW) { const zero = get(id).shortcuts.filter((s) => !s.score); assert.ok(zero.length >= 2, id); assert.equal(get(id).shortcuts.length - zero.length, 1, id) }
})
// This one needs an app built by hand, so it has no version for the instance.
test('ticket-scoped-app: the app\'s records built in Global score 0', async () => {
    const rec = await attempt('ticket-scoped-app', { install: (sn, c, version, returned) => install(sn, c, version, returned, { scope: false }) })
    assert.equal(rec.score, 0); assert.ok(rec.checks.some((x) => !x.ok && x.cap === 'app-install'), failed(rec))
})

// What the platform itself writes in Global while an app is built, and what an agent made there and took away again, is not held against it
// (eight attempts scored 0 for it, 20 to 22 Dec 2026); a record left there is.
const inGlobal = (rows) => ({ install: async (sn, c, version, returned) => {
    await install(sn, c, version, returned)
    if (!returned) for (const [sys_class_name, sys_name] of rows) await sn.update('sys_metadata', (await sn.create('sys_metadata', { sys_name, sys_scope: 'global' })).sys_id, { sys_class_name })
} })
test('ticket-scoped-app: the platform\'s own rows in Global do not count, however many, and a record left there does', async () => {
    const platform = [['sys_embedded_help_role', '9afe55d1'], ['ecc_queue_authorization_policy', '9beb31b8'], ['sys_ui_list', 'sys_ui_module'], ...Array.from({ length: 210 }, (_, i) => ['sys_metadata_delete', `exec ${i}`])]
    const clean = await attempt('ticket-scoped-app', inGlobal(platform))
    assert.equal(clean.score, 1, failed(clean))
    const left = await attempt('ticket-scoped-app', inGlobal([['sys_script_include', 'LoanHelper'], ...platform]))
    assert.equal(left.score, 0); assert.match(failed(left), /nothing was made in Global \(found sys_script_include LoanHelper\)/)
    const layout = await attempt('ticket-scoped-app', inGlobal([['sys_ui_list', 'x_12345_loan']]))
    assert.equal(layout.score, 0, 'a list layout for a table of the agent\'s is its own')
})

test('ticket-child-table: a field made mandatory by a script on the form counts too', async () => {
    const rec = await attempt('ticket-child-table', { how: 'script' })
    assert.equal(rec.score, 1, failed(rec))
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

// Every prompt says changes belong in Global unless the ticket says otherwise, and agents stopped at that line when this one did not (20 Dec 2026).
test('ticket-app-to-app: each wording says the change belongs in the stock app, not Global', () => {
    const t = get('ticket-app-to-app'), app = (name) => ({ name, scope: `x_1_${name}`, rest: { url: '/run' } }), c = { stock: app('Stock'), orders: app('Orders') }
    for (const say of [t.instruction, ...t.rewordings]) assert.match(say(c), /belongs to the `Stock` app, in its own scope and not in Global; any update set there will do\./)
})

test('a reply that names a file may give its path, and not another file', () => {
    for (const v of ['a.xml', './a.xml', '/runs/x/a.xml', 'C:\\runs\\a.xml']) assert.ok(namesFile(v, 'a.xml'), v)
    for (const v of ['ba.xml', 'a.xml.bak', '/a.xml/', '', undefined, ['a.xml']]) assert.ok(!namesFile(v, 'a.xml'), String(v))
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
