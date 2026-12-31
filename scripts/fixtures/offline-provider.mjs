// Created by the Folia project, 2026-12-31. Only copied into a temporary test backend.
import fs from 'node:fs'
import path from 'node:path'
import { setTimeout as pause } from 'node:timers/promises'

export async function checkProvider(provider, signal, confirmed) {
  if (signal.aborted) throw Error('Stopped')
  if (provider === 'codex' && !confirmed) {
    return { ready: false, connected: true, reason: 'Test: no consent', models: [] }
  }
  return {
    ready: true, connected: true, included: true, creditsPossible: false,
    models: [{ id: 'test-double', efforts: ['low'] }],
  }
}

export async function streamReply(params, signal, emit, verify) {
  if (params.model !== 'test-double') throw Error('Unexpected test model')
  await pause(params.message.includes('慢速') ? 1500 : 20, null, { signal })
  verify()
  const output = path.join(process.env.DATA_DIR, 'mock.jsonl')
  fs.appendFileSync(output, JSON.stringify({ message: params.message }) + '\n')
  const answer = 'Offline test fixture'
  emit({ delta: answer })
  return answer
}
