import type {
  ProvisionRequest,
  RecipeMeta,
  RecipeOptionValue,
  RecipeSelection,
  RunSummary
} from '@shared/types'
import { api } from '../api/client'

type OptionValues = Record<string, RecipeOptionValue>

const defaultsOf = (recipe: RecipeMeta): OptionValues =>
  Object.fromEntries(recipe.options.map((o) => [o.key, o.default]))

/** State katalog provisioning: resep yang dicentang beserta isian opsinya. */
class ProvisioningStore {
  catalog = $state<RecipeMeta[]>([])
  /** Opsi per resep yang dicentang. Resep yang tidak dicentang tidak ada di sini. */
  selected = $state<Record<string, OptionValues>>({})
  limit = $state('')
  checkMode = $state(false)

  selectedCount = $derived(Object.keys(this.selected).length)

  async load(): Promise<void> {
    if (this.catalog.length === 0) this.catalog = await api.provisioning.catalog()
  }

  isSelected(id: string): boolean {
    return id in this.selected
  }

  toggle(recipe: RecipeMeta, on: boolean): void {
    if (on) this.selected[recipe.id] = defaultsOf(recipe)
    else delete this.selected[recipe.id]
  }

  clear(): void {
    this.selected = {}
  }

  preview(): Promise<string> {
    return api.provisioning.preview(this.request())
  }

  run(): Promise<RunSummary> {
    return api.provisioning.run(this.request())
  }

  saveAsPlaybook(name: string): Promise<unknown> {
    return api.provisioning.saveAsPlaybook(this.request(), name)
  }

  private request(): ProvisionRequest {
    const selections: RecipeSelection[] = Object.entries($state.snapshot(this.selected)).map(
      ([recipeId, options]) => ({ recipeId, options })
    )
    return { selections, limit: this.limit, checkMode: this.checkMode }
  }
}

export const provisioning = new ProvisioningStore()
