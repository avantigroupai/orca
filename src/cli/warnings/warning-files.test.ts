import { mkdir, mkdtemp, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { rejectRemoteSelectionFlags } from '../dispatch/remote-selection-flag-rejection'
import { RuntimeClientError } from '../runtime/connection/types'
import { buildWarningStatus } from './warning-handlers'
import { initializeWarningFile, readWarningDocument, warningFilePath } from './warning-files'

async function workspace(): Promise<string> {
  return mkdtemp(join(tmpdir(), 'orca-warnings-'))
}

describe('workflow warning files', () => {
  it('creates the example once and preserves an existing file', async () => {
    const cwd = await workspace()
    const created = await initializeWarningFile(cwd)
    expect(created.created).toBe(true)
    const again = await initializeWarningFile(cwd)
    expect(again.created).toBe(false)
    const loaded = await readWarningDocument(cwd)
    expect(loaded.document.workflows?.review?.warnCostUsd).toBe(8)
  })

  it('rejects links, traversal, absolute paths, invalid JSON, and oversized files', async () => {
    const cwd = await workspace()
    await expect(
      Promise.resolve().then(() => warningFilePath(cwd, '../secret.json'))
    ).rejects.toThrow(/inside the current directory/)
    await expect(
      Promise.resolve().then(() => warningFilePath(cwd, '/tmp/warnings.json'))
    ).rejects.toThrow(/inside the current directory/)
    await mkdir(join(cwd, '.orca'))
    const target = join(cwd, '.orca', 'real.json')
    await writeFile(target, '{"version":1}\n')
    await symlink(target, join(cwd, '.orca', 'workflow-warnings.json'))
    await expect(readWarningDocument(cwd)).rejects.toThrow(/not a link/)
    await writeFile(join(cwd, 'broken.json'), '{', 'utf8')
    await expect(readWarningDocument(cwd, 'broken.json')).rejects.toThrow(/Invalid JSON/)
    await writeFile(join(cwd, 'huge.json'), `{"pad":"${'x'.repeat(70_000)}"}`)
    await expect(readWarningDocument(cwd, 'huge.json')).rejects.toThrow(/64 KiB/)
  })

  it('reports a crossed limit without a stop flag, and remote selectors are refused', async () => {
    const cwd = await workspace()
    await initializeWarningFile(cwd)
    const report = await buildWarningStatus(
      cwd,
      new Map<string, string | boolean>([
        ['workflow', 'review'],
        ['elapsed-ms', String(50 * 60_000)],
        ['cost-usd', '9.10'],
        ['tokens', '410000']
      ])
    )
    expect(report.text).toContain('Workflow warnings: warning')
    expect(report.text).toContain('do not stop it')
    expect(report.value).toMatchObject({ state: 'warning', stopsRun: false })
    expect(() =>
      rejectRemoteSelectionFlags(
        new Map<string, string | boolean>([['environment', 'remote']]),
        'warning files. Run the CLI on the host containing the workspace.'
      )
    ).toThrow(RuntimeClientError)
  })
})
