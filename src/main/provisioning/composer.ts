import { stringify } from 'yaml'
import type { RecipeMeta, RecipeOptionValue, RecipeSelection } from '@shared/types'
import { t } from '../app/locale'
import { RecipeValues, type AnsibleTask, type Recipe } from './recipe'
import { recipes } from './recipes'

/** Cegah template Jinja disisipkan lewat isian pengguna. */
const JINJA = /\{[{%#]/

export const PLAYBOOK_HEADER =
  '# Dibuat oleh Seasible.\n# Ditujukan untuk server Ubuntu atau Debian.\n'

export function findRecipe(id: string): Recipe {
  const recipe = recipes.find((r) => r.meta.id === id)
  if (!recipe) throw new Error(`Resep "${id}" tidak dikenal.`)
  return recipe
}

function resolveValues(meta: RecipeMeta, input: Record<string, RecipeOptionValue>): RecipeValues {
  const values: Record<string, RecipeOptionValue> = {}

  for (const option of meta.options) {
    const raw = input[option.key] ?? option.default
    const where = `${t(meta.label)}: ${t(option.label)}`

    if (option.type === 'boolean') {
      values[option.key] = raw === true
      continue
    }

    const text = String(raw).trim()
    if (JINJA.test(text))
      throw new Error(t('{field} tidak boleh berisi {{, {% atau {#.', { field: where }))

    if (option.type === 'select' && !option.choices?.some((c) => c.value === text)) {
      throw new Error(
        t('{field}: pilihan "{value}" tidak tersedia.', { field: where, value: text })
      )
    }
    if (option.pattern && !new RegExp(option.pattern).test(text)) {
      throw new Error(
        `${t('{field} tidak valid.', { field: where })} ${t(option.patternMessage ?? '')}`.trim()
      )
    }
    values[option.key] = text
  }

  return new RecipeValues(values)
}

/**
 * Hasilkan task untuk satu resep. Nama setiap task diberi awalan `prefix`
 * (default: label resep) supaya output Ansible mudah dibaca dan dilacak.
 */
export function buildRecipeTasks(
  recipeId: string,
  options: Record<string, RecipeOptionValue>,
  prefix?: string
): { tasks: AnsibleTask[]; needsFacts: boolean } {
  const recipe = findRecipe(recipeId)
  const label = prefix ?? recipe.meta.label
  const tasks = recipe
    .tasks(resolveValues(recipe.meta, options ?? {}))
    .map((task) => withPrefix(task, label))
  return { tasks, needsFacts: Boolean(recipe.needsFacts) }
}

/** Beri awalan `label |` pada nama task, termasuk task di dalam block, rescue, dan always. */
function withPrefix(task: AnsibleTask, label: string): AnsibleTask {
  const result: AnsibleTask = { ...task, name: `${label} | ${task.name}` }
  for (const section of ['block', 'rescue', 'always'] as const) {
    const inner = task[section]
    if (Array.isArray(inner))
      result[section] = (inner as AnsibleTask[]).map((t) => withPrefix(t, label))
  }
  return result
}

export function renderPlaybook(plays: unknown[]): string {
  return PLAYBOOK_HEADER + stringify(plays, { lineWidth: 0 })
}

/** Ubah pilihan resep menjadi satu playbook Ansible (YAML). Urutan mengikuti katalog. */
export function composePlaybook(selections: RecipeSelection[]): string {
  if (selections.length === 0) throw new Error(t('Pilih minimal satu paket.'))
  for (const s of selections) findRecipe(s.recipeId)

  const chosen = recipes.filter((r) => selections.some((s) => s.recipeId === r.meta.id))
  const built = chosen.map((recipe) =>
    buildRecipeTasks(recipe.meta.id, selections.find((s) => s.recipeId === recipe.meta.id)!.options)
  )

  return renderPlaybook([
    {
      name: `Provisioning: ${chosen.map((r) => r.meta.label).join(', ')}`,
      hosts: 'all',
      become: true,
      gather_facts: built.some((b) => b.needsFacts),
      tasks: built.flatMap((b) => b.tasks)
    }
  ])
}

export function recipeCatalog(): RecipeMeta[] {
  return recipes.map((recipe) => recipe.meta)
}
