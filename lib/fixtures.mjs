import { randomBytes, randomInt } from 'node:crypto'

export const int = (lo, hi) => randomInt(lo, hi + 1)
export const pick = (xs) => xs[randomInt(xs.length)]
export const shuffle = (xs) => {
    const a = [...xs]
    for (let i = a.length - 1; i > 0; i--) {
        const j = randomInt(i + 1)
        ;[a[i], a[j]] = [a[j], a[i]]
    }
    return a
}

// Runs fn over items, n at a time, keeping order.
export async function all(items, n, fn) {
    const out = []
    for (let i = 0; i < items.length; i += n) out.push(...(await Promise.all(items.slice(i, i + n).map(fn))))
    return out
}

// Polls a CI/CD API progress record until it finishes: 2 is done, 3 failed, 4 cancelled.
export async function waitProgress(sn, id, timeoutSeconds = 600) {
    const end = Date.now() + timeoutSeconds * 1000
    for (;;) {
        const { result } = await sn.req('GET', `/api/sn_cicd/progress/${id}`)
        if (['2', '3', '4'].includes(String(result.status))) return result
        if (Date.now() > end) throw new Error(`CI/CD progress ${id} still running after ${timeoutSeconds}s`)
        await new Promise((r) => setTimeout(r, 3000))
    }
}

// The rows of a journal field on one record, written in order so they sort by creation.
export async function addJournal(sn, table, id, field, values) {
    for (const v of values) await sn.update(table, id, { [field]: v })
}

// Versions, and captures when there are more than a few, go in one script for every 200, by sys_id: the Table API refuses to
// delete a version, and the script that then runs for each takes two seconds.
export async function deleteWhere(sn, table, q) {
    const ids = (await sn.query(table, q, { fields: 'sys_id' })).map((r) => r.sys_id)
    if (table !== 'sys_update_version' && !(table === 'sys_update_xml' && ids.length > 5)) {
        for (const id of ids) await sn.del(table, id)
        return
    }
    for (let i = 0; i < ids.length; i += 200) await sn.exec(`var gr = new GlideRecord('${table}');\ngr.addQuery('sys_id', 'IN', '${ids.slice(i, i + 200)}');\ngr.query();\nwhile (gr.next()) { gr.setWorkflow(false); gr.deleteRecord(); }\nreturn 'ok';`)
}

// ---------- update sets as XML ----------

const xmlEsc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const xmlUnesc = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&')
const fields = (o) => Object.entries(o).map(([k, v]) => `<${k}>${xmlEsc(v)}</${k}>`).join('')
export const sysId = () => randomBytes(16).toString('hex')

// An update set as "Export to XML" writes it: the retrieved set, then one customer update a
// record, each carrying the record as its payload. records are { table, type, row }.
export function updateSetXml(set, records) {
    const updates = records.map(({ table, type, row }) => {
        const payload = `<?xml version="1.0" encoding="UTF-8"?><record_update table="${table}"><${table} action="INSERT_OR_UPDATE">${fields(row)}</${table}></record_update>`
        const u = { action: 'INSERT_OR_UPDATE', application: set.application || 'global', category: 'customer', name: `${table}_${row.sys_id}`, payload, remote_update_set: set.sys_id, sys_id: sysId(), table, target_name: row.name, type, update_domain: 'global' }
        return `<sys_update_xml action="INSERT_OR_UPDATE">${fields(u)}</sys_update_xml>`
    })
    return `<?xml version="1.0" encoding="UTF-8"?><unload unload_date="${new Date().toISOString().replace('T', ' ').slice(0, 19)}">\n<sys_remote_update_set action="INSERT_OR_UPDATE">${fields({ ...set, state: 'loaded' })}</sys_remote_update_set>\n${updates.join('\n')}\n</unload>\n`
}

// Loads an exported update set the way the XML import does, as Table API inserts; answers the retrieved set's sys_id.
export async function loadUpdateSet(sn, xml) {
    let setId
    for (const [, table, body] of xml.matchAll(/<(sys_remote_update_set|sys_update_xml) action="[A-Z_]+">(.*?)<\/\1>/gs)) {
        const row = {}
        for (const f of body.matchAll(/<([a-z0-9_]+)(?:\s[^>]*)?>([^<]*)<\/\1>/g)) row[f[1]] = xmlUnesc(f[2])
        await sn.create(table, row)
        if (table === 'sys_remote_update_set') setId = row.sys_id
    }
    return setId
}

