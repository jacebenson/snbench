// Folder locks shared by every snbench run on this machine: lanes, deploy, schema and per-task locks.
// A lock is a folder holding its owner's PID. A folder naming a dead process, or naming none and left untouched
// for staleMs, is free to take.
//
// Judging a lock stale and taking it are two steps, so they happen inside one machine-wide mutex. Without it a run
// that judged a holder dead could remove a lock another run took a moment after that judgement, and both would hold
// it: on 14 Dec 2026 two Fable runs both ran as snb_lane4 that way and failed each other's collateral checks.
import { mkdirSync, rmSync, readFileSync, writeFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

export const alive = (pid) => {
    try {
        process.kill(pid, 0)
        return true
    } catch (e) {
        return e.code === 'EPERM'
    }
}

const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms)

// The mutex is held for the few milliseconds a take needs. One left behind by a run that died inside it is
// cleared after ten seconds.
function withMutex(fn) {
    const dir = join(tmpdir(), 'snbench-locks.mutex')
    for (;;) {
        try {
            mkdirSync(dir)
            break
        } catch (e) {
            if (e.code !== 'EEXIST') throw e
            try {
                if (Date.now() - statSync(dir).mtimeMs > 10000) rmSync(dir, { recursive: true, force: true })
            } catch {
                // Released between the calls.
            }
            sleep(5)
        }
    }
    try {
        return fn()
    } finally {
        rmSync(dir, { recursive: true, force: true })
    }
}

// Takes the lock folder for this process, or answers false while a live process holds it.
export function takeLock(dir, { staleMs = 60000 } = {}) {
    return withMutex(() => {
        try {
            mkdirSync(dir)
        } catch (e) {
            if (e.code !== 'EEXIST') throw e
            let pid = 0
            try {
                pid = Number(readFileSync(join(dir, 'pid'), 'utf8'))
            } catch {
                // Made by a run that died before writing its PID, or by an older snbench.
            }
            let young = false
            try {
                young = Date.now() - statSync(dir).mtimeMs < staleMs
            } catch {
                // Released since the mkdir.
            }
            if (pid ? alive(pid) : young) return false
            rmSync(dir, { recursive: true, force: true })
            try {
                mkdirSync(dir)
            } catch {
                return false // taken by an snbench older than this mutex
            }
        }
        writeFileSync(join(dir, 'pid'), String(process.pid))
        return true
    })
}

// Gives a lock back, and only its own: a run that has let a lane go and then exits must not free the run that took it since
// (20 Dec 2026, when bin/prove.mjs began to let its lane go between attempts).
export function dropLock(dir) {
    withMutex(() => {
        try {
            if (Number(readFileSync(join(dir, 'pid'), 'utf8')) !== process.pid) return
        } catch {
            return // gone already
        }
        rmSync(dir, { recursive: true, force: true })
    })
}
