import test from 'node:test'
import assert from 'node:assert/strict'
import { pinLanes, signedInAs } from '../lib/lanes.mjs'

const lanes = [1, 2, 6].map((i) => ({ i, user_name: `snb_lane${i}` }))

test('with no --lane-user every lane stays on offer', () => {
    assert.deepEqual(pinLanes(lanes, undefined), lanes)
})

test('--lane-user keeps only the named lanes', () => {
    assert.deepEqual(pinLanes(lanes, 'snb_lane6').map((l) => l.i), [6])
    assert.deepEqual(pinLanes(lanes, 'snb_lane6, snb_lane1').map((l) => l.i), [1, 6])
})

test('a --lane-user the instance has no lane for is refused, naming the lanes it has', () => {
    assert.throws(() => pinLanes(lanes, 'snb_lane4'), /snb_lane4.*snb_lane1, snb_lane2, snb_lane6/)
})

test('lane_check: a tool signed in as anyone but the lane\'s user stops the run, and one that cannot say does too', async () => {
    const env = { PATH: process.env.PATH }, says = (name) => `echo '{"records":[{"user_name":"${name}"}]}'`
    await signedInAs(says('snb_lane1'), env, lanes[0])
    await signedInAs(undefined, env, lanes[0])
    await assert.rejects(signedInAs(says('admin'), env, lanes[0]), /not signed in as snb_lane1.*admin/)
    await assert.rejects(signedInAs(says('snb_lane10'), env, lanes[0]), /not signed in as snb_lane1,/)
    await assert.rejects(signedInAs('echo no bridge >&2; exit 1', env, lanes[0]), /who the tool is signed in as, failed: no bridge/)
})