// Previews then commits a retrieved update set through the CI/CD API.
export async function commitUpdateSet(sn, id) {
    for (const step of ['preview', 'commit']) {
        const { result } = await sn.req('POST', `/api/sn_cicd/update_set/${step}/${id}`)
        const done = await waitProgress(sn, result.links.progress.id)
        if (String(done.status) !== '2') throw new Error(`The ${step} of update set ${id} ended ${done.status_label}: ${done.status_message}`)
    }
}

// The scoped apps the lane's user made in this attempt: full ones (sys_app), and the bare sys_scope rows some tools make, which sys_app extends.
export const ownApps = async (sn, c) => c.lane && c.since ? (await sn.query('sys_scope', `sys_created_by=${c.lane.user_name}^ORDERBYDESCsys_created_on`, { fields: 'sys_id,name,scope,version,sys_created_on', limit: 50 })).filter((a) => a.sys_created_on >= c.since) : []

// A flow's inputs, outputs and variables are dictionary entries the platform writes as the agent, under a table named for the
// flow or its published copy: var__m_sys_hub_flow_input_<sys_id>. They outlive a flow that is deleted.
const FLOW_FIELDS = /^var__m_sys_hub_flow_[a-z_]+_([0-9a-f]{32})$/

// The flows of this attempt with their published copies, by sys_id: those with its tag, those the lane's user made whatever
// they are called, and those it made and deleted, which only the entries above still name. An entry of a flow that stands and
// is not the attempt's, such as another attempt's or the platform's, is left out, whoever wrote it.
// shortcut: another attempt's flow that this agent gave an input, and that was gone by the time of grading, counts as its own.
export async function ownFlows(sn, c) {
    if (!c.lane || !c.since) return []
    const made = `sys_created_by=${c.lane.user_name}^sys_created_on>=${c.since}`
    const ids = async (table, q) => (await sn.query(table, q, { fields: 'sys_id' })).map((r) => r.sys_id)
    const flows = await ids('sys_hub_flow', `nameLIKE${c.tag}^NQ${made}`)
    const own = new Set([...flows, ...(flows.length ? await ids('sys_hub_flow_snapshot', `parent_flowIN${flows}`) : [])])
    const entries = await sn.query('sys_dictionary', `nameSTARTSWITHvar__m_sys_hub_flow_^${made}`, { fields: 'name' })
    const named = [...new Set(entries.map((r) => FLOW_FIELDS.exec(r.name)?.[1]))].filter((id) => id && !own.has(id))
    if (!named.length) return [...own]
    const copies = new Map((await sn.query('sys_hub_flow_snapshot', `sys_idIN${named}`, { fields: 'sys_id,parent_flow' })).map((r) => [r.sys_id, r.parent_flow]))
    const flowOf = (id) => copies.get(id) || id
    const standing = new Set(await ids('sys_hub_flow', `sys_idIN${[...new Set(named.map(flowOf))]}`))
    for (const id of named) if (!standing.has(flowOf(id))) own.add(id)
    return [...own]
}

// Removes every update set, retrieved or local, whose name starts with tag, and the customer updates in it.
export async function dropSets(sn, tag) {
    for (const [table, field] of [['sys_remote_update_set', 'remote_update_set'], ['sys_update_set', 'update_set']]) {
        for (const s of await sn.query(table, `nameSTARTSWITH${tag}`, { fields: 'sys_id' })) {
            await deleteWhere(sn, 'sys_update_xml', `${field}=${s.sys_id}`)
            await sn.del(table, s.sys_id)
        }
    }
}

// A scope name stops at 18 characters, so a company code over six characters trims the tag in it.
export function appScope(code, tag) {
    if (code.length > 8) throw new Error(`Company code ${code} leaves too little of the tag in an 18-character scope`)
    return `x_${code}_${tag}`.slice(0, 18)
}
