// Presentation only: keep execution, retries, timing and grading in the runner.
export function progressTable(tasks, attempts = 1) {
    const total = tasks.length * attempts
    const width = Math.max(4, ...tasks.map(t => t.id.length))
    const indexWidth = String(total).length * 2 + 1
    const prefix = (task, attempt) => {
        const index = tasks.findIndex(t => t.id === task.id) * attempts + attempt
        return `${`${index}/${total}`.padStart(indexWidth)} | ${task.id.padEnd(width)} | ${String(attempt).padStart(7)} | `
    }
    return {
        header: `${'#'.padStart(indexWidth)} | ${'Test'.padEnd(width)} | Attempt | Status`,
        start: (task, attempt, label = '') => `${prefix(task, attempt)}RUNNING${label}`,
        result: (task, attempt, outcome, seconds, cost, label = '') => `${prefix(task, attempt)}${outcome}${label} (${seconds}s${cost != null ? `, $${cost.toFixed(4)}` : ''})`,
    }
}
