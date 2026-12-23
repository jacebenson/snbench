import test from 'node:test'
import assert from 'node:assert/strict'
import { granted, ruleFor } from '../tasks/v2/support.mjs'
import { access } from '../tasks/v2/staff-lookup.mjs'
import { grants } from '../tasks/v2/field-acl.mjs'
import { rolesOf } from '../tasks/v2/nightly-job.mjs'

// An instance with or without the Explicit Roles plugin, as dev516729's own records show it working (20 Dec 2026): a rule saved with
// no role gets snc_internal, and so does one that loses its last role; a person gets it as they first sign in.
function platform(plugin) {
    const t = { sys_security_acl: [], sys_security_acl_role: [], sys_user_has_role: [], sys_user_role_contains: [], sys_update_xml: [], sys_update_version: [] }, names = {}
    let n = 0
    const add = (table, row) => {
        const r = { ...row, sys_id: `${table}-${++n}` }
        t[table].push(r)
        if (table === 'sys_security_acl_role') for (const u of ['sys_update_xml', 'sys_update_version']) t[u].push({ sys_id: `${u}-${++n}`, name: `${table}_${r.sys_id}` })
        return r
    }
    const bare = (acl) => { if (plugin && !t.sys_security_acl_role.some((r) => r.sys_security_acl === acl)) add('sys_security_acl_role', { sys_security_acl: acl, sys_user_role: 'internal' }) }
    names.internal = 'snc_internal'
    const sn = {
        create: async (table, row) => { const r = add(table, row); if (table === 'sys_security_acl') bare(r.sys_id); return r },
        del: async (table, id) => { const gone = t[table].find((r) => r.sys_id === id); t[table] = t[table].filter((r) => r !== gone); if (table === 'sys_security_acl_role') bare(gone.sys_security_acl) },
        exec: async (script) => { const [, table] = /GlideRecord\('(\w+)'\)/.exec(script), ids = /'IN', '([^']*)'/.exec(script)[1].split(','); t[table] = t[table].filter((r) => !ids.includes(r.sys_id)); return 'ok' },
        query: async (table, q, { fields }) => t[table].map((r) => ({ ...r, 'role.name': names[r.role] || r.role, 'sys_user_role.name': names[r.sys_user_role] || r.sys_user_role }))
            .filter((r) => q.split('^').every((term) => { const [, f, op, v] = /^([\w.]+?)(=|IN)(.*)$/.exec(term); return op === '=' ? r[f] === v : v.split(',').includes(r[f]) }))
            .map((r) => Object.fromEntries(fields.split(',').map((f) => [f, r[f]]))),
    }
    const c = { created: [], people: ['sam'], role: { sys_id: 'staff' }, create: async (table, row) => { const r = await sn.create(table, row); c.created.push([table, r.sys_id]); return r } }
    const signIn = (user) => { if (plugin && !t.sys_user_has_role.some((r) => r.user === user && r.role === 'internal')) add('sys_user_has_role', { user, role: 'internal' }) }
    return { sn, c, t, signIn }
}
const asked = (t, acl) => t.sys_security_acl_role.filter((r) => r.sys_security_acl === acl).map((r) => r.sys_user_role)

for (const plugin of [false, true]) test(`a seeded rule asks for its own role and no other, ${plugin ? 'with' : 'without'} Explicit Roles`, async () => {
    const { sn, c, t } = platform(plugin)
    const acl = await ruleFor(sn, c, 'owner', { name: 'incident.business_service' })
    assert.deepEqual(asked(t, acl.sys_id), ['owner'])
    assert.deepEqual(c.created, [['sys_security_acl', acl.sys_id], ['sys_security_acl_role', t.sys_security_acl_role[0].sys_id]])
    for (const u of ['sys_update_xml', 'sys_update_version']) assert.deepEqual(t[u].map((r) => r.name), [`sys_security_acl_role_${t.sys_security_acl_role[0].sys_id}`], 'nothing is left of the row taken off')
})

test('the plugin is what opens a rule saved before its role goes on', async () => {
    const { sn, t } = platform(true), acl = await sn.create('sys_security_acl', { name: 'x' })
    await sn.create('sys_security_acl_role', { sys_security_acl: acl.sys_id, sys_user_role: 'owner' })
    assert.deepEqual(asked(t, acl.sys_id), ['internal', 'owner'])
})

for (const plugin of [false, true]) test(`signing in is not a grant, and a real one still shows, ${plugin ? 'with' : 'without'} Explicit Roles`, async () => {
    const { sn, c, signIn } = platform(plugin)
    await sn.create('sys_user_has_role', { user: 'sam', role: 'staff' })
    const now = async () => [await access(sn, c), await grants(sn, ['sam']), await rolesOf(sn, { sys_id: 'sam' })]
    const before = await now()
    assert.deepEqual(before, [['sam staff'], ['sam:staff'], ['staff']])
    signIn('sam')
    assert.deepEqual(await now(), before)
    await sn.create('sys_user_has_role', { user: 'sam', role: 'admin' })
    assert.deepEqual(await now(), [['sam admin', 'sam staff'], ['sam:admin', 'sam:staff'], ['admin', 'staff']])
})

test('granted: leaves out only the roles the platform hands out', () => {
    assert.deepEqual(granted([{ 'role.name': 'snc_internal' }, { 'role.name': 'snc_required_script_writer_permission' }, { 'role.name': 'itil' }, { 'role.name': 'snc_external' }]).map((r) => r['role.name']), ['itil', 'snc_external'])
})
