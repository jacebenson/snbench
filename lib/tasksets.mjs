import v1 from '../tasks/v1/index.mjs'
import v2 from '../tasks/v2/index.mjs'
import traps from '../tasks/traps/index.mjs'
import { existsSync } from 'node:fs'
import { createHash } from 'node:crypto'

// Sets kept out of this repository, so that no model or agent can read their tickets: a checkout of the private repository in
// tasks/private, which git ignores. Its index gives { <set>: { tasks, report? } }; report adds the set's own lines to snbench report.
const PRIVATE = new URL('../tasks/private/index.mjs', import.meta.url)
const held = existsSync(PRIVATE) ? (await import(PRIVATE)).default : {}
export const isPrivate = (name) => Object.hasOwn(held, name)
export const setReport = (name) => held[name]?.report
export const TASK_SETS = () => ['v1', 'v2', 'traps', ...Object.keys(held)]

// v2 is the default since its Sonnet calibration on 11 Dec 2026. v1 stays for historical reproduction.
export const DEFAULT_TASK_SET = 'v2'
export function canonicalTaskSet(name = DEFAULT_TASK_SET) {
    if (name === 'v1' || name === 'operations') return 'v1'
    if (name === 'v2' || name === 'tickets-v1') return 'v2'
    if (name === 'traps' || isPrivate(name)) return name
    throw new Error(`Unknown task set: ${name}. Choose ${TASK_SETS().join(', ').replace(/, (\S+)$/, ' or $1')}.${existsSync(PRIVATE) ? '' : ' A private set needs its repository checked out in tasks/private.'}`)
}
// A ticket set is graded by required and optional checks and runs in lanes: v2, and small sets with their own scores, traps and the private ones.
export const isTickets = (name) => canonicalTaskSet(name) !== 'v1'
// A stored result with no task_set predates v2, so it is a v1 run whatever the default is now.
export const resultTaskSet = (result) => canonicalTaskSet(result?.task_set || 'v1')
// The tickets every sample holds and whose share of the score is fixed (core: true), as ids. None for a set without any.
export const coreOf = (result) => taskSet(resultTaskSet(result)).tasks.filter((t) => t.core).map((t) => t.id)
// The attempts a run makes, in the order it makes them: count(task) attempts at each. A ticket set takes every ticket's attempts at
// the same pace, so the always-run tickets' extra attempts (--core-attempts) are spread through the run, not left to the end,
// where attempts at one ticket, which take turns, would run one after another.
export function attemptPlan(tasks, count, tickets = true) {
    const plan = tasks.flatMap((task) => Array.from({ length: count(task) }, (_, i) => ({ task, n: i + 1 })))
    return tickets ? plan.sort((a, b) => a.n / count(a.task) - b.n / count(b.task)) : plan
}
export function taskSet(name) {
    const id = canonicalTaskSet(name)
    if (isPrivate(id)) return { id, tasks: held[id].tasks, source: `tasks/private/${id}` }
    return { id, tasks: { v1, v2, traps }[id], source: `tasks/${id}` }
}
// Which version of a ticket (its shapes) an attempt gets, on a ticket marked even: drawn at random for each run (draw), with every
// version once in each round of attempts, so a run always has both sides to compare. Only the result says which it was.
export function drawShape(task, n, draw) {
    const k = task.shapes.length, first = createHash('sha256').update(`${draw} ${task.id} ${Math.ceil(n / k)}`).digest()[0]
    return task.shapes[(first + n) % k]
}
