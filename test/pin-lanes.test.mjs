import test from 'node:test'
import assert from 'node:assert/strict'
import { pinLanes } from '../lib/lanes.mjs'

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
