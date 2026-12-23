// What the table, app and update set tickets need of the mock beyond plain records: tables that extend tables, the
// dictionary's defaults and overrides, auditing by its settings, apps that may or may not reach each other, people who sign in
// with a role, and update set files. It only touches tables an attempt makes itself (u_ and x_), so everything else behaves as before.
// These are rules read in ServiceNow's documentation, not seen on an instance: docs/TICKETS.md lists what still has to be proved there.
import vm from 'node:vm'

export const own = (table) => /^[ux]_/.test(table)
const attributes = (s) => String(s || '').split(',').map((x) => x.trim()).filter(Boolean)
const row = (store, table, test) => store.rows(table).find(test)

// ---------- tables that extend tables ----------

export const tableRow = (store, name) => row(store, 'sys_db_object', (t) => t.name === name)
export const exists = (store, name) => !own(name) || Boolean(tableRow(store, name))
// The table, its parent and so on up.
export function lineage(store, name) {
    const out = [name]
    for (let t = tableRow(store, name); t?.super_class;) { t = store.table('sys_db_object').get(t.super_class); if (t) out.push(t.name) }
    return out
}
const family = (store, name) => [name, ...store.rows('sys_db_object').filter((t) => own(t.name) && t.name !== name && lineage(store, t.name).includes(name)).map((t) => t.name)]
export const familyRows = (store, name) => family(store, name).flatMap((t) => store.rows(t))
// The table a record of this one, or of a child of it, is stored in.
export const classOf = (store, table, id) => (own(table) && family(store, table).find((t) => store.table(t).has(id))) || table
export function dropTable(store, name) {
    for (const t of ['sys_dictionary', 'sys_dictionary_override']) for (const r of store.rows(t).filter((x) => x.name === name)) store.table(t).delete(r.sys_id)
    store.tables.delete(name)
}

// ---------- the dictionary ----------

const entry = (store, table, element) => { for (const t of lineage(store, table)) { const r = row(store, 'sys_dictionary', (x) => x.name === t && x.element === element); if (r) return r } }
// A field as one table sees it: the entry where it was defined, with that table's own override, or its nearest parent's, over it.
function field(store, table, element) {
    const base = entry(store, table, element)
    if (!base) return null
    const out = { ...base }
    for (const t of lineage(store, table)) {
        if (t === base.name) break
        // One that names no base table is saved and does nothing, as on an instance.
        const over = row(store, 'sys_dictionary_override', (x) => x.name === t && x.element === element && x.base_table)
        if (!over) continue
        for (const k of ['default_value', 'mandatory', 'read_only', 'attributes']) if (over[`${k}_override`] === 'true') out[k] = over[k] || ''
        break
    }
    return out
}
const elements = (store, table) => [...new Set(lineage(store, table).flatMap((t) => store.rows('sys_dictionary').filter((r) => r.name === t && r.element).map((r) => r.element)))]
export const isJournal = (store, table, element) => own(table) && /^journal/.test(entry(store, table, element)?.internal_type || '')
export const known = (store, table, data) => Object.fromEntries(Object.entries(data).filter(([k]) => /^sys_/.test(k) || entry(store, table, k)))
export const defaults = (store, table) => Object.fromEntries(elements(store, table).map((k) => [k, field(store, table, k).default_value || '']))
export const meta = (store, table) => ({ columns: Object.fromEntries(elements(store, table).map((k) => { const f = field(store, table, k); return [k, { name: k, label: f.column_label, type: f.internal_type, mandatory: f.mandatory === 'true' }] })) })
// A unique column takes a value once. Blanks may repeat.
export const taken = (store, table, id, data) => own(table) && elements(store, table).some((k) => data[k] && field(store, table, k).unique === 'true' && store.rows(table).some((r) => r.sys_id !== id && r[k] === String(data[k])))
// Auditing is the table's own tick, not its parent's. With an inclusion list a field needs audit=true; without one, no_audit leaves it out.
export function audits(store, table, element) {
    const t = row(store, 'sys_dictionary', (r) => r.name === table && !r.element), f = field(store, table, element)
    if (t?.audit !== 'true' || !f) return false
    const has = attributes(f.attributes)
    return attributes(t.attributes).includes('audit_type=whitelist') ? has.includes('audit=true') : !has.some((x) => /^no_audit(=|$)/.test(x))
}

// ---------- application files ----------

