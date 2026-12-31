import { mkdir, mkdtemp, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import {
  workflowRecipeSchema,
  type WorkflowRecipe
} from '../../shared/orchestration/factory/workflow-recipe'
import { checkFactory, initializeFactory, loadFactoryRecipe } from './factory-files'
import { readFactoryBrief } from './factory-brief'

const roots: string[] = []
async function workspace(): Promise<string> {
  const cwd = await mkdtemp(join(tmpdir(), 'orca-factory-'))
  roots.push(cwd)
  return cwd
}
afterEach(async () => {
  await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })))
})

describe('repository factory persistence and compilation', () => {
  it('bootstraps a folder without Git and preserves edited instructions on repeated initialization', async () => {
    const cwd = await workspace()
    await writeFile(join(cwd, 'AGENTS.md'), 'Existing repository instructions\n')
    expect((await initializeFactory(cwd)).created).toHaveLength(5)
    const role = join(cwd, '.orca', 'factory', 'roles', 'builder.md')
    await writeFile(role, '# Custom builder\nKeep existing application behavior.\n')
    const repeated = await initializeFactory(cwd)
    expect(repeated.created).toEqual([])
    expect(repeated.preserved).toHaveLength(5)
    expect(await readFile(role, 'utf8')).toBe(
      '# Custom builder\nKeep existing application behavior.\n'
    )
    expect(await readFile(join(cwd, 'AGENTS.md'), 'utf8')).toBe(
      'Existing repository instructions\n'
    )
    const recipes = await checkFactory(cwd)
    expect(recipes.map((recipe) => recipe.workflowId)).toEqual(['feature'])
    expect(recipes[0].workflow.steps[1].next).toEqual([
      { to: 'build', when: 'actionable findings remain' },
      { to: 'human-gate', when: 'the review is clean' }
    ])
    const brief = await readFactoryBrief(cwd, 'feature', 'Add CSV export. Preserve Unicode values.')
    expect(brief).toContain('Add CSV export. Preserve Unicode values.')
    expect(brief).toContain('# Custom builder\nKeep existing application behavior.')
    expect(brief).toContain('Next: build, when actionable findings remain')
    expect(brief).toContain('Ask the person: Is this change ready to finish?')
    expect(brief).toContain('Never resolve your own approval request.')
    expect(brief).toContain(
      JSON.stringify(await realpath(join(cwd, '.orca/factory/workflows/feature.json')))
    )
    expect(brief.indexOf('BEGIN ORCA COORDINATION POLICY')).toBeGreaterThan(
      brief.indexOf('### human-gate (person)')
    )
    expect(brief.endsWith('END ORCA COORDINATION POLICY')).toBe(true)
  })

  it('rejects malformed versions, missing roles, empty roles, and nonblank task omissions', async () => {
    const cwd = await workspace()
    await initializeFactory(cwd)
    await expect(readFactoryBrief(cwd, 'feature', '  ')).rejects.toThrow('nonblank')
    const role = join(cwd, '.orca', 'factory', 'roles', 'reviewer.md')
    await rm(role)
    await expect(loadFactoryRecipe(cwd, 'feature')).rejects.toThrow()
    await writeFile(role, ' \n')
    await expect(loadFactoryRecipe(cwd, 'feature')).rejects.toThrow('empty')
    await writeFile(join(cwd, '.orca', 'factory', 'factory.json'), '{"version":2,"name":"Future"}')
    await expect(checkFactory(cwd)).rejects.toThrow('factory.json')
  })

  it('refuses path traversal and oversized role files', async () => {
    const cwd = await workspace()
    await initializeFactory(cwd)
    await expect(loadFactoryRecipe(cwd, '../feature')).rejects.toThrow('Workflow must be an id')
    await expect(loadFactoryRecipe(cwd, 'aux')).rejects.toThrow('Workflow must be an id')
    await writeFile(join(cwd, '.orca', 'factory', 'roles', 'builder.md'), 'x'.repeat(65_537))
    await expect(loadFactoryRecipe(cwd, 'feature')).rejects.toThrow('exceeds 64 KiB')
  })

  it.skipIf(process.platform === 'win32')(
    'refuses linked factory directories and role pages without modifying their targets',
    async () => {
      const cwd = await workspace()
      const outside = await workspace()
      await symlink(outside, join(cwd, '.orca'))
      await expect(initializeFactory(cwd)).rejects.toThrow('not a link')
      await rm(join(cwd, '.orca'))
      await initializeFactory(cwd)
      const role = join(cwd, '.orca', 'factory', 'roles', 'builder.md')
      const target = join(outside, 'private.md')
      await writeFile(target, 'outside instructions')
      await rm(role)
      await symlink(target, role)
      await expect(loadFactoryRecipe(cwd, 'feature')).rejects.toThrow('not a link')
      await expect(initializeFactory(cwd)).rejects.toThrow('not a link')
      expect(await readFile(target, 'utf8')).toBe('outside instructions')
    }
  )
})

