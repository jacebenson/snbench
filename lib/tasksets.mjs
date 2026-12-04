import operations from '../tasks/index.mjs'
import tickets from '../tickets/index.mjs'

export function taskSet(name = 'operations') {
    if (name === 'operations') return {id:name, tasks:operations, source:'tasks'}
    if (name === 'tickets-v1') return {id:name, tasks:tickets, source:'tickets'}
    throw new Error(`Unknown task set: ${name}. Choose operations or tickets-v1.`)
}