export const FILES = ['sysevent_register', 'sys_dictionary', 'sys_dictionary_override', 'sys_db_object', 'sys_user_role', 'sys_security_acl', 'sys_security_acl_role', 'sys_ws_definition', 'sys_ws_operation', 'sys_restricted_caller_access', 'sys_scope_privilege', 'sysevent_email_action', 'sys_report', 'sys_report_users_groups', 'question_choice', 'catalog_ui_policy', 'catalog_ui_policy_action', 'catalog_script_client', 'user_criteria', 'sc_cat_item_user_criteria_mtom']
// The customer updates of the dictionary and of choices are named for the table and field, every other file's for its sys_id.
export const updateName = (table, r) => table === 'sys_dictionary' ? `sys_dictionary_${r.name}_${r.element || 'null'}` : table === 'sys_choice' ? `sys_choice_${r.name}_${r.element}` : `${table}_${r.sys_id}`
// What the platform fills in on these when they are made: a choice is live, and an API's address is its scope's, or the company's in Global.
export const fillIn = (store, table, r) => table === 'sys_choice' ? { inactive: r.inactive || 'false' } : table === 'sys_ws_definition' && r.service_id && !r.base_uri ? { base_uri: `/api/${store.table('sys_app').get(r.sys_scope)?.scope || '12345'}/${r.service_id}` } : {}
// The access rules a table asks for when it is made with a role.
export const tableRules = (r) => r.create_access_controls === 'true' && r.user_role ? ['read', 'write', 'create', 'delete'].map((operation) => ({ name: r.name, operation, type: 'record', active: 'true', ...(r.sys_scope ? { sys_scope: r.sys_scope } : {}) })) : []
export const metadata = (store, tables) => tables.flatMap((t) => store.rows(t).map((r) => ({ ...r, sys_class_name: t, sys_name: r.name || r.event_name || '', sys_scope: r.sys_scope || 'global' })))

// ---------- people ----------

const roles = (store, user) => store.rows('sys_user_has_role').filter((r) => r.user === user.sys_id).map((r) => r.role)
// Whether the signed-in person may do this to a table an attempt made: an access rule for the operation has to name a role they hold.
export function allowed(store, table, operation) {
    if (!store.actor || !own(table)) return true
    const t = tableRow(store, table), mine = roles(store, store.actor)
    return t?.ws_access !== 'false' && store.rows('sys_security_acl').some((a) => a.name === table && a.operation === operation && a.active !== 'false' && store.rows('sys_security_acl_role').some((x) => x.sys_security_acl === a.sys_id && mine.includes(x.sys_user_role)))
}

// Who sees a catalog item: everyone, or with user criteria on it, the people at one of their locations.
export const catalog = (store) => ({ CatItem: function (id) {
    this.canView = (_, user) => {
        const on = store.rows('sc_cat_item_user_criteria_mtom').filter((m) => m.sc_cat_item === id).map((m) => store.table('user_criteria').get(m.user_criteria))
        return !on.length || on.some((u) => u?.active === 'true' && u.location && u.location === store.table('sys_user').get(user)?.location)
    }
} })

// ---------- apps reaching each other ----------

export class GlideDateTime {
    constructor() { this.at = new Date() }
    addDaysUTC(n) { this.at.setUTCDate(this.at.getUTCDate() + n) }
    getDate() { return this.at.toISOString().slice(0, 10) }
}
// Another app's script is refused unless its settings let this app in. A refusal leaves a request for the script's owner, once.
function mayCall(store, app, source, script) {
    if (script.sys_scope === app) return true
    if (script.access !== 'public') return false
    if (script.caller_access !== '2') return true
    const asked = store.rows('sys_restricted_caller_access').filter((r) => r.source_scope === app && r.target_scope === script.sys_scope && r.operation === 'execute')
    if (asked.some((r) => r.status === '2' && (r.target_type === '3' || r.target === script.sys_id))) return true
    if (!asked.some((r) => r.target === script.sys_id)) store.insert('sys_restricted_caller_access', { source_scope: app, source_type: '22', source, source_table: 'sys_ws_operation', target_scope: script.sys_scope, target_type: '2', target: script.sys_id, target_table: 'sys_script_include', operation: 'execute', status: '0', sys_scope: script.sys_scope })
    return false
}
function namespaces(store, app, source) {
    return Object.fromEntries(store.rows('sys_app').map((a) => [a.scope, new Proxy({}, { get: (_, name) => {
        const script = row(store, 'sys_script_include', (s) => s.name === name && s.sys_scope === a.sys_id)
        if (!script) return undefined
        if (!mayCall(store, app, source, script)) return function () { throw new Error(`Illegal access to private script include ${name} in scope ${a.scope}`) }
        const ctx = vm.createContext({ Class: { create: () => function () { this.initialize?.(...arguments) } } })
        vm.runInContext(script.script, ctx)
        return ctx[name]
    } })]))
}
// A record from an app's script: what the table lets other apps do, whatever a cross-scope privilege record says.
const guard = (store, GlideRecord, app) => function (table) {
    const gr = new GlideRecord(table), t = tableRow(store, table)
    if (!t || !own(table) || t.sys_scope === app) return gr
    const may = (k) => t.access === 'public' && t[k] === 'true'
    const refuse = { insert: ['create_access', () => null], update: ['update_access', () => null], deleteRecord: ['delete_access', () => false], get: ['read_access', () => false], query: ['read_access', () => undefined] }
    return new Proxy(gr, { get: (o, k) => (k in refuse && !may(refuse[k][0]) ? refuse[k][1] : o[k]), set: (o, k, v) => { o[k] = v; return true } })
}
// A Scripted REST resource, run in its own app's scope. Answers nothing when no resource is at the address.
export function scripted(store, method, path, body, { runScript, makeGlideRecord }) {
    for (const api of store.rows('sys_ws_definition')) {
        if (!api.base_uri || !path.startsWith(`${api.base_uri}/`) || api.active === 'false') continue
        for (const op of store.rows('sys_ws_operation').filter((o) => o.web_service_definition === api.sys_id && o.http_method === method && o.active !== 'false')) {
            const at = new RegExp(`^${op.relative_path.replace(/\{(\w+)\}/g, '(?<$1>[^/]+)')}$`).exec(path.slice(api.base_uri.length))
            if (!at) continue
            let out, status = 200
            const pathParams = Object.fromEntries(Object.entries(at.groups || {}).map(([k, v]) => [k, decodeURIComponent(v)]))
            runScript(store, op.operation_script, { request: { body: { data: body }, pathParams }, response: { setBody: (x) => (out = x), setStatus: (n) => (status = n) }, ...namespaces(store, op.sys_scope, op.sys_id), GlideRecord: guard(store, makeGlideRecord(store), op.sys_scope) })
            return [status, { result: JSON.parse(JSON.stringify(out ?? {})) }]
        }
    }
}

