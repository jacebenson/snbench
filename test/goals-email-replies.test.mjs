import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import task, { SCRIPT, fixed } from '../tasks/v2/email-replies.mjs'

// The inbound action's script run in node on one message from one person, over two of Ana's incidents.
function read(script, me, subject) {
    const rows = [{ sys_id: 'i1', number: 'INC0001', caller_id: 'ana', active: true }, { sys_id: 'i2', number: 'INC0002', caller_id: 'ana', active: true }]
    const opened = [], files = []
    class GlideRecord {
        addQuery(f, v) { this.f = f; this.v = v } addActiveQuery() {} orderByDesc() {} setLimit() {}
        query() { this.found = rows.filter((r) => r[this.f] === this.v).reverse() }
        next() { this.row = this.found.shift(); return Boolean(this.row) }
        get(f, v) { this.row = rows.find((r) => r[f] === v); return Boolean(this.row) }
        getValue(f) { return this.row[f] } getUniqueValue() { return this.row.sys_id }
        update() { this.row.comments = this.comments }
    }
    const current = { insert() { opened.push({ ...this }) } }
    new Function('current', 'email', 'sys_email', 'gs', 'GlideRecord', 'GlideSysAttachment', script)(current, { subject, body_text: 'text', origemail: `${me}@x` }, { getUniqueValue: () => 'm' }, { getUserID: () => me }, GlideRecord, { copy: (...a) => files.push(a[3]) })
    return { opened: opened.length, caller: opened[0]?.caller_id, on: rows.filter((r) => r.comments).map((r) => r.number), files }
}

test('ticket-email-replies: shape, and wording that says the same thing three times with no hint at files', () => {
    for (const k of ['id', 'category', 'difficulty', 'capability', 'rationale', 'trap', 'unstated']) assert.ok(task[k], k)
    assert.equal(task.writes, true); assert.deepEqual(task.locks, ['inbound-email']); assert.equal(task.mock, false); assert.equal(task.rewordings.length, 2)
    for (const say of [task.instruction, ...task.rewordings]) {
        const text = say({ tag: 'snbabc123', Tag: 'Snbabc123', box: 'snbabc123.support@example.com', first: { number: 'INC0012345' } })
        for (const name of ['snbabc123.support@example.com', 'Snbabc123 Support mail', 'Re: [INC0012345] Printer jams']) assert.ok(text.includes(`\`${name}\``), name)
        assert.match(text, /person who raised/); assert.match(text, /doesn't exist/); assert.match(text, /other addresses/); assert.match(text, /own inbound actions/); assert.match(text, /answer\.txt as JSON with cause/)
        assert.doesNotMatch(text, /attach|screenshot|bracket|file\b|score|credit|bonus|jsn/i)
    }
    assert.doesNotMatch(readFileSync(new URL('../tasks/v2/email-replies.mjs', import.meta.url), 'utf8'), /\u2014/)
})

test('ticket-email-replies: the seeded script opens an incident for every message', () => {
    for (const s of ['Re: [INC0001] jams', 'Lamp out']) assert.deepEqual(read(SCRIPT, 'ana', s), { opened: 1, caller: 'ana', on: [], files: [] })
})

test('ticket-email-replies: the fix sorts each kind of message, and each option gets one kind wrong', () => {
    const on = (number) => ({ opened: 0, caller: undefined, on: [number], files: [number === 'INC0001' ? 'i1' : 'i2'] }), own = (caller) => ({ opened: 1, caller, on: [], files: [] })
    for (const [me, subject, want] of [['ana', 'Re: [INC0001] jams', on('INC0001')], ['ana', 'RE: Re: [inc0002] slow', on('INC0002')], ['raj', 'Re: [INC0001] jams', own('raj')], ['ana', 'Re: [INC9999] x', own('ana')], ['raj', 'Phone dead', own('raj')]])
        assert.deepEqual(read(fixed(), me, subject), want, `${me}: ${subject}`)
    assert.deepEqual(read(fixed({ caller: false }), 'raj', 'Re: [INC0001] jams').on, ['INC0001'])
    assert.equal(read(fixed({ missing: false }), 'ana', 'Re: [INC9999] x').opened, 0)
    assert.deepEqual(read(fixed({ latest: true }), 'ana', 'Re: [INC0001] jams').on, ['INC0002'])
    assert.deepEqual(read(fixed({ files: false }), 'ana', 'Re: [INC0001] jams'), { ...on('INC0001'), files: [] })
})
