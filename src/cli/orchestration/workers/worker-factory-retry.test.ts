import { mkdtemp, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, it, vi } from 'vitest'
import { RuntimeClient } from '../../runtime/client'
import { RuntimeClientError } from '../../runtime/connection/types'
import { initializeFactory } from '../../factory/factory-files'
import { readFactoryBrief } from '../../factory/factory-brief'
import * as mutations from '../recovery/mutation-request'
import { ORCHESTRATION_WORKER_LAUNCH_HANDLER } from './worker-launch-handler'

const roots: string[] = []
afterEach(async () => {
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
  await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })))
})

it('recompiles the identical factory spec through mutation replay and preserves changed-input refusal', async () => {
  vi.stubEnv('ORCA_AGENT_SESSION_ID', '')
  const cwd = await mkdtemp(join(tmpdir(), 'orca-factory-retry-'))
  roots.push(cwd)
  await initializeFactory(cwd)
  await writeFile(join(cwd, 'task.md'), 'Preserve the exported data.')
  const original = await readFactoryBrief(cwd, 'feature', 'Preserve the exported data.')
  const sourcePath = await realpath(join(cwd, '.orca/factory/workflows/feature.json'))
  const client = new RuntimeClient('/tmp/orca-unused', 1_000, null, null)
  const rpc = vi.spyOn(client, 'call').mockResolvedValue({
    id: 'reply',
    ok: true,
    _meta: { runtimeId: 'rt_factory' },
    result: {
      dispatchId: 'ctx_factory',
      taskId: 'task_factory',
      state: 'ready',
      keepOpenByDefault: false
    }
  })
  const mutation = vi.spyOn(mutations, 'callOrchestrationMutation')
  const stderr = vi.spyOn(process.stderr, 'write').mockImplementation(() => true)
  vi.spyOn(console, 'log').mockImplementation(() => {})
  const flags = new Map<string, string | boolean>([
    ['factory-workflow', 'feature'],
    ['spec-file', 'task.md'],
    ['agent', 'claude'],
    ['from', 'term_coord'],
    ['on', 'remote-host'],
    ['worktree', 'new-child'],
    ['repo', 'id:remote-repo'],
    ['full', true]
  ])
  const start = () =>
    ORCHESTRATION_WORKER_LAUNCH_HANDLER['orchestration worker-start']({
      flags,
      client,
      cwd,
      json: true
    })
  await start()
  flags.set('retry-request', '11111111-2222-3333-4444-555555555555')
  await start()
  expect(mutation.mock.calls[0]?.[3]).toMatchObject({
    spec: original,
    on: 'remote-host',
    worktree: 'new-child',
    repo: 'id:remote-repo'
  })
  expect(mutation.mock.calls[1]?.[3]).toEqual(mutation.mock.calls[0]?.[3])
  expect(rpc.mock.calls[1]?.[2]?.orchestrationRequestId).toBe(
    '11111111-2222-3333-4444-555555555555'
  )
  expect(stderr.mock.calls.map(([text]) => String(text)).join('')).toContain(
    `Factory workflow source (caller filesystem): ${sourcePath}`
  )
  expect(original).toContain(
    `Resolved recipe source on caller filesystem: ${JSON.stringify(sourcePath)}`
  )

  await writeFile(join(cwd, '.orca/factory/roles/builder.md'), 'Changed role instructions.')
  rpc.mockRejectedValueOnce(new RuntimeClientError('request_mismatch', 'Request input changed.'))
  await expect(start()).rejects.toMatchObject({ code: 'request_mismatch' })
  expect(mutation.mock.calls[2]?.[3]).not.toEqual(mutation.mock.calls[0]?.[3])
  expect(rpc.mock.calls[2]?.[2]?.orchestrationRequestId).toBe(
    '11111111-2222-3333-4444-555555555555'
  )
})

it('captures the wake note before attempting to load a missing spec file', async () => {
  vi.stubEnv('ORCA_AGENT_SESSION_ID', 'session_factory')
  const cwd = await mkdtemp(join(tmpdir(), 'orca-factory-wake-'))
  roots.push(cwd)
  const client = new RuntimeClient('/tmp/orca-unused', 1_000, null, null)
  const rpc = vi
    .spyOn(client, 'call')
    .mockResolvedValue({
      id: 'wake',
      ok: true,
      result: { place: null },
      _meta: { runtimeId: 'rt_factory' }
    })
  await expect(
    ORCHESTRATION_WORKER_LAUNCH_HANDLER['orchestration worker-start']({
      cwd,
      client,
      json: true,
      flags: new Map([
        ['factory-workflow', 'feature'],
        ['spec-file', 'missing.md']
      ])
    })
  ).rejects.toThrow('Could not read')
  expect(rpc.mock.calls.map(([method]) => method)).toEqual(['connector.wakeReplyPlace'])
})
