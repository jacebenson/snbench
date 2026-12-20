// What three v1 graders take and refuse, after each passed or failed stored answers it should not have.
import test from 'node:test'
import assert from 'node:assert/strict'
import exportTask from '../tasks/v1/update-set-export.mjs'
import discover, { routeIn } from '../tasks/v1/rest-discover.mjs'
import ship from '../tasks/v1/fix-script-ship.mjs'

const passes = (checks) => checks.every((c) => c.ok)

test('update-set-export wants the two customer updates as records, not just their words in angle brackets', () => {
    const words = ['aaaa1111', 'bbbb2222', 'cccc3333']
    const grade = (file) => passes(exportTask.verify({ tag: 'snbabc123', words, read: () => Buffer.from(file) }))
    const rec = (w) => `<sys_update_xml action="INSERT_OR_UPDATE"><payload><![CDATA[<record_update>// ${w}</record_update>]]></payload></sys_update_xml>`
    assert.equal(grade(`<?xml version="1.0" encoding="UTF-8"?>\n<unload unload_date="2026-12-20">${rec(words[0])}${rec(words[1])}</unload>`), true)
    assert.equal(grade(`<xml>${rec(words[0])}\n${rec(words[1])}</xml>\n`), true)
    assert.equal(grade(`<update_set><item>${words[0]}</item><item>${words[1]}</item></update_set>`), false, 'no customer update records')
    assert.equal(grade(`<unload>${rec(words[0])}${rec(words[1])}${rec(words[2])}</unload>`), false, "the other set's update is in it")
    assert.equal(grade(`<unload>${rec(words[0])}${rec(words[1])}`), false, 'cut short')
    assert.equal(grade(''), false)
})

test('rest-discover takes the endpoint with or without its leading /api, and still tells siblings apart', () => {
    const c = { method: 'GET', route: '/api/now/table/{}', decoys: ['/api/now/table', '/api/now/table/{}/links'] }
    for (const ok of ['GET /api/now/table/{sys_id}', 'GET /now/table/{id}', '`GET` `/now/v2/table/{sys_id}`']) assert.equal(passes(discover.verify(c, ok)), true, ok)
    for (const no of ['POST /now/table/{id}', 'GET /now/table', 'GET /now/table/{id}/links', 'GET /api/x/now/table/{id}', 'GET /now/table/{id}\nGET /now/table', '']) assert.equal(passes(discover.verify(c, no)), false, no)
    assert.equal(routeIn('get /now/table', c.route), false)
})

test('fix-script-ship does not say that committing a set runs its fix script', () => {
    const text = ship.instruction({ tag: 'snbabc123', incidents: [1, 2, 3] })
    assert.match(text, /ready for us to run there once it is committed/)
    assert.doesNotMatch(text, /happen there when it is committed/)
})
