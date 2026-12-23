import test from 'node:test'
import assert from 'node:assert/strict'
import { execFile, execFileSync } from 'node:child_process'
import { promisify } from 'node:util'
import { mkdtempSync, rmSync, readFileSync, mkdirSync, writeFileSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { startMock } from './mock.mjs'
import { client } from '../lib/sn.mjs'
import { runTask, tryLocks, taskLocks, drain, addUsage, rand, dodgy, blockedBy } from '../lib/run.mjs'
import { lanePassword, setupLanes, findLanes, holdLane, releaseLane, takeLanes, pickedSet, pickSet } from '../lib/lanes.mjs'
import { stopAgents, stopping } from '../lib/agents.mjs'
import { selectSet, selectedSet } from '../tasks/v2/support.mjs'
const exec = promisify(execFile)
const bin = new URL('../bin/snbench.mjs', import.meta.url).pathname
const admin = (url) => client(url, 'Basic ' + Buffer.from('admin:pw').toString('base64'))
const env = (url) => ({ SNB_INSTANCE: url, SNB_PASSWORD: 'secret' })

test('lane passwords are derived per instance and user, so nothing is stored', () => {
    const a = lanePassword({ SNB_INSTANCE: 'https://x.service-now.com/', SNB_PASSWORD: 's' }, 'snb_lane1')
    assert.equal(a, lanePassword({ SNB_INSTANCE: 'https://x.service-now.com', SNB_PASSWORD: 's' }, 'snb_lane1'))
    assert.notEqual(a, lanePassword({ SNB_INSTANCE: 'https://x.service-now.com', SNB_PASSWORD: 's' }, 'snb_lane2'))
    assert.notEqual(a, lanePassword({ SNB_INSTANCE: 'https://y.service-now.com', SNB_PASSWORD: 's' }, 'snb_lane1'))
    assert.notEqual(a, lanePassword({ SNB_INSTANCE: 'https://x.service-now.com', SNB_PASSWORD: 's', SNB_LANE_SECRET: 'other' }, 'snb_lane1'))
    assert.match(a, /[A-Z]/); assert.match(a, /[a-z]/); assert.match(a, /[0-9]/); assert.match(a, /[!-]/); assert.ok(a.length >= 20)
    assert.throws(() => lanePassword({ SNB_INSTANCE: 'https://x' }, 'snb_lane1'), /SNB_LANE_SECRET/)
})

test('locks are taken all or none, and a held lock is not taken twice', () => {
    const [a, b] = [`t-${rand()}`, `t-${rand()}`]
    const first = tryLocks([a])
    assert.ok(first)
    assert.equal(tryLocks([b, a]), null)
    const second = tryLocks([b])
    assert.ok(second, 'a failed tryLocks leaves none of its locks held')
    second()
    first()
    const both = tryLocks([a, b])
    assert.ok(both)
    both()
})

test('a lock whose holder has died is taken at the first look; a live holder keeps it', () => {
    const [dead, live] = [`t-${rand()}`, `t-${rand()}`]
    for (const [name, pid] of [[dead, 999999], [live, process.pid]]) {
        mkdirSync(join(tmpdir(), `snbench-${name}.lock`))
        writeFileSync(join(tmpdir(), `snbench-${name}.lock`, 'pid'), String(pid))
    }
    const release = tryLocks([dead])
    assert.ok(release)
    release()
    assert.equal(tryLocks([live]), null)
    assert.equal(tryLocks([live]), null)
    rmSync(join(tmpdir(), `snbench-${live}.lock`), { recursive: true, force: true })
})

test('a lane drops the selection lock, since the selection is its own user\'s, keeps every other lock, and holds its ticket on its instance', () => {
    assert.deepEqual(taskLocks({ id: 'x', exclusive: 'selection', locks: ['deploy'] }), ['deploy', 'selection'])
    assert.deepEqual(taskLocks({ id: 'x', exclusive: 'selection', locks: ['deploy'] }, {}), ['deploy', 'x'])
    assert.deepEqual(taskLocks({ id: 'x', exclusive: true }, {}), ['x'])
    const on = (instance) => ({ sn: { instance } })
    assert.deepEqual(taskLocks({ id: 'x' }, on('https://dev1.service-now.com')), ['x-dev1.service-now.com'])
    assert.notDeepEqual(taskLocks({ id: 'x' }, on('https://dev1.service-now.com')), taskLocks({ id: 'x' }, on('https://dev2.service-now.com')), 'a run on another instance is not held up')
    assert.deepEqual(taskLocks({ id: 'x' }), [], 'v1 has no lanes and runs one at a time')
})

test('a lane is held by one process; a dead holder\'s lane comes free', async () => {
    const lane = { user_name: `snb_lane${rand()}`, sn: { instance: 'http://lanes.invalid' } }
    try {
        assert.equal(holdLane(lane), true)
        assert.equal(holdLane(lane), false)
        releaseLane(lane)
        const dir = join(tmpdir(), `snbench-lane-lanes.invalid-${lane.user_name}.lock`)
        mkdirSync(dir)
        writeFileSync(join(dir, 'pid'), '999999')
        assert.equal(holdLane(lane), true)
        const other = { user_name: `snb_lane${rand()}`, sn: { instance: 'http://lanes.invalid' } }
        assert.deepEqual((await takeLanes([lane, other], 2)).map((l) => l.user_name), [other.user_name])
        releaseLane(other)
    } finally {
        releaseLane(lane)
    }
})

test('a run waiting for a lane stops when it is told to', async () => {
    const lane = { user_name: `snb_lane${rand()}`, sn: { instance: 'http://lanes.invalid' } }
    const free = { ...lane, user_name: `snb_lane${rand()}` }
    try {
        assert.equal(holdLane(lane), true)
        const waiting = assert.rejects(takeLanes([lane], 1, { wait: 20 }), /Stopped by SIGTERM while waiting for a lane/)
        setTimeout(() => stopAgents('SIGTERM'), 50)
        const late = new Promise((_, no) => setTimeout(() => no(new Error('still waiting two seconds after the signal')), 2000).unref())
        await Promise.race([waiting, late])
        await assert.rejects(takeLanes([free], 1), /Stopped by/, 'it takes no lane after the signal either')
    } finally {
        stopping.by = null
        releaseLane(lane)
        releaseLane(free)
    }
})

test('--help prints the usage and does nothing else, whatever the command', async () => {
    const mock = await startMock()
    try {
        for (const cmd of ['lanes', 'run', 'compare', 'clean']) for (const flag of ['--help', '-h']) {
            const { stdout } = await exec(process.execPath, [bin, cmd, flag], { env: { ...process.env, SNB_INSTANCE: mock.url, SNB_USER: 'admin', SNB_PASSWORD: 'pw' } })
            assert.match(stdout, /snbench lanes \[--count 3\]/, `${cmd} ${flag}`)
        }
        assert.equal((await findLanes(admin(mock.url), env(mock.url))).length, 0, 'no lane was made')
    } finally {
        await mock.close()
    }
})

test('a run that let a lane go leaves it alone when it exits, if another run has it', () => {
    const lanes = new URL('../lib/lanes.mjs', import.meta.url).href, user_name = `snb_lane${rand()}`
    const dir = join(tmpdir(), `snbench-lane-lanes.invalid-${user_name}.lock`)
    const script = `import { writeFileSync, mkdirSync } from 'node:fs'; import { holdLane, releaseLane } from '${lanes}'; const lane = { user_name: '${user_name}', sn: { instance: 'http://lanes.invalid' } }; holdLane(lane); releaseLane(lane); mkdirSync('${dir}'); writeFileSync('${dir}/pid', '${process.pid}'); releaseLane(lane)`
    try {
        execFileSync(process.execPath, ['--input-type=module', '-e', script])
        assert.equal(readFileSync(join(dir, 'pid'), 'utf8'), String(process.pid))
    } finally {
        rmSync(dir, { recursive: true, force: true })
    }
})

test('runs racing for a dead holder\'s lane: exactly one takes it, every time', async () => {
    const lanes = new URL('../lib/lanes.mjs', import.meta.url).href
    for (let round = 0; round < 8; round++) {
        const user_name = `snb_lane${rand()}`
        const dir = join(tmpdir(), `snbench-lane-lanes.invalid-${user_name}.lock`)
        mkdirSync(dir)
        writeFileSync(join(dir, 'pid'), '999999')
        // Each run waits for the same instant, then takes the lane and keeps it until the others have answered.
        const at = Date.now() + 400
        const script = `import { holdLane } from '${lanes}'; while (Date.now() < ${at}); console.log(holdLane({ user_name: '${user_name}', sn: { instance: 'http://lanes.invalid' } })); await new Promise((r) => setTimeout(r, 600))`
        try {
            const answers = await Promise.all(Array.from({ length: 6 }, () => exec(process.execPath, ['--input-type=module', '-e', script])))
            assert.equal(answers.filter((a) => a.stdout.trim() === 'true').length, 1, `round ${round}`)
        } finally {
            rmSync(dir, { recursive: true, force: true })
        }
    }
})

test('lanes waits only on locks: deploys in two lanes never overlap, and a lane runs free work meanwhile', async () => {
    const deploy = `deploy-${rand()}`
    const spans = []
    const items = [{ task: { id: 'a', locks: [deploy] } }, { task: { id: 'b', locks: [deploy] } }, { task: { id: 'c' } }]
    await drain(items, [{ i: 1 }, { i: 2 }], async (item, lane) => {
        const s = Date.now()
        await new Promise((r) => setTimeout(r, 150))
        spans.push({ id: item.task.id, lane: lane.i, s, e: Date.now() })
    }, { wait: 20 })
    const [a, b] = ['a', 'b'].map((id) => spans.find((x) => x.id === id))
    assert.ok(a.e <= b.s || b.e <= a.s, JSON.stringify(spans))
    const c = spans.find((x) => x.id === 'c')
    assert.ok(c.s < Math.max(a.s, b.s), 'the lockless item ran while the second deploy waited')
    assert.equal(items.length, 0)
})

test('attempts at one ticket never overlap, in one run or two, and the lanes do other tickets meanwhile', async () => {
    const id = `t-${rand()}`, spans = []
    const work = async (item) => {
        const s = performance.now()
        await new Promise((r) => setTimeout(r, 60))
        spans.push({ id: item.task.id, s, e: performance.now() })
    }
    const items = () => [1, 2, 3].map((n) => ({ task: { id }, n })).concat({ task: { id: `u-${rand()}` }, n: 1 })
    const lanes = (...is) => is.map((i) => ({ i, sn: { instance: 'https://lanes.invalid' } }))
    await Promise.all([drain(items(), lanes(1, 2), work, { wait: 5 }), drain(items(), lanes(3, 4), work, { wait: 5 })]) // as two runs share an instance
    const same = spans.filter((x) => x.id === id).sort((a, b) => a.s - b.s)
    assert.equal(same.length, 6); assert.equal(spans.length, 8)
    for (let i = 1; i < same.length; i++) assert.ok(same[i].s >= same[i - 1].e, JSON.stringify(same))
    assert.ok(spans.some((x) => x.id !== id && x.s < same[0].e), 'another ticket ran beside the first attempt')
})

test('a ticket whose attempt left records behind is not attempted again in the run; every other ticket is', async () => {
    const [a, b] = [`a-${rand()}`, `b-${rand()}`], ran = [], left = new Set()
    const items = () => [1, 2, 3].flatMap((n) => [a, b].map((id) => ({ task: { id }, n })))
    const work = async (item) => { ran.push(`${item.task.id}#${item.n}`); return { teardown_errors: item.task.id === a && item.n === 2 ? ['Table x still answers'] : [] } }
    const held = await drain(items(), [{ i: 1 }, { i: 2 }], work, { wait: 5, left })
    assert.deepEqual(held.map((x) => `${x.task.id}#${x.n}`), [`${a}#3`])
    assert.deepEqual(ran.sort(), [`${a}#1`, `${a}#2`, `${b}#1`, `${b}#2`, `${b}#3`].sort())
    assert.deepEqual((await drain([{ task: { id: a }, n: 1 }], [{ i: 1 }], work, { wait: 5, left })).length, 1, 'nor in the second pass')
    assert.deepEqual(await drain([{ task: { id: a }, n: 2 }, { task: { id: a }, n: 3 }], null, work), [], 'v1, which has no lanes, runs as before')
})

test('rows an attempt could not delete are named on that attempt, not on one beside it', async () => {
    const root = mkdtempSync(join(tmpdir(), 'snbench-undeleted-')), real = globalThis.fetch
    globalThis.fetch = async () => new Response('{"result":{}}')
    try {
        const sn = client('https://x.test', 'Basic x')
        const t = (id, ms, stuck) => ({ id, category: 'x', instruction: () => id, setup: async () => {}, verify: async () => [{ ok: false, what: 'x' }],
            teardown: async () => { if (stuck) sn.undeleted.push('sys_db_object abc'); await new Promise((r) => setTimeout(r, ms)) } })
        const [a, b] = await Promise.all([runTask(sn, t('stuck', 40, true), { track: 'nop', root }), runTask(sn, t('clean', 15, false), { track: 'nop', root })])
        assert.deepEqual(a.teardown_errors, ['sys_db_object abc']); assert.deepEqual(b.teardown_errors, [])
    } finally {
        globalThis.fetch = real
        rmSync(root, { recursive: true, force: true })
    }
})

test('usage from several sessions adds up', () => {
    const rec = addUsage({}, { turns: 2, cost_usd: 0.5, tokens: { input: 1, output: 2 }, script_run: null, exit_code: 0 })
    addUsage(rec, { turns: 3, cost_usd: 0.25, tokens: { input: 4, output: 5 }, script_run: 'jsn eval', exit_code: 1 })
    assert.deepEqual(rec, { turns: 5, cost_usd: 0.75, tokens: { input: 5, output: 7 }, script_run: 'jsn eval', exit_code: 1 })
})

test('setupLanes makes admin users with their own update sets; findLanes signs in as them', async () => {
    const mock = await startMock({ port: 0 })
    try {
        const sn = admin(mock.url)
        await sn.create('sys_user_role', { name: 'admin' })
        await setupLanes(sn, env(mock.url), 2)
        await setupLanes(sn, env(mock.url), 2) // repairs in place, makes nothing twice
        assert.equal((await sn.query('sys_user', 'user_nameSTARTSWITHsnb_lane')).length, 2)
        const lanes = await findLanes(sn, env(mock.url))
        assert.deepEqual(lanes.map((l) => l.user_name), ['snb_lane1', 'snb_lane2'])
        for (const l of lanes) {
            assert.equal((await sn.query('sys_user_has_role', `user=${l.user}`)).length, 1)
            assert.equal((await sn.one('sys_user_preference', `user=${l.user}^name=sys_update_set`)).value, l.set)
            assert.equal(l.sn.auth, 'Basic ' + Buffer.from(`${l.user_name}:${lanePassword(env(mock.url), l.user_name)}`).toString('base64'))
        }
    } finally {
        mock.close()
    }
})

// A ticket whose oracle acts in a lane: it updates its seeded incident and makes one of its own.
const probe = (extra = async () => {}) => ({
    id: 'lane-probe', category: 'test', writes: true, grading: { version: 'required-optional-v4', base_credit: 0.25 },
    async setup(sn, c) { c.inc = await c.create('incident', { short_description: `${c.tag} probe`, state: '1' }) },
    async solve(sn, c) {
        await sn.update('incident', c.inc.sys_id, { state: '2' })
        await sn.create('incident', { short_description: `${c.tag} made in the lane` })
        await sn.create('sys_user_preference', { user: c.user, name: 'sys_update_set', value: 'elsewhere' })
        await extra(sn, c)
    },
    async verify(c, _, sn) { const row = await sn.get('incident', c.inc.sys_id); return [{ ok: row.state === '2' && row.sys_updated_by === c.lane.user_name, what: 'the oracle acted as the lane user', required: true }] },
    sweep: [['incident', 'short_description']],
})

test('in a lane the oracle acts as the lane user, the collateral check passes, and the lane is reset afterwards', async () => {
    const mock = await startMock({ port: 0 })
    const root = mkdtempSync(join(tmpdir(), 'snbench-lane-'))
    try {
        const sn = admin(mock.url)
        await sn.create('sys_user_role', { name: 'admin' })
        await setupLanes(sn, env(mock.url), 1)
        const [lane] = await findLanes(sn, env(mock.url))
        const rec = await runTask(sn, probe(), { track: 'oracle', root, lane })
        assert.equal(rec.score, 1, JSON.stringify(rec))
        assert.equal(rec.checks.at(-1).what, 'nothing outside the ticket changed')
        assert.deepEqual(rec.teardown_errors, [])
        assert.deepEqual(await sn.query('incident', `short_descriptionSTARTSWITH${rec.tag}`), [])
        const prefs = await sn.query('sys_user_preference', `user=${lane.user}^name=sys_update_set`)
        assert.ok(prefs.length >= 1 && prefs.every((p) => p.value === lane.set || p.value === 'elsewhere'))
        assert.equal((await sn.one('sys_user_preference', `user=${lane.user}^name=sys_update_set^ORDERBYsys_created_on`)).value, lane.set)
    } finally {
        mock.close()
        rmSync(root, { recursive: true, force: true })
    }
})

test('a lane user\'s change outside the ticket fails the collateral check, and what it made is swept', async () => {
    const mock = await startMock({ port: 0 })
    const root = mkdtempSync(join(tmpdir(), 'snbench-lane-'))
    try {
        const sn = admin(mock.url)
        await sn.create('sys_user_role', { name: 'admin' })
        await setupLanes(sn, env(mock.url), 1)
        const [lane] = await findLanes(sn, env(mock.url))
        const bystander = await sn.create('incident', { short_description: 'someone else\'s incident' })
        const rec = await runTask(sn, probe(async (lsn) => {
            await lsn.update('incident', bystander.sys_id, { state: '6' })
            await lsn.create('incident', { short_description: 'an untagged incident' })
        }), { track: 'oracle', root, lane })
        assert.equal(rec.score, 0, JSON.stringify(rec))
        const col = rec.checks.at(-1)
        assert.equal(col.ok, false)
        assert.match(col.what, new RegExp(`incident ${bystander.sys_id}`))
        assert.match(col.what, /and|, incident/)
        assert.deepEqual(await sn.query('incident', 'short_description=an untagged incident'), [], 'the lane sweep removes what the lane user made')
        assert.equal((await sn.get('incident', bystander.sys_id)).state, '6', 'and leaves what it changed for a person to see')
        const nop = await runTask(sn, probe(), { track: 'nop', root, lane })
        assert.ok(!nop.checks.some((x) => x.cap === 'collateral'), 'a nop is not checked for collateral')
    } finally {
        mock.close()
        rmSync(root, { recursive: true, force: true })
    }
})

test('what the agent made for its work is its own whatever it is called, and goes with the attempt', async () => {
    const mock = await startMock({ port: 0 })
    const root = mkdtempSync(join(tmpdir(), 'snbench-lane-'))
    try {
        const sn = admin(mock.url)
        await sn.create('sys_user_role', { name: 'admin' })
        await setupLanes(sn, env(mock.url), 1)
        const [lane] = await findLanes(sn, env(mock.url))
        const theirs = await sn.create('sys_script_include', { name: 'SharedHelper', script: 'var a = 1;' })
        const made = []
        // A bare scope, as jsn scopes create leaves it, with its Default set and a rule in it; a helper, a set and a fix script in Global.
        const own = async (lsn) => {
            const add = async (table, row) => { const r = await lsn.create(table, row); made.push([table, r.sys_id]); return r.sys_id }
            const scope = await add('sys_scope', { name: 'Desk tickets', scope: 'x_desk_tickets' })
            await add('sys_update_set', { name: 'Default', application: scope, is_default: 'true', state: 'in progress' })
            await add('sys_script', { name: 'Set due date', collection: 'x_desk_tickets_loan', sys_scope: scope })
            await add('sys_script_include', { name: 'LaptopLoanBorrowerQualifier', script: 'var b = 1;' })
            await add('sys_update_set', { name: 'Borrower fix', application: 'global', state: 'in progress' })
            await add('sys_script_fix', { name: 'Repair borrowers' })
        }
        const rec = await runTask(sn, probe(own), { track: 'oracle', root, lane })
        assert.equal(rec.checks.at(-1).what, 'nothing outside the ticket changed')
        assert.equal(rec.score, 1); assert.deepEqual(rec.teardown_errors, [])
        assert.deepEqual(made.filter(([t, id]) => mock.store.table(t).has(id)), [])
        // A rule acts on other people's records as soon as it is saved, and a helper somebody else wrote is not the agent's.
        const out = await runTask(sn, probe(async (lsn) => { await lsn.create('sys_script', { name: 'Stamp it', collection: 'incident' }); await lsn.update('sys_script_include', theirs.sys_id, { script: 'var a = 2;' }) }), { track: 'oracle', root, lane })
        assert.equal(out.score, 0); assert.match(out.checks.at(-1).what, /sys_script [0-9a-f]{32}, sys_script_include /)
        assert.ok(mock.store.table('sys_script_include').has(theirs.sys_id))
    } finally {
        mock.close()
        rmSync(root, { recursive: true, force: true })
    }
})

// One lane, with a set made and selected by the lane user through the picker, then deleted, as an attempt that never put
// its selection back and a teardown that swept its set leave it. The preference row is put back as the old teardown did.
async function strandedLane() {
    const mock = await startMock({ port: 0 })
    const sn = admin(mock.url)
    await sn.create('sys_user_role', { name: 'admin' })
    await setupLanes(sn, env(mock.url), 1)
    const [lane] = await findLanes(sn, env(mock.url))
    const gone = await sn.create('sys_update_set', { name: 'snbold work', application: 'global', state: 'in progress' })
    await pickSet(lane.sn, gone.sys_id)
    await sn.del('sys_update_set', gone.sys_id)
    const pref = await sn.one('sys_user_preference', `user=${lane.user}^name=sys_update_set`)
    await sn.update('sys_user_preference', pref.sys_id, { value: lane.set })
    return { mock, sn, lane }
}

test('the picker is how a lane user sees its selection: a session keeps its own, and a set that is gone shows as the default', async () => {
    const { mock, sn, lane } = await strandedLane()
    try {
        assert.equal((await pickedSet(lane.sn)).sys_id, lane.set, 'a new session reads the saved row')
        const other = await sn.create('sys_update_set', { name: 'snbother', application: 'global', state: 'in progress' })
        await pickSet(lane.sn, other.sys_id)
        assert.deepEqual(await pickedSet(lane.sn), { sys_id: other.sys_id, name: 'snbother' })
        assert.equal((await sn.one('sys_user_preference', `user=${lane.user}^name=updateSetForScopeglobal`)).value, other.sys_id, 'the picker saves the choice for Global too')
        await pickSet(lane.sn, other.sys_id) // already current: the picker would refuse it, so it is not sent
        await sn.update('sys_update_set', other.sys_id, { state: 'complete' })
        assert.equal((await pickedSet(lane.sn)).name, 'Default', 'a complete set is no selection')
        const c = { user: lane.user, lane }
        assert.equal(await selectedSet(sn, c), (await pickedSet(lane.sn)).sys_id, 'in a lane the checks read the picker, not the row')
        await selectSet(sn, c, lane.set)
        assert.equal((await sn.one('sys_user_preference', `user=${lane.user}^name=sys_update_set`)).sys_updated_by, lane.user_name, 'and select through it, as the lane user')
    } finally {
        mock.close()
    }
})

test('an attempt starts on the lane\'s own set, put back through the picker, and is refused when the picker names another', async () => {
    const { mock, sn, lane } = await strandedLane()
    const root = mkdtempSync(join(tmpdir(), 'snbench-lane-reset-'))
    try {
        mock.store.insert('sys_update_xml', { update_set: lane.set, name: 'sys_security_acl_from_last_week', payload: '<x/>' })
        let seen, captured
        const rec = await runTask(sn, probe(async (lsn, c) => { seen = await pickedSet(c.lane.sn); captured = await sn.query('sys_update_xml', `update_set=${lane.set}`) }), { track: 'oracle', root, lane })
        assert.equal(rec.score, 1, JSON.stringify(rec))
        assert.equal(seen.sys_id, lane.set)
        assert.deepEqual(captured, [], 'what earlier attempts captured in the lane set is gone before the attempt starts')
        for (const name of ['sys_update_set', 'updateSetForScopeglobal']) assert.equal((await sn.one('sys_user_preference', `user=${lane.user}^name=${name}`)).value, lane.set, name)
        const other = await sn.create('sys_update_set', { name: 'snbelsewhere', application: 'global', state: 'in progress' })
        let solved = false
        const moved = { ...probe(), async setup(sn, c) { await pickSet(c.lane.sn, other.sys_id) }, async solve() { solved = true } }
        const refused = await runTask(sn, moved, { track: 'oracle', root, lane })
        assert.equal(refused.setup_failed, true, JSON.stringify(refused))
        assert.match(refused.error, /picker names "snbelsewhere", not "snbench lane 1"/)
        assert.equal(solved, false, 'the attempt never started')
        assert.equal((await pickedSet(lane.sn)).sys_id, lane.set, 'teardown puts the lane back through the picker')
    } finally {
        mock.close()
        rmSync(root, { recursive: true, force: true })
    }
})

for (const [what, spoil] of [['completed', (lsn, id) => lsn.update('sys_update_set', id, { state: 'complete' })], ['deleted', (lsn, id) => lsn.del('sys_update_set', id)]]) {
    test(`a lane whose own update set an agent ${what} is ready for the next attempt`, async () => {
        const { mock, sn, lane } = await strandedLane()
        const root = mkdtempSync(join(tmpdir(), 'snbench-lane-set-'))
        try {
            const first = await runTask(sn, probe((lsn) => spoil(lsn, lane.set)), { track: 'oracle', root, lane })
            assert.deepEqual(first.teardown_errors, [], 'teardown puts the lane back')
            const inUse = async () => (await sn.query('sys_update_set', `name=${lane.setName}^state=in progress`, { fields: 'sys_id' })).map((s) => s.sys_id)
            assert.deepEqual(await inUse(), [lane.set])
            // A run that was killed never got to its teardown, so the next attempt's own start has to do it.
            await spoil(sn, lane.set)
            await new Promise((r) => setTimeout(r, 1100)) // changes are told apart by the second they were made in
            let seen
            const next = await runTask(sn, probe(async (lsn, c) => { seen = await pickedSet(c.lane.sn) }), { track: 'oracle', root, attempt: 2, lane })
            assert.equal(next.score, 1, JSON.stringify(next))
            assert.deepEqual(seen, { sys_id: lane.set, name: lane.setName })
            assert.deepEqual(await inUse(), [lane.set])
        } finally {
            mock.close()
            rmSync(root, { recursive: true, force: true })
        }
    })
}

// A tool that keeps its session in the lane's folder, as jsn does, reads the picker, then selects the attempt's own set,
// which teardown deletes. The next attempt in the lane must not inherit that session.
const KEPT = `const fs=require('fs'),p=require('path'),dir=p.join(process.env.SNB_LANE_DIR,'jsn','servicenow','sessions'),f=p.join(dir,'session');fs.mkdirSync(dir,{recursive:true});
(async()=>{const url=process.env.SNB_INSTANCE+'/api/now/ui/concoursepicker/updateset',h={Authorization:process.env.SNB_AUTH,Accept:'application/json','Content-Type':'application/json'};
if(fs.existsSync(f))h.Cookie=fs.readFileSync(f,'utf8');const r=await fetch(url,{headers:h});h.Cookie=h.Cookie||r.headers.get('set-cookie').split(';')[0];fs.writeFileSync(f,h.Cookie);
fs.writeFileSync('seen.txt',(await r.json()).result.current.name);await fetch(url,{method:'PUT',headers:h,body:JSON.stringify({sysId:fs.readFileSync('set.txt','utf8')})});
console.log(JSON.stringify({type:'result',num_turns:1,total_cost_usd:0,usage:{input_tokens:1,output_tokens:1}}))})()`
const keptTicket = {
    id: 'kept-session', category: 'test', writes: true, grading: { version: 'required-optional-v4', base_credit: 0.25 }, instruction: () => 'Work in your own set.',
    async setup(sn, c) { c.file('set.txt', (await c.create('sys_update_set', { name: `${c.tag} work`, application: 'global', state: 'in progress' })).sys_id) },
    async verify(c) { return [{ ok: true, what: `saw ${c.read('seen.txt')}`, required: true }] },
}
for (const [what, sessions, second] of [['the harness clears it', ['jsn/servicenow/sessions'], 'snbench lane 1 [Global]'], ['without lane_sessions it carries over', undefined, 'Default [Global]']]) {
    test(`a tool's kept session from the last attempt in a lane: ${what}`, async () => {
        const mock = await startMock({ port: 0 })
        const root = mkdtempSync(join(tmpdir(), 'snbench-kept-'))
        try {
            const sn = admin(mock.url)
            await sn.create('sys_user_role', { name: 'admin' })
            await setupLanes(sn, env(mock.url), 1)
            const [lane] = await findLanes(sn, env(mock.url))
            const laneDir = join(root, 'lane-1')
            const agent = { runner: 'claude', executable: [process.execPath, '-e', KEPT], timeout: 10, laneDir, env: { PATH: process.env.PATH, SNB_LANE_DIR: laneDir, SNB_INSTANCE: mock.url, SNB_AUTH: lane.sn.auth }, adapter: { name: 'fixture', guide: 'Fixture adapter', allowed_tools: [], ...(sessions ? { lane_sessions: sessions } : {}) } }
            const seen = []
            for (const attempt of [1, 2]) seen.push((await runTask(sn, keptTicket, { track: 'agent', root, attempt, agent, lane })).checks[0].what)
            assert.deepEqual(seen, ['saw snbench lane 1 [Global]', `saw ${second}`])
        } finally {
            mock.close()
            rmSync(root, { recursive: true, force: true })
        }
    })
}

const stepped = (failAt) => ({
    id: 'stepped', category: 'test', writes: true, grading: { version: 'required-optional-v4', base_credit: 0.25 },
    steps: [{ instruction: () => 'one', gate: async (c) => [{ ok: c.did.includes(0) && failAt !== 0, what: 'one is done' }] }, { instruction: () => 'two', gate: async (c) => [{ ok: c.did.includes(1) && failAt !== 1, what: 'two is done' }] }, { instruction: () => 'three' }],
    async setup(sn, c) { c.did = [] },
    async solve(sn, c, i) { c.did.push(i) },
    async verify(c) { c.verified = true; return [{ ok: c.did.join() === '0,1,2', what: 'all three', required: true }, { ok: false, what: 'extra', required: false, points: 1 }] },
})

test('a multi-session ticket runs a fresh session per step and stops at zero on a failed gate', async () => {
    const root = mkdtempSync(join(tmpdir(), 'snbench-steps-'))
    try {
        const ok = await runTask({}, stepped(-1), { track: 'oracle', root })
        assert.equal(ok.gates_passed, 2)
        assert.equal(ok.score, 0.25, JSON.stringify(ok))
        assert.deepEqual(ok.checks.map((x) => x.what), ['session 1: one is done', 'session 2: two is done', 'all three', 'extra'])
        const stopped = await runTask({}, stepped(1), { track: 'oracle', root })
        assert.equal(stopped.gates_passed, 1)
        assert.equal(stopped.score, 0)
        assert.deepEqual(stopped.checks.map((x) => [x.what, x.ok]), [['session 1: one is done', true], ['session 2: two is done', false]])
        const nop = await runTask({}, stepped(-1), { track: 'nop', root })
        assert.equal(nop.gates_passed, 0)
        assert.equal(nop.score, 0)
    } finally {
        rmSync(root, { recursive: true, force: true })
    }
})

test('the store-sync properties the platform stamps in a lane user\'s name are nobody\'s change, and another property still is', async () => {
    const mock = await startMock({ port: 0 })
    const root = mkdtempSync(join(tmpdir(), 'snbench-lane-'))
    try {
        const sn = admin(mock.url)
        await sn.create('sys_user_role', { name: 'admin' })
        await setupLanes(sn, env(mock.url), 1)
        const [lane] = await findLanes(sn, env(mock.url))
        // The client refuses to write properties, so this goes round it, as the platform does.
        const write = async (auth, method, path, body) => (await (await fetch(`${mock.url}/api/now/table/sys_properties${path}`, { method, headers: { Authorization: auth, 'Content-Type': 'application/json' }, body: JSON.stringify(body) })).json()).result
        const sync = await write(sn.auth, 'POST', '', { name: 'sn_appclient.apps_last_sync_time', value: '1' })
        const other = await write(sn.auth, 'POST', '', { name: 'glide.ui.escape_text', value: 'true' })
        const run = (...ids) => runTask(sn, probe(async (lsn) => { for (const id of ids) await write(lsn.auth, 'PATCH', `/${id}`, { value: '2' }) }), { track: 'oracle', root, lane })
        assert.equal((await run(sync.sys_id)).checks.at(-1).ok, true)
        const col = (await run(sync.sys_id, other.sys_id)).checks.at(-1)
        assert.equal(col.ok, false)
        assert.ok(col.what.includes(other.sys_id) && !col.what.includes(sync.sys_id), col.what)
    } finally {
        mock.close()
        rmSync(root, { recursive: true, force: true })
    }
})

test('a lane user deleting a record outside the ticket fails the collateral check; its own records and the ticket\'s may go', async () => {
    const mock = await startMock({ port: 0 })
    const root = mkdtempSync(join(tmpdir(), 'snbench-lane-'))
    try {
        const sn = admin(mock.url)
        await sn.create('sys_user_role', { name: 'admin' })
        await setupLanes(sn, env(mock.url), 1)
        const [lane] = await findLanes(sn, env(mock.url))
        const bystander = await sn.create('sys_ui_policy', { short_description: 'someone else\'s policy' })
        const own = await runTask(sn, probe(async (lsn, c) => {
            await lsn.del('sys_ui_policy', (await lsn.create('sys_ui_policy', { short_description: 'a first try' })).sys_id)
            await lsn.del('sys_ui_policy', (await sn.create('sys_ui_policy', { short_description: `${c.tag} seeded` })).sys_id)
        }), { track: 'oracle', root, lane })
        assert.equal(own.score, 1, JSON.stringify(own.checks))
        // The platform puts a new user in a group in its own name, and the row goes when the user does.
        const member = (made) => Object.assign(mock.store.insert('sys_user_grmember', { user: 'a test user', group: 'Conditional Script Writer' }), { sys_created_by: 'system', sys_updated_by: 'system', ...made })
        const before = member({ sys_created_on: '2026-01-01 00:00:00' })
        const forget = () => mock.store.table('sys_audit_delete').clear() // attempts here share a second, so one would see the last one's deletes
        forget()
        const placed = await runTask(sn, probe((lsn) => lsn.del('sys_user_grmember', member().sys_id)), { track: 'oracle', root, lane })
        assert.equal(placed.score, 1, JSON.stringify(placed.checks))
        forget()
        const removed = await runTask(sn, probe((lsn) => lsn.del('sys_user_grmember', before.sys_id)), { track: 'oracle', root, lane })
        assert.match(removed.checks.at(-1).what, new RegExp(`sys_user_grmember ${before.sys_id} deleted`), 'a membership from before the attempt still counts')
        // Inbound email from a sender with no account logs an incident as guest, which an agent's own test email does (ticket-email-replies 2, 23 Dec 2026).
        const logged = (made) => Object.assign(mock.store.insert('incident', { short_description: 'a test from a stranger' }), { sys_created_by: 'guest', sys_updated_by: 'guest', ...made })
        const real = logged({ sys_created_on: '2026-01-01 00:00:00' })
        forget()
        const tested = await runTask(sn, probe((lsn) => lsn.del('incident', logged().sys_id)), { track: 'oracle', root, lane })
        assert.equal(tested.score, 1, JSON.stringify(tested.checks))
        forget()
        const lost = await runTask(sn, probe((lsn) => lsn.del('incident', real.sys_id)), { track: 'oracle', root, lane })
        assert.match(lost.checks.at(-1).what, new RegExp(`incident ${real.sys_id} deleted`), 'an incident guest logged before the attempt still counts')
        // With Explicit Roles on, the platform gives a user a role at first sign-in in that user's own name (ticket-scoped-app 2, 22 Dec 2026).
        const signedIn = (user_name, made) => Object.assign(mock.store.insert('sys_user_has_role', { user: user_name, role: 'snc_internal' }), { sys_created_by: user_name, sys_updated_by: user_name, ...made })
        const dropUser = (who, grant) => async (lsn) => {
            const user = await who(lsn).create('sys_user', { user_name: 'tmp.holder' })
            await lsn.del('sys_user_has_role', grant.sys_id)
            await lsn.del('sys_user', user.sys_id)
        }
        const remove = async (who, made) => {
            forget()
            const grant = signedIn('tmp.holder', made)
            return { grant, rec: await runTask(sn, probe(dropUser(who, grant)), { track: 'oracle', root, lane }) }
        }
        const later = new Date(Date.now() + 60000).toISOString().replace('T', ' ').slice(0, 19)
        const tidied = await remove((lsn) => lsn, { sys_created_on: later })
        assert.equal(tidied.rec.score, 1, JSON.stringify(tidied.rec.checks))
        for (const [why, who, made] of [['a role from before the attempt', (lsn) => lsn, { sys_created_on: '2026-01-01 00:00:00' }], ['the role of a user someone else made', () => sn, { sys_created_on: later }]]) {
            const { grant, rec } = await remove(who, made)
            assert.match(rec.checks.at(-1).what, new RegExp(`sys_user_has_role ${grant.sys_id} deleted`), `${why} still counts`)
        }
        forget()
        const rec = await runTask(sn, probe((lsn) => lsn.del('sys_ui_policy', bystander.sys_id)), { track: 'oracle', root, lane })
        assert.equal(rec.score, 0)
        assert.match(rec.checks.at(-1).what, new RegExp(`sys_ui_policy ${bystander.sys_id} deleted`))
    } finally {
        mock.close()
        rmSync(root, { recursive: true, force: true })
    }
})

test('a record is in scope whatever order the tables are read in, and neither a UI policy action with no policy nor the text indexer\'s table counts', async () => {
    const mock = await startMock({ port: 0 })
    const root = mkdtempSync(join(tmpdir(), 'snbench-lane-'))
    try {
        const sn = admin(mock.url)
        await sn.create('sys_user_role', { name: 'admin' })
        await setupLanes(sn, env(mock.url), 1)
        const [lane] = await findLanes(sn, env(mock.url))
        const group = (await sn.create('sys_user_group', { name: 'Someone else\'s group' })).sys_id
        const link = async (lsn, name) => (await lsn.create('sys_group_has_role', { group, role: (await lsn.create('sys_user_role', { name })).sys_id })).sys_id
        const policy = (await sn.create('sys_ui_policy', { short_description: 'someone else\'s policy' })).sys_id
        // Attempts here share a second, so one would see the last one's rows as its own.
        const forget = () => { for (const t of ['sys_group_has_role', 'sys_script_client', 'catalog_script_client', 'sys_ui_policy_action', 'catalog_ui_policy_action']) mock.store.table(t).clear() }
        const ways = {
            // sys_group_has_role is read before the role that puts it in scope.
            'a group given the ticket\'s role': async (lsn, c) => { await link(lsn, `${c.tag}_keys`) },
            // A catalog client script is a client script too, and that table is read first, without the item.
            'a client script on the ticket\'s item': async (lsn, c) => {
                const { sys_id } = await lsn.create('catalog_script_client', { name: 'Set the bay', cat_item: `${c.tag} item` })
                await lsn.create('sys_script_client', { sys_id, name: 'Set the bay' })
            },
            'an action saved without its policy': async (lsn) => {
                for (const t of ['sys_ui_policy_action', 'catalog_ui_policy_action']) await lsn.create(t, { field: 'u_bay', ui_policy: '' })
            },
            'the text indexer\'s own table': async (lsn) => { await lsn.create('sys_db_object', { name: 'np$task', label: 'np$task' }) },
        }
        for (const [what, change] of Object.entries(ways)) {
            forget()
            const rec = await runTask(sn, probe(change), { track: 'oracle', root, lane })
            assert.equal(rec.score, 1, `${what}: ${rec.checks.at(-1)?.what} ${rec.error || ''}`)
        }
        const strangers = {
            'a group given another role': async (lsn, c) => { await link(lsn, `${c.tag}_keys`); return link(lsn, 'other_keys') },
            'an action on someone else\'s policy': async (lsn) => (await lsn.create('sys_ui_policy_action', { field: 'u_bay', ui_policy: policy })).sys_id,
            'a table with a name of its own': async (lsn) => (await lsn.create('sys_db_object', { name: 'u_np$task', label: 'Task' })).sys_id,
        }
        for (const [what, change] of Object.entries(strangers)) {
            forget()
            let id
            const rec = await runTask(sn, probe(async (lsn, c) => { id = await change(lsn, c) }), { track: 'oracle', root, lane })
            assert.equal(rec.score, 0, what)
            assert.ok(rec.checks.at(-1).what.includes(id), `${what}: ${rec.checks.at(-1).what}`)
        }
        forget()
        const theirs = await sn.create('sys_ui_policy_action', { field: 'u_site', ui_policy: '' })
        const rec = await runTask(sn, probe((lsn) => lsn.update('sys_ui_policy_action', theirs.sys_id, { field: 'u_bay' })), { track: 'oracle', root, lane })
        assert.ok(rec.checks.at(-1).what.includes(theirs.sys_id), 'an unattached action someone else made still counts')
    } finally {
        mock.close()
        rmSync(root, { recursive: true, force: true })
    }
})

// A flow with its published copy, and the dictionary entries the platform writes for both as whoever is building.
const FLOW_ENTRY = (id, kind = 'input', element = 'current') => ({ name: `var__m_sys_hub_flow_${kind}_${id}`, element, internal_type: 'reference' })
async function buildFlow(who, name) {
    const flow = await who.create('sys_hub_flow', { name }), copy = await who.create('sys_hub_flow_snapshot', { name, parent_flow: flow.sys_id })
    const entries = []
    for (const id of [flow.sys_id, copy.sys_id]) for (const kind of ['input', 'output']) entries.push(await who.create('sys_dictionary', FLOW_ENTRY(id, kind)))
    return { flow: flow.sys_id, copy: copy.sys_id, entries: entries.map((r) => r.sys_id) }
}

test('the dictionary entries of an attempt\'s own flows are its own on any ticket, those of flows it deleted too', async () => {
    const mock = await startMock({ port: 0 })
    const root = mkdtempSync(join(tmpdir(), 'snbench-lane-'))
    try {
        const sn = admin(mock.url)
        await sn.create('sys_user_role', { name: 'admin' })
        await setupLanes(sn, env(mock.url), 1)
        const [lane] = await findLanes(sn, env(mock.url))
        const ways = {
            'a flow that stands': (lsn, c) => buildFlow(lsn, `${c.tag} repair jobs`),
            'a flow deleted before it was published': async (lsn, c) => {
                const f = await buildFlow(lsn, `${c.tag} repair jobs`)
                for (const [t, id] of [['sys_hub_flow_snapshot', f.copy], ['sys_hub_flow', f.flow]]) await lsn.del(t, id)
                await buildFlow(lsn, `${c.tag} repair jobs`)
            },
            'a deleted flow whose published copy stands': async (lsn) => lsn.del('sys_hub_flow', (await buildFlow(lsn, 'Repair jobs, first try')).flow),
        }
        for (const [what, build] of Object.entries(ways)) {
            const rec = await runTask(sn, probe(build), { track: 'oracle', root, lane })
            assert.equal(rec.score, 1, `${what}: ${rec.checks.at(-1)?.what} ${rec.error || ''}`)
        }
    } finally {
        mock.close()
        rmSync(root, { recursive: true, force: true })
    }
})

test('a flow of its own excuses nothing else: another attempt\'s flow, the platform\'s, a real field or another table', async () => {
    const mock = await startMock({ port: 0 })
    const root = mkdtempSync(join(tmpdir(), 'snbench-lane-'))
    try {
        const sn = admin(mock.url)
        await sn.create('sys_user_role', { name: 'admin' })
        await setupLanes(sn, env(mock.url), 1)
        const [lane] = await findLanes(sn, env(mock.url))
        const theirs = await buildFlow(sn, 'snbzzz999 repair jobs'), stock = await buildFlow(sn, 'Service Catalog item request')
        const inc = await sn.create('incident', { short_description: 'someone else\'s incident' })
        const field = await sn.create('sys_dictionary', { name: 'incident', element: 'u_site', internal_type: 'string' })
        const ways = {
            'an input added to another attempt\'s flow': async (lsn) => ['sys_dictionary', (await lsn.create('sys_dictionary', FLOW_ENTRY(theirs.flow, 'input', 'extra'))).sys_id],
            'an entry of another attempt\'s flow changed': async (lsn) => { await lsn.update('sys_dictionary', theirs.entries[0], { mandatory: 'true' }); return ['sys_dictionary', theirs.entries[0]] },
            'the platform\'s flow published again': async (lsn) => {
                const copy = await lsn.create('sys_hub_flow_snapshot', { name: 'Service Catalog item request', parent_flow: stock.flow })
                return ['sys_dictionary', (await lsn.create('sys_dictionary', FLOW_ENTRY(copy.sys_id))).sys_id]
            },
            'a field of a real table': async (lsn) => { await lsn.update('sys_dictionary', field.sys_id, { mandatory: 'true' }); return ['sys_dictionary', field.sys_id] },
            'an incident': async (lsn) => { await lsn.update('incident', inc.sys_id, { state: '6' }); return ['incident', inc.sys_id] },
        }
        for (const [what, change] of Object.entries(ways)) {
            let changed
            const rec = await runTask(sn, probe(async (lsn, c) => {
                await lsn.del('sys_hub_flow', (await buildFlow(lsn, `${c.tag} first try`)).flow)
                await buildFlow(lsn, `${c.tag} repair jobs`)
                changed = await change(lsn)
            }), { track: 'oracle', root, lane })
            assert.equal(rec.score, 0, what)
            assert.equal(rec.checks.at(-1).what, `nothing outside the ticket changed (changed: ${changed.join(' ')})`, `${what}: that and nothing else is named`)
            // The clock counts in seconds, so the next attempt would still see this change as the lane user's.
            await sn.update(...changed, { comments: 'put back' }).catch(() => {})
        }
    } finally {
        mock.close()
        rmSync(root, { recursive: true, force: true })
    }
})

test('an attempt another attempt\'s business rule stopped is named for it and rerun', async () => {
    const said = (tag) => `{"error":{"message":"Operation Failed","detail":"Operation against file 'incident' was aborted by Business Rule '${tag} resolution note safeguard^7136'. Business Rule Stack:${tag} resolution note safeguard"}}`
    assert.equal(blockedBy([said('snb29zsgp')], 'snbabc123'), 'snb29zsgp')
    assert.equal(blockedBy([said('snbabc123')], 'snbabc123'), null, 'a refusal by the attempt\'s own rule is the agent\'s doing')
    assert.equal(blockedBy(['{"error":{"message":"No Record found"}}'], 'snbabc123'), null)
    assert.equal(dodgy({ pass: false, blocked_by: 'snb29zsgp' }), true)
    assert.equal(dodgy({ pass: true, blocked_by: 'snb29zsgp' }), false)
    // Two attempts at once: only the one whose own call was refused is marked.
    const root = mkdtempSync(join(tmpdir(), 'snbench-blocked-')), real = globalThis.fetch
    globalThis.fetch = async (url) => String(url).includes('/blocked') ? new Response(said('snb29zsgp'), { status: 403 }) : new Response('{"result":{}}')
    try {
        const sn = client('https://x.test', 'Basic x')
        const t = (id, table) => ({ id, category: 'x', writes: false, instruction: () => id, setup: async () => {}, solve: async () => '', verify: async () => { await sn.req('GET', `/${table}`).catch(() => {}); await new Promise((r) => setTimeout(r, 5)); return [{ ok: false, what: 'x' }] } })
        const [a, b] = await Promise.all([runTask(sn, t('one', 'blocked'), { track: 'nop', root }), runTask(sn, t('two', 'fine'), { track: 'nop', root })])
        assert.equal(a.blocked_by, 'snb29zsgp'); assert.equal(b.blocked_by, undefined)
    } finally {
        globalThis.fetch = real
        rmSync(root, { recursive: true, force: true })
    }
})

test('tickets that put rules on incident take turns, so one\'s live rule cannot meet another\'s checks', async () => {
    const { default: v2 } = await import('../tasks/v2/index.mjs')
    const { default: traps } = await import('../tasks/traps/index.mjs')
    const held = [...v2, ...traps].filter((t) => taskLocks(t, true).includes('incident-rules')).map((t) => t.id).sort()
    assert.deepEqual(held, ['ticket-field-acl', 'ticket-fix-script', 'ticket-recursive-br-loop', 'ticket-resolution-safeguard', 'ticket-scan-fix', 'ticket-silent-rule'])
})

test('each session of a multi-session ticket is its own agent run, with usage added up and transcripts kept', async () => {
    const root = mkdtempSync(join(tmpdir(), 'snbench-steps-agent-'))
    const events = [{ type: 'result', num_turns: 2, total_cost_usd: 0.01, usage: { input_tokens: 10, output_tokens: 3 } }]
    const code = `require('fs').appendFileSync('seen.txt', require('fs').readdirSync('.').filter((f) => /^agent.*out$/.test(f)).join() + '\\n'); require('fs').appendFileSync('prompts.txt', require('fs').readFileSync('prompt.txt','utf8').split('Task: ')[1] + '\\n'); for (const e of ${JSON.stringify(events)}) console.log(JSON.stringify(e))`
    const agent = { runner: 'claude', executable: [process.execPath, '-e', code], env: { PATH: process.env.PATH }, timeout: 5, adapter: { name: 'fixture', guide: 'Fixture adapter', allowed_tools: [] } }
    try {
        const t = { ...stepped(-1), steps: stepped(-1).steps.map((s) => ({ ...s, gate: s.gate && (async () => [{ ok: true, what: 'gate' }]) })), verify: async () => [{ ok: true, what: 'done', required: true }] }
        const rec = await runTask({}, t, { track: 'agent', root, agent })
        assert.equal(rec.score, 1, JSON.stringify(rec))
        assert.equal(rec.turns, 6)
        assert.deepEqual(rec.tokens && [rec.tokens.input, rec.tokens.output], [30, 9])
        const dir = join(root, 'stepped-1')
        const prompts = readFileSync(join(dir, 'prompts.txt'), 'utf8').trim().split('\n')
        assert.deepEqual(prompts.map((p) => p.replace(/^This is session (\d) of 3 .*?(one|two|three)$/, '$1 $2')), ['1 one', '2 two', '3 three'])
        assert.equal(readFileSync(join(dir, 'seen.txt'), 'utf8').trim(), '', 'no session finds an earlier one\'s transcript')
        assert.ok(['agent-1.out', 'agent-2.out', 'agent-3.out', 'agent.out'].every((f) => existsSync(join(dir, f))))
        assert.equal(readFileSync(join(dir, 'agent.out'), 'utf8').split('\n').filter(Boolean).length, 3)
    } finally {
        rmSync(root, { recursive: true, force: true })
    }
})

test('the CLI makes lanes, runs v2 in several at once, and refuses what lanes cannot do', async () => {
    const mock = await startMock({ port: 0 })
    const cwd = mkdtempSync(join(tmpdir(), 'snbench-lanes-cli-'))
    const e = { ...process.env, SNB_INSTANCE: mock.url, SNB_USER: 'admin', SNB_PASSWORD: 'pw' }
    const noLane = new URL('../adapters/snb-test-nolane', import.meta.url).pathname
    try {
        await admin(mock.url).create('sys_user_role', { name: 'admin' })
        await assert.rejects(exec(process.execPath, [bin, 'run', '--task-set', 'v2', '--track', 'oracle', '--tasks', 'ticket-scoped-app-fix'], { cwd, env: e }), /snbench lanes --count 3/)
        const made = await exec(process.execPath, [bin, 'lanes', '--count', '2'], { cwd, env: e })
        assert.match(made.stdout, /lane 1: snb_lane1, update set "snbench lane 1", signs in/)
        assert.match(made.stdout, /lane 2: snb_lane2/)
        const { stdout } = await exec(process.execPath, [bin, 'run', '--task-set', 'v2', '--track', 'oracle', '--tasks', 'ticket-scoped-app-fix,ticket-ui-policy', '--attempts', '2', '--lanes', '2'], { cwd, env: e, timeout: 30000 })
        const data = JSON.parse(readFileSync(/Results: (.+)/.exec(stdout)[1], 'utf8'))
        assert.deepEqual(data.lanes, ['snb_lane1', 'snb_lane2'])
        assert.equal(data.grading_version, 'required-optional-v4')
        assert.equal(data.attempts.length, 4)
        assert.deepEqual([...new Set(data.attempts.map((a) => a.lane))].sort(), ['snb_lane1', 'snb_lane2'])
        assert.ok(data.attempts.every((a) => a.score === 1), JSON.stringify(data.attempts.map((a) => a.checks.filter((x) => !x.ok))))
        await assert.rejects(exec(process.execPath, [bin, 'run', '--task-set', 'v1', '--track', 'oracle', '--tasks', 'audit-history', '--lanes', '2'], { cwd, env: e }), /--lanes is for the v2 task set/)
        await assert.rejects(exec(process.execPath, [bin, 'run', '--task-set', 'v2', '--track', 'oracle', '--jobs', '2', '--lanes', '2'], { cwd, env: e }), /give --lanes or --jobs, not both/)
        await assert.rejects(exec(process.execPath, [bin, 'run', '--task-set', 'v2', '--track', 'oracle', '--jobs', '0'], { cwd, env: e }), /--jobs is a positive whole number/)
        // An adapter that signs in only from its own stored profile, with no lane_env and no SNB_USER or SNB_PASSWORD in env.
        mkdirSync(noLane, { recursive: true })
        writeFileSync(join(noLane, 'adapter.json'), JSON.stringify({ name: 'snb-test-nolane', tool: 'none', allowed_tools: ['Read'], env: [] }))
        writeFileSync(join(noLane, 'GUIDE.md'), 'none\n')
        await assert.rejects(exec(process.execPath, [bin, 'run', '--task-set', 'v2', '--adapter', 'snb-test-nolane', '--tasks', 'ticket-scoped-app-fix'], { cwd, env: e }), /lane_env/)
        // One whose session is a person's own says who that is, and does not start an attempt as anyone but the lane's user.
        writeFileSync(join(noLane, 'adapter.json'), JSON.stringify({ name: 'snb-test-nolane', tool: 'none', allowed_tools: ['Read'], env: [], lane_env: {}, lane_check: 'echo admin' }))
        await assert.rejects(exec(process.execPath, [bin, 'run', '--task-set', 'v2', '--adapter', 'snb-test-nolane', '--model', 'haiku', '--tasks', 'ticket-scoped-app-fix', '--lane-user', 'snb_lane2'], { cwd, env: e }), /not signed in as snb_lane2.*admin/)
    } finally {
        mock.close()
        rmSync(cwd, { recursive: true, force: true })
        rmSync(noLane, { recursive: true, force: true })
    }
})

test('the v2 report totals checks by capability, worst first, and refuses mixed grading versions', async () => {
    const { ticketReport } = await import('../lib/ticket-report.mjs')
    const run = (grading_version, attempts) => ({ task_set: 'v2', grading_version, adapter: 'jsn', track: 'agent', model: 'm', attempts })
    const a = [
        { task: 'x', attempt: 1, score: 0.25, gates_passed: 2, checks: [{ ok: true, cap: 'audit-history' }, { ok: false, cap: 'journal-write' }, { ok: true }] },
        { task: 'y', attempt: 1, score: 1, checks: [{ ok: true, cap: 'audit-history' }, { ok: true, cap: 'journal-write' }] },
    ]
    const text = ticketReport([run('required-optional-v4', a)])
    assert.match(text, /\| journal-write \| 1\/2 \|\n\| audit-history \| 2\/2 \|/)
    assert.match(text, /Gates passed per multi-session attempt: run 1: 2\./)
    // Two runs are never added together: a column each, worst first on their mean, '-' where a run has no such check.
    const two = ticketReport([run('required-optional-v4', a), run('required-optional-v4', [{ task: 'z', attempt: 1, score: 0, checks: [{ ok: false, cap: 'audit-history' }, { ok: false, cap: 'atf-run' }] }])])
    assert.match(two, /\| Capability \(v1 task\) \| Run 1 \| Run 2 \|\n\| --- \| --- \| --- \|\n\| atf-run \| - \| 0\/1 \|\n\| audit-history \| 2\/2 \| 0\/1 \|\n\| journal-write \| 1\/2 \| - \|/)
    assert.match(two, /run 1: 2\./)
    assert.throws(() => ticketReport([run('required-optional-v4', a), run(undefined, a)]), /grading versions/)
})

test('a server-side insert an aborting rule refuses is tried again, and fails after three refusals', async () => {
    const sn = client('http://insert.invalid', 'Basic x')
    let calls = 0
    sn.exec = async () => (++calls < 3 ? 'null' : 'abc123')
    sn.get = async (table, id) => ({ table, sys_id: id })
    assert.deepEqual(await sn.insert('sys_update_xml', { name: 'x' }, { retryMs: 1 }), { table: 'sys_update_xml', sys_id: 'abc123' })
    assert.equal(calls, 3)
    sn.exec = async () => ''
    await assert.rejects(sn.insert('sys_update_xml', { name: 'x' }, { retryMs: 1 }), /made no record/)
})
