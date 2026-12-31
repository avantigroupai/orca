import { lstat, mkdir, open, readdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import {
  FACTORY_ID,
  factoryManifestSchema,
  workflowRecipeSchema,
  type FactoryRecipe
} from '../../shared/orchestration/factory/workflow-recipe'
import { RuntimeClientError } from '../runtime/connection/types'
import { FACTORY_TEMPLATE } from './factory-template'

const MAX_FILE_BYTES = 64 * 1024
const MAX_ROLES = 50
const MAX_WORKFLOWS = 50
export const FACTORY_DIRECTORY = '.orca/factory'

function invalid(message: string): never {
  throw new RuntimeClientError('invalid_argument', message)
}

async function directory(path: string, create = false): Promise<void> {
  if (create) {
    await mkdir(path).catch((error: NodeJS.ErrnoException) => {
      if (error.code !== 'EEXIST') {
        throw error
      }
    })
  }
  const stat = await lstat(path)
  if (!stat.isDirectory() || stat.isSymbolicLink()) {
    invalid(`Expected a directory, not a link: ${path}`)
  }
}

async function factoryRoot(cwd: string, create = false): Promise<string> {
  await directory(join(cwd, '.orca'), create)
  const root = join(cwd, '.orca', 'factory')
  await directory(root, create)
  return root
}

async function readText(path: string): Promise<string> {
  const stat = await lstat(path)
  if (!stat.isFile() || stat.isSymbolicLink()) {
    invalid(`Expected a regular file, not a link: ${path}`)
  }
  if (stat.size > MAX_FILE_BYTES) {
    invalid(`Factory file exceeds 64 KiB: ${path}`)
  }
  const file = await open(path, 'r')
  try {
    const bytes = Buffer.alloc(MAX_FILE_BYTES + 1)
    const { bytesRead } = await file.read(bytes, 0, bytes.length, 0)
    if (bytesRead > MAX_FILE_BYTES) {
      invalid(`Factory file exceeds 64 KiB: ${path}`)
    }
    return bytes.subarray(0, bytesRead).toString('utf8')
  } finally {
    await file.close()
  }
}

function parseJson(text: string, path: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    return invalid(`Invalid JSON in ${path}.`)
  }
}

export async function initializeFactory(
  cwd: string
): Promise<{ created: string[]; preserved: string[] }> {
  const root = await factoryRoot(cwd, true)
  await directory(join(root, 'roles'), true)
  await directory(join(root, 'workflows'), true)
  const created: string[] = []
  const preserved: string[] = []
  for (const [relative, text] of Object.entries(FACTORY_TEMPLATE)) {
    try {
      await writeFile(join(root, relative), text, { flag: 'wx' })
      created.push(`${FACTORY_DIRECTORY}/${relative}`)
    } catch (error) {
      if (!(error instanceof Error && 'code' in error && error.code === 'EEXIST')) {
        throw error
      }
      preserved.push(`${FACTORY_DIRECTORY}/${relative}`)
    }
  }
  return { created, preserved }
}

export async function loadFactoryRecipe(cwd: string, workflowId: string): Promise<FactoryRecipe> {
  if (!FACTORY_ID.test(workflowId)) {
    invalid('Workflow must be an id such as feature or security-review.')
  }
  const root = await factoryRoot(cwd)
  await directory(join(root, 'roles'))
  await directory(join(root, 'workflows'))
  const manifestPath = join(root, 'factory.json')
  const manifest = factoryManifestSchema.safeParse(
    parseJson(await readText(manifestPath), manifestPath)
  )
  if (!manifest.success) {
    invalid(`${manifestPath}: ${manifest.error.message}`)
  }
  const path = join(root, 'workflows', `${workflowId}.json`)
  const parsed = workflowRecipeSchema.safeParse(parseJson(await readText(path), path))
  if (!parsed.success) {
    invalid(`${path}: ${parsed.error.message}`)
  }
  const roleIds = [...new Set(parsed.data.steps.map((step) => step.role))].filter(
    (role) => role !== 'person'
  )
  if (roleIds.length > MAX_ROLES) {
    invalid('A workflow may reference at most 50 roles.')
  }
  const roles: Record<string, string> = {}
  for (const role of roleIds) {
    const body = await readText(join(root, 'roles', `${role}.md`))
    if (!body.trim()) {
      invalid(`Role ${role} is empty.`)
    }
    roles[role] = body
  }
  return { name: manifest.data.name, workflowId, workflow: parsed.data, roles }
}

export async function checkFactory(cwd: string): Promise<FactoryRecipe[]> {
  const root = await factoryRoot(cwd)
  await directory(join(root, 'workflows'))
  const entries = await readdir(join(root, 'workflows'))
  const workflows = entries.filter((name) => name.endsWith('.json')).sort()
  if (workflows.length === 0 || workflows.length > MAX_WORKFLOWS) {
    invalid('A factory needs between 1 and 50 workflows.')
  }
  const recipes: FactoryRecipe[] = []
  for (const name of workflows) {
    recipes.push(await loadFactoryRecipe(cwd, name.slice(0, -5)))
  }
  return recipes
}
