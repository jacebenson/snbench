import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, rmSync, readFileSync, writeFileSync, chmodSync, realpathSync, symlinkSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname } from 'node:path'

// adapters/nex: lane_env points sn-credstore's file backend at the lane's folder, and the lane wrapper stores the lane
// user's alias there through the sn-credstore that ships inside nex.
const root = new URL('..', import.meta.url).pathname
const adapter = JSON.parse(readFileSync(join(root, 'adapters/nex/adapter.json'), 'utf8'))
const wrapper = join(root, 'adapters/nex/lane/nex')

test('nex signs in as the lane user from an alias in the lane\'s own credential store, stored once, with the password on stdin', () => {
    const dir = realpathSync(mkdtempSync(join(tmpdir(), 'snbench-nex-lane-'))), bin = join(dir, 'bin'), pkg = join(dir, 'lib', 'nex')
    const log = join(dir, 'calls.log'), laneDir = join(dir, 'lane-2')
    mkdirSync(bin); mkdirSync(laneDir); mkdirSync(join(pkg, 'bin'), { recursive: true })
    // A stand-in nex, linked from bin as npm links it: logs each call with what it can see of the lane.
    writeFileSync(join(pkg, 'bin', 'run.js'), `#!/bin/sh\necho "nex $* | store=$SN_CRED_STORE:$SN_CRED_STORE_ENABLE:$SN_CRED_STORE_PATH | lane_user=$SNB_LANE_USER | lane_password=$SNB_LANE_PASSWORD" >> "${log}"\n`)
    chmodSync(join(pkg, 'bin', 'run.js'), 0o755)
    symlinkSync(join(pkg, 'bin', 'run.js'), join(bin, 'nex'))
    // A stand-in sn-credstore where nex keeps it: logs its arguments and writes stdin to the store.
    const credstore = join(pkg, 'node_modules', '@sonisoft', 'sn-credstore', 'bin', 'sn-credstore.js')
    mkdirSync(dirname(credstore), { recursive: true })
    writeFileSync(credstore, `const fs = require('fs'); const input = fs.readFileSync(0, 'utf8'); fs.appendFileSync(${JSON.stringify(log)}, 'sn-credstore ' + process.argv.slice(2).join(' ') + ' | stdin=' + input + '\\n'); fs.writeFileSync(process.env.SN_CRED_STORE_PATH, input)\n`)
    // The values the run fills in per lane (bin/snbench.mjs laneAgent).
    const vals = { SNB_INSTANCE: 'https://dev000001.service-now.com', SNB_USER: 'snb_lane2', SNB_PASSWORD: 'Snb-secret-7x!', LANE_DIR: laneDir }
    const lane = Object.fromEntries(Object.entries(adapter.lane_env).map(([k, v]) => [k, String(v).replace(/\{(SNB_[A-Z_]+|LANE_DIR)\}/g, (_, n) => vals[n] ?? '')]))
    assert.equal(lane.SN_CRED_STORE_PATH, join(laneDir, 'nex', 'credentials.json'))
    const env = { PATH: `${join(root, 'adapters/nex/lane')}:${bin}:${dirname(process.execPath)}:/usr/bin:/bin`, ...lane }
    try {
        execFileSync(wrapper, ['query', '-t', 'incident', '--auth', 'snbench'], { env }); execFileSync(wrapper, ['update-set', 'current', '--auth', 'snbench'], { env })
        const calls = readFileSync(log, 'utf8').trim().split('\n')
        assert.equal(calls.length, 3, calls.join('\n'))
        const [, stored] = calls[0].match(/^sn-credstore import --stdin \| stdin=(.*)$/)
        assert.deepEqual(JSON.parse(stored), { snbench: { isDefault: true, alias: 'snbench', creds: { instanceUrl: vals.SNB_INSTANCE, host: vals.SNB_INSTANCE, type: 'basic', username: 'snb_lane2', password: 'Snb-secret-7x!' } } })
        assert.ok(existsSync(lane.SN_CRED_STORE_PATH))
        assert.equal(calls[1], `nex query -t incident --auth snbench | store=file:1:${lane.SN_CRED_STORE_PATH} | lane_user= | lane_password=`)
        assert.match(calls[2], /^nex update-set current --auth snbench .*lane_user= \| lane_password=$/, 'stored once; the credentials are not passed on')
        assert.ok(calls.every((c) => !/Snb-secret-7x!/.test(c.split('|')[0])), 'the password never appears in an argument')
    } finally { rmSync(dir, { recursive: true, force: true }) }
})

test('nex in a lane with no wrapper finds no alias, rather than falling back to your own', () => {
    assert.match(adapter.lane_env.SN_CRED_STORE_PATH, /^\{LANE_DIR\}\//)
    assert.equal(adapter.lane_env.SN_CRED_STORE_ENABLE, '1')
    assert.match(adapter.setup, /adapters\/nex\/lane first on PATH/)
})

test('nex\'s guards count each refusal once', () => {
    const count = (text) => Object.fromEntries(adapter.guards.map((g) => [g.kind, (text.match(new RegExp(g.refusal, 'g')) || []).length]))
    // As nex 5.18.0 printed them: oclif's missing flags, the metadata scope check on stderr and in --json, and bulk's dry run.
    assert.deepEqual(count(' ›   Error: The following errors occurred:\n ›     Missing required flag confirm-sys-id\n ›     Missing required flag confirm-table'), { confirm: 1, target: 0, preview: 0 })
    assert.deepEqual(count(' ›     Missing required flag confirm\n ›     Missing required flag update-set'), { confirm: 1, target: 1, preview: 0 })
    assert.deepEqual(count('error: Globally caught exception occurred. {"message":"Supply exactly one of --scope and --scope-id."}\n ›   Error: Supply exactly one of --scope and --scope-id.'), { confirm: 0, target: 1, preview: 0 })
    assert.deepEqual(count('{\n  "error": {\n    "message": "Supply exactly one of --scope and --scope-id."\n  }\n}'), { confirm: 0, target: 1, preview: 0 })
    assert.deepEqual(count('Dry Run — Bulk Update on "incident"\n  No changes were made (dry run).\n  Re-run with --confirm to execute the update.'), { confirm: 0, target: 0, preview: 1 })
    assert.deepEqual(count('{\n  "table": "incident",\n  "dryRun": true,\n  "matchCount": 0\n}'), { confirm: 0, target: 0, preview: 1 })
})