it('refuses to preserve a directory in place of a factory file', async () => {
  const cwd = await workspace()
  await initializeFactory(cwd)
  const role = join(cwd, '.orca/factory/roles/builder.md')
  await rm(role)
  await mkdir(role)
  await expect(initializeFactory(cwd)).rejects.toThrow('Expected a regular file')
})

it('checks the combined prompt budget even when individual files fit', async () => {
  const cwd = await workspace()
  await initializeFactory(cwd)
  const steps: WorkflowRecipe['steps'] = []
  for (let index = 0; index < 20; index++) {
    await writeFile(join(cwd, `.orca/factory/roles/role-${index}.md`), 'x'.repeat(62_000))
    steps.push({
      id: `step-${index}`,
      role: `role-${index}`,
      instructions: 'Do the work',
      next: [{ to: index === 19 ? 'end' : `step-${index + 1}` }]
    })
  }
  await writeFile(
    join(cwd, '.orca/factory/workflows/feature.json'),
    JSON.stringify({ version: 1, name: 'Large recipe', start: 'step-0', steps })
  )
  await expect(checkFactory(cwd)).rejects.toThrow('exceeds the worker-start prompt budget')
  await expect(readFactoryBrief(cwd, 'feature', 'Task')).rejects.toThrow(
    'exceeds the worker-start prompt budget'
  )
})

describe('workflow graph validation', () => {
  const step = (id: string, to: string, extra = {}) => ({
    id,
    role: 'builder',
    instructions: 'Do the work',
    next: [{ to }],
    ...extra
  })
  const recipe = (steps: unknown[], start = 'build') => ({
    version: 1,
    name: 'Change',
    start,
    steps
  })

  it('accepts conditional repair cycles with a reachable exit and person gate', () => {
    const result = workflowRecipeSchema.safeParse(
      recipe([
        step('build', 'review'),
        step('review', 'end', {
          next: [
            { to: 'build', when: 'findings remain' },
            { to: 'gate', when: 'clean' }
          ]
        }),
        step('gate', 'end', {
          role: 'person',
          asks: 'Accept the result?',
          next: [{ to: 'end', when: 'the person accepts' }]
        })
      ])
    )
    expect(result.success).toBe(true)
  })

  it.each([
    ['duplicate ids', recipe([step('build', 'end'), step('build', 'end')])],
    ['reserved end id', recipe([step('end', 'end')], 'end')],
    ['unknown start', recipe([step('build', 'end')], 'missing')],
    ['dangling target', recipe([step('build', 'missing')])],
    ['unreachable step', recipe([step('build', 'end'), step('unused', 'end')])],
    ['cycle without exit', recipe([step('build', 'review'), step('review', 'build')])],
    ['unguarded person', recipe([step('build', 'end', { role: 'person' })])],
    ['agent asks for approval', recipe([step('build', 'end', { asks: 'Accept?' })])],
    [
      'unconditional person exit',
      recipe([step('build', 'end', { role: 'person', asks: 'Accept?' })])
    ],
    [
      'ambiguous unconditional branch',
      recipe([step('build', 'end', { next: [{ to: 'build' }, { to: 'end', when: 'clean' }] })])
    ],
    ['unknown field', { ...recipe([step('build', 'end')]), budget: 15 }],
    ['path in role', recipe([step('build', 'end', { role: '../private' })])],
    ['Windows device role name', recipe([step('build', 'end', { role: 'aux' })])]
  ])('rejects %s', (_label, value) => {
    expect(workflowRecipeSchema.safeParse(value).success).toBe(false)
  })
})