// ---------- update set files ----------

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const unesc = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&')
const cdata = (s) => `<![CDATA[${String(s).replace(/\]\]>/g, ']]]]><![CDATA[>')}]]>`
const tags = (r) => Object.entries(r).map(([k, v]) => `<${k}>${k === 'payload' ? cdata(v) : esc(v)}</${k}>`).join('')
// A whole set as Export to XML writes it.
export function exportSet(store, id, newId, stamp) {
    const set = store.table('sys_update_set').get(id), remote = newId()
    if (!set) return '<html>not found</html>'
    const head = { application: 'global', application_name: 'Global', application_scope: 'global', description: set.description || '', name: set.name, remote_sys_id: id, state: 'loaded', sys_id: remote }
    const updates = store.rows('sys_update_xml').filter((u) => u.update_set === id).map((u) => `<sys_update_xml action="INSERT_OR_UPDATE">${tags({ action: u.action, application: 'global', category: 'customer', name: u.name, payload: u.payload, remote_update_set: remote, sys_id: newId(), type: u.type })}</sys_update_xml>`)
    return `<?xml version="1.0" encoding="UTF-8"?><unload unload_date="${stamp()}">\n<sys_remote_update_set action="INSERT_OR_UPDATE">${tags(head)}</sys_remote_update_set>\n${updates.join('\n')}\n</unload>\n`
}
// Loads such a file, as the Import XML form does.
export function importSet(store, xml) {
    for (const [, table, body] of xml.matchAll(/<(sys_remote_update_set|sys_update_xml)\b[^>]*>([\s\S]*?)<\/\1>/g)) {
        const r = {}
        for (const [, k, raw] of body.matchAll(/<([a-z0-9_]+)(?:\s[^>]*)?>((?:<!\[CDATA\[[\s\S]*?\]\]>)+|[^<]*)<\/\1>/g)) r[k] = raw.startsWith('<![CDATA[') ? raw.replace(/\]\]\]\]><!\[CDATA\[>/g, ']]>').slice(9, -3) : unesc(raw)
        store.insert(table, r)
    }
}
// A preview here finds only what it finds on the instance a set came from: its own updates are no newer than the ones there.
export function previewProblems(store, set) {
    for (const u of store.rows('sys_update_xml').filter((x) => x.remote_update_set === set.sys_id)) {
        if (!/<record_update\b/.test(u.payload || '')) store.insert('sys_update_preview_problem', { remote_update_set: set.sys_id, remote_update: u.sys_id, type: 'error', description: `The update ${u.name} has no payload` })
        else if (store.rows('sys_update_xml').some((x) => x.name === u.name && x.update_set)) store.insert('sys_update_preview_problem', { remote_update_set: set.sys_id, remote_update: u.sys_id, type: 'error', description: 'Found a local update that is newer than this one' })
    }
}
