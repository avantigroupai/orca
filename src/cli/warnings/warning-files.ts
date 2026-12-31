import { lstat, mkdir, open, writeFile } from 'node:fs/promises'
import { relative, resolve, sep } from 'node:path'
import {
  WORKFLOW_WARNING_EXAMPLE,
  WorkflowWarningError,
  parseWorkflowWarningDocument,
  type WorkflowWarningDocument
} from '../../shared/orchestration/warnings/workflow-warning-thresholds'

const MAX_FILE_BYTES = 64 * 1024
export const DEFAULT_WARNING_FILE = '.orca/workflow-warnings.json'

export function warningFilePath(cwd: string, requested?: string): string {
  const relativePath = requested ?? DEFAULT_WARNING_FILE
  if (relativePath.trim() === '') {
    throw new WorkflowWarningError('The warning file path is empty.')
  }
  if (relativePath.startsWith('/') || /^[A-Za-z]:[\\/]/.test(relativePath)) {
    throw new WorkflowWarningError('The warning file must be a path inside the current directory.')
  }
  const root = resolve(cwd)
  const full = resolve(root, relativePath)
  const fromRoot = relative(root, full)
  if (fromRoot === '' || fromRoot.startsWith('..') || fromRoot.split(sep).includes('..')) {
    throw new WorkflowWarningError('The warning file must stay inside the current directory.')
  }
  return full
}

export function displayWarningFile(cwd: string, full: string): string {
  return relative(resolve(cwd), full).split(sep).join('/')
}

async function assertRegularFile(path: string): Promise<void> {
  const stat = await lstat(path).catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT') {
      throw new WorkflowWarningError(`No warning file at ${path}. Run orca warnings init.`)
    }
    throw error
  })
  if (stat.isSymbolicLink() || !stat.isFile()) {
    throw new WorkflowWarningError(`Expected a regular file, not a link: ${path}`)
  }
  if (stat.size > MAX_FILE_BYTES) {
    throw new WorkflowWarningError(`Warning file exceeds 64 KiB: ${path}`)
  }
}

export async function readWarningDocument(
  cwd: string,
  requested?: string
): Promise<{ document: WorkflowWarningDocument; path: string }> {
  const path = warningFilePath(cwd, requested)
  await assertRegularFile(path)
  const file = await open(path, 'r')
  try {
    const bytes = Buffer.alloc(MAX_FILE_BYTES + 1)
    const { bytesRead } = await file.read(bytes, 0, bytes.length, 0)
    if (bytesRead > MAX_FILE_BYTES) {
      throw new WorkflowWarningError(`Warning file exceeds 64 KiB: ${path}`)
    }
    const text = bytes.subarray(0, bytesRead).toString('utf8')
    let parsed: unknown
    try {
      parsed = JSON.parse(text)
    } catch {
      throw new WorkflowWarningError(`Invalid JSON in ${path}.`)
    }
    return { document: parseWorkflowWarningDocument(parsed), path }
  } finally {
    await file.close()
  }
}

export async function initializeWarningFile(
  cwd: string
): Promise<{ path: string; created: boolean }> {
  const orcaDir = resolve(cwd, '.orca')
  const existing = await lstat(orcaDir).catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT') {
      return null
    }
    throw error
  })
  if (existing?.isSymbolicLink()) {
    throw new WorkflowWarningError(`Expected a directory, not a link: ${orcaDir}`)
  }
  if (!existing) {
    await mkdir(orcaDir)
  } else if (!existing.isDirectory()) {
    throw new WorkflowWarningError(`Expected a directory, not a link: ${orcaDir}`)
  }
  const path = warningFilePath(cwd)
  try {
    await writeFile(path, `${JSON.stringify(WORKFLOW_WARNING_EXAMPLE, null, 2)}\n`, { flag: 'wx' })
    return { path, created: true }
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'EEXIST') {
      return { path, created: false }
    }
    throw error
  }
}
