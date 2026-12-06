// Ephemeral per-worker admin users so --jobs N can run update-set and scoped-app
// tasks in parallel against a single ServiceNow instance without colliding on
// sys_user_preference (sys_update_set / apps.current_app).
import { randomBytes } from 'node:crypto'
import { client } from './sn.mjs'
import { deleteWhere } from './fixtures.mjs'

export async function createWorkerPool(adminSn, runId, count) {
    const adminRole = await adminSn.one('sys_user_role', 'name=admin', { fields: 'sys_id' })
    if (!adminRole) throw new Error('Could not find admin role on instance to provision parallel workers')
    const basicAuthRole = await adminSn.one('sys_user_role', 'name=snc_basic_auth_api_access', { fields: 'sys_id' })

    const slug = String(runId).replace(/[^a-z0-9]/gi, '').slice(-8)
    const workers = []

    try {
        for (let i = 1; i <= count; i++) {
            const user_name = `snb_${slug}_w${i}`
            const password = `Q7!mZ9#${randomBytes(6).toString('hex')}Kx`
            const created = await adminSn.req(
                'POST',
                '/api/now/table/sys_user?sysparm_input_display_value=true',
                {
                    user_name,
                    first_name: 'snbench',
                    last_name: `worker ${i}`,
                    user_password: password,
                    active: 'true',
                    password_needs_reset: 'false',
                },
            )
            const user = created.result
            await adminSn.exec(`var gr = new GlideRecord('sys_user'); if (gr.get('${user.sys_id}')) { gr.user_password.setDisplayValue('${password}'); gr.setValue('password_needs_reset', false); gr.update(); }`)
            await adminSn.create('sys_user_has_role', { user: user.sys_id, role: adminRole.sys_id })
            if (basicAuthRole) await adminSn.create('sys_user_has_role', { user: user.sys_id, role: basicAuthRole.sys_id })
            const auth = 'Basic ' + Buffer.from(`${user_name}:${password}`).toString('base64')
            const workerSn = client(adminSn.instance, auth)
            workers.push({
                index: i,
                sys_id: user.sys_id,
                user_name,
                password,
                sn: workerSn,
            })
            if (i === 1) await workerSn.one('sys_user', `user_name=${user_name}`, { fields: 'sys_id' })
        }
    } catch (e) {
        await destroyWorkers(adminSn, workers)
        throw e
    }

    return {
        workers,
        async cleanup() {
            await destroyWorkers(adminSn, workers)
        },
    }
}

async function destroyWorkers(adminSn, workers) {
    for (const w of workers) {
        await deleteWhere(adminSn, 'sys_user_has_role', `user=${w.sys_id}^inherited=false`).catch(() => {})
        await deleteWhere(adminSn, 'sys_user_preference', `user=${w.sys_id}`).catch(() => {})
        await adminSn.del('sys_user', w.sys_id).catch(() => {})
    }
}
