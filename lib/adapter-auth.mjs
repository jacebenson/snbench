// On-demand @latest tool installation and preflight auth setup for CLI/MCP adapters.
// Installs npm-based tools into ~/.cache/snbench/tools/<adapter>/ and prepends their
// node_modules/.bin to PATH so benchmarks always test @latest without stale globals.
import { execSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

const NPM_PACKAGES = {
    jsn: '@jacebenson/jsn@latest',
    'now-sdk': '@servicenow/sdk@latest',
    snu: '@snutils/snu@latest',
    onlyflows: '@onlyflows/servicenow-mcp@latest',
}

function ensureNpmTool(adapterName, env) {
    const pkg = NPM_PACKAGES[adapterName]
    if (!pkg) return
    const dir = join(homedir(), '.cache', 'snbench', 'tools', adapterName)
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: `snbench-tool-${adapterName}`, private: true }, null, 2))
    execSync(`npm install --no-audit --no-fund ${pkg}`, { cwd: dir, env, stdio: 'ignore', timeout: 300000 })
    const binDir = join(dir, 'node_modules', '.bin')
    env.PATH = `${binDir}:${env.PATH || ''}`
}

export function ensureAdapterAuth(adapter, env = process.env) {
    const instance = (env.SNB_INSTANCE || '').replace(/\/+$/, '')
    const user = env.SNB_USER || ''
    const password = env.SNB_PASSWORD || ''

    ensureNpmTool(adapter.name, env)

    if (adapter.name === 'jsn') {
        if (!instance || !user) return
        try {
            const raw = execSync('jsn auth status --json', { encoding: 'utf8', env, stdio: ['ignore', 'pipe', 'ignore'] })
            const parsed = JSON.parse(raw)
            const active = parsed?.data?.profiles?.find((p) => p.active || p.default)
            if (active?.verified) return
        } catch {}

        const host = instance.replace(/^https?:\/\//, '').split('.')[0] || 'snbench'
        try { execSync(`jsn auth remove ${host} --yes --json`, { env, stdio: 'ignore' }) } catch {}
        execSync(`jsn auth login "${instance}" --name "${host}" --basic --make-default --json`, {
            env: { ...env, SN_USERNAME: user, SN_PASSWORD: password },
            stdio: 'ignore',
        })
    }

    if (adapter.name === 'now-sdk') {
        try {
            execSync('now-sdk --version', { env, stdio: 'ignore' })
        } catch {
            throw new Error('now-sdk is not available on PATH after on-demand install')
        }
        if (instance && user) {
            env.SN_SDK_NODE_ENV ||= 'SN_SDK_CI_INSTALL'
            env.SN_SDK_AUTH_TYPE ||= 'basic'
            env.SN_SDK_INSTANCE_URL ||= instance
            env.SN_SDK_USER ||= user
            env.SN_SDK_USER_PWD ||= password
        }
    }

    if (adapter.name === 'sn') {
        try {
            execSync('sn --version', { env, stdio: 'ignore' })
        } catch {
            throw new Error('sn (servicenow-cli) is not on PATH (install with: brew install tehubersheezy/sn/sn)')
        }
        if (instance && user) {
            const host = instance.replace(/^https?:\/\//, '')
            try { execSync('sn profile remove snbench --yes', { env, stdio: 'ignore' }) } catch {}
            execSync(`sn profile add snbench --instance "${host}" --username "${user}" --auth basic --password-stdin`, {
                env,
                input: `${password}\n`,
                stdio: ['pipe', 'ignore', 'ignore'],
            })
            execSync('sn profile use snbench', { env, stdio: 'ignore' })
        }
    }

    if (adapter.name === 'snu') {
        try {
            const out = execSync('snu context', { encoding: 'utf8', env, stdio: ['ignore', 'pipe', 'pipe'] })
            const host = instance.replace(/^https?:\/\//, '')
            if (host && !out.includes(host)) {
                throw new Error(`snu browser bridge is not connected to ${host}. Open ${instance} in Chrome with SN Utils and run: snu serve --detach`)
            }
        } catch (e) {
            if (String(e.message || '').includes('snu browser bridge')) throw e
            throw new Error(`snu requires the SN Utils browser bridge. Open ${instance} in Chrome with SN Utils and run: snu serve --detach`)
        }
    }

    if (adapter.name === 'onlyflows') {
        try {
            execSync('servicenow-mcp --version', { env, stdio: 'ignore' })
        } catch {
            throw new Error('servicenow-mcp is not available on PATH after on-demand install')
        }
    }
}
