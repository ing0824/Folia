// Modified by the Folia project, 2026-12-31. See CHANGES.
import test from 'node:test'
import assert from 'node:assert/strict'
import {setImmediate as tick} from 'node:timers/promises'
import {createSaveTracker} from '../src/services/saveTracker.js'

test('a repeated save queues the latest edit behind the previous acknowledgement', async (t) => {
  const writes = []
  const tracker = createSaveTracker({
    transport: request => new Promise(resolve => writes.push({request, resolve})),
  })
  t.after(() => tracker.abandon())
  const file = 'sections/notes.tex'
  tracker.load(file, 'v0', 'start')
  tracker.edit(file, 'first revision')
  const first = tracker.saveNow(file)
  assert.equal(tracker.saveNow(file), first)
  await tick()
  tracker.edit(file, 'second revision')
  const second = tracker.saveNow(file)
  assert.equal(tracker.saveNow(file), second)
  tracker.edit(file, 'final revision')
  assert.equal(writes.length, 1)
  writes[0].resolve({type: 'saved', version: 'v1'})
  await first
  await tick()
  assert.equal(writes.length, 2)
  assert.equal(writes[1].request.content, 'final revision')
  assert.equal(writes[1].request.baseVersion, 'v1')
  assert.equal(tracker.pendingText(file), 'final revision')
  writes[1].resolve({type: 'saved', version: 'v2'})
  await second
  assert.equal(tracker.hasPending(), false)
})

