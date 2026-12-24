import type { RecipeMeta, RecipeOptionValue } from '@shared/types'
import { t } from '../i18n/index.svelte'

/** Isian yang tidak boleh tampil di ringkasan. */
const SECRET = /pass|secret|token|key/i
const MAX_PARTS = 3

/** Isian yang diubah dari bawaannya, misalnya `Domain: contoh.com · Port: 4000`. */
export function stepSummary(
  recipe: RecipeMeta,
  options: Record<string, RecipeOptionValue> = {}
): string {
  const parts: string[] = []
  for (const option of recipe.options) {
    const value = options[option.key] ?? option.default
    if (option.type === 'boolean' || value === option.default || SECRET.test(option.key)) continue
    const text = String(value).trim().split('\n')[0]
    if (!text) continue
    const choice = option.choices?.find((c) => c.value === text)
    parts.push(`${t(option.label)}: ${choice ? t(choice.label) : text}`)
    if (parts.length === MAX_PARTS) break
  }
  return parts.join(' · ') || t(recipe.description)
}
