// Required gates describe the minimum usable result. Optional checks add weighted credit.
export function scoreTicket(checks, baseCredit) {
    if (!Number.isFinite(baseCredit) || baseCredit < 0 || baseCredit > 1) throw new Error('base credit must be between 0 and 1')
    if (!Array.isArray(checks) || !checks.some(c => c.required !== false)) throw new Error('ticket needs at least one required check')
    for (const c of checks) {
        if (typeof c.ok !== 'boolean') throw new Error('check ok must be boolean')
        if (c.required !== undefined && typeof c.required !== 'boolean') throw new Error('check required must be boolean')
        if (c.required === false && (!Number.isFinite(c.points) || c.points <= 0)) throw new Error('optional points must be positive')
    }
    const required_passed = checks.filter(c => c.required !== false).every(c => c.ok)
    const optional = checks.filter(c => c.required === false)
    const total = optional.reduce((sum,c)=>sum+c.points,0)
    const earned = optional.filter(c=>c.ok).reduce((sum,c)=>sum+c.points,0)
    const score = !required_passed ? 0 : total ? Math.round((baseCredit + (1-baseCredit)*earned/total)*100)/100 : 1
    return {score, required_passed, pass: score === 1}
}

// A stored required-optional-v2 or v3 attempt as today's version grades it, from the checks it kept: misrouted's live incidents are not graded,
// and a ticket whose own reference solution runs a script (task.scripts) is not capped for one. An attempt that ended
// before its checks, or failed a required one, stays at zero. v4's one change to a check, that a scoped app will do where a
// ticket named an update set, needs the instance, so a stored attempt that built one keeps its zero.
export function regrade(x, task) {
    const checks = (x.checks || []).filter(c => !(x.task === 'ticket-misrouted' && c.required === false && c.points === 4))
    if (!x.required_passed) return { ...x, checks }
    const { marked_down, unpenalized_score: _, ...y } = x
    const full = scoreTicket(checks, task.grading.base_credit)
    if (!marked_down || task.scripts) return { ...y, checks, ...full }
    return { ...y, checks, ...full, marked_down, unpenalized_score: full.score, score: Math.min(full.score, task.grading.base_credit), pass: false }
}
