<script lang="ts">
  import { t } from '../lib/i18n/index.svelte'
  import { onMount } from 'svelte'
  import type { RecipeCategory } from '@shared/types'
  import Page from '../lib/components/layout/Page.svelte'
  import ProvisionPanel from '../lib/components/features/provisioning/ProvisionPanel.svelte'
  import RecipeRow from '../lib/components/features/provisioning/RecipeRow.svelte'
  import { Card, EmptyState, Input, Select } from '../lib/components/ui'
  import { inventory } from '../lib/stores/inventory.svelte'
  import { provisioning } from '../lib/stores/provisioning.svelte'
  import { providePageContext } from '../lib/stores/page-context.svelte'
  import { attempt } from '../lib/utils/action'
  import { CATEGORY_LABELS, CATEGORY_ORDER } from '../lib/utils/recipe-visuals'

  /** Kategori di halaman ini; "actions" hanya untuk canvas Workflow. */
  const CATEGORIES: RecipeCategory[] = CATEGORY_ORDER.filter((c) => c !== 'actions')

  let query = $state('')
  let category = $state<RecipeCategory | 'all' | 'selected'>('all')

  providePageContext('provisioning', () => [
    `Filter katalog: kategori ${category}${query ? `, cari "${query}"` : ''}`
  ])

  const recipes = $derived(provisioning.catalog.filter((r) => r.category !== 'actions'))
  const filtered = $derived.by(() => {
    const q = query.trim().toLowerCase()
    const order = (r: (typeof recipes)[number]): number => CATEGORIES.indexOf(r.category)
    // Dikelompokkan per kategori; urutan di dalam kategori mengikuti katalog.
    const sorted = [...recipes].sort((a, b) => order(a) - order(b))
    return sorted.filter((r) => {
      if (category === 'selected' && !provisioning.isSelected(r.id)) return false
      if (category !== 'all' && category !== 'selected' && r.category !== category) return false
      if (!q) return true
      // Cocok dengan teks yang tampil maupun teks aslinya.
      const text = `${t(r.label)} ${t(r.description)} ${r.label} ${r.description} ${r.id}`
      return text.toLowerCase().includes(q)
    })
  })

  type Filter = RecipeCategory | 'all' | 'selected'
  const categoryOptions = $derived([
    {
      value: 'all' as Filter,
      label: t('Semua kategori'),
      description: t('{n} paket', { n: recipes.length })
    },
    ...CATEGORIES.map((id) => ({ id, n: recipes.filter((r) => r.category === id).length }))
      .filter((c) => c.n > 0)
      .map((c) => ({
        value: c.id as Filter,
        label: t(CATEGORY_LABELS[c.id]),
        description: t('{n} paket', { n: c.n })
      })),
    ...(provisioning.selectedCount
      ? [
          {
            value: 'selected' as Filter,
            label: t('Yang dipilih'),
            description: t('{n} paket', { n: provisioning.selectedCount })
          }
        ]
      : [])
  ])

  // Filter "Yang dipilih" hilang saat pilihan kosong; kembali ke semua.
  $effect(() => {
    if (category === 'selected' && !provisioning.selectedCount) category = 'all'
  })

  onMount(() => {
    void attempt(() => Promise.all([provisioning.load(), inventory.load()]))
  })
</script>

<Page
  title={t('Paket & Firewall')}
  description={t(
    'Pilih paket, atur opsinya, pilih server, lalu pasang. Untuk server Ubuntu atau Debian.'
  )}
>
  <div class="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
    <div class="flex min-w-0 flex-col gap-3">
      <div class="flex gap-2">
        <Input
          icon="search"
          placeholder={t('Cari paket, misalnya nginx, docker, vpn…')}
          aria-label={t('Cari paket')}
          class="flex-1"
          bind:value={query}
        />
        <Select
          aria-label={t('Kategori')}
          options={categoryOptions}
          bind:value={category}
          triggerClass="w-52"
        />
      </div>

      <Card padded={false}>
        {#each filtered as recipe (recipe.id)}
          <RecipeRow {recipe} showCategory={category === 'all' || category === 'selected'} />
        {:else}
          <EmptyState
            compact
            icon="search"
            title={t('Tidak ada paket yang cocok')}
            description={t('Coba kata lain atau pilih kategori Semua.')}
          />
        {/each}
      </Card>
    </div>

    <div class="lg:sticky lg:top-0">
      <ProvisionPanel />
    </div>
  </div>
</Page>
