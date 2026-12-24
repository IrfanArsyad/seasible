<script lang="ts">
  import { ALL_HOSTS, patternTerms } from '@shared/host-pattern'
  import type { ClassValue } from 'svelte/elements'
  import { t } from '../../../i18n/index.svelte'
  import { inventory } from '../../../stores/inventory.svelte'
  import { router } from '../../../stores/router.svelte'
  import { Button, Checkbox, EmptyState, Input, SectionLabel } from '../../ui'

  /**
   * Centang server tujuan: satu, beberapa, per group, atau semua. Nilainya pola Ansible
   * (`web1,web2`, `all`); kosong berarti belum ada yang dipilih.
   */
  interface Props {
    value?: string
    onchange?: (value: string) => void
    class?: ClassValue | null
  }

  let { value = $bindable(''), onchange, class: className }: Props = $props()

  /** Daftar pendek langsung terlihat semua, jadi tidak butuh kotak cari. */
  const SEARCH_FROM = 8

  let query = $state('')

  const terms = $derived(patternTerms(value))
  const all = $derived(terms.includes(ALL_HOSTS))
  const known = $derived(
    new Set([
      ALL_HOSTS,
      ...inventory.groups.map((g) => g.name),
      ...inventory.activeHosts.map((h) => h.name)
    ])
  )
  /** Pola seperti `web*`, atau server yang sudah dihapus atau dinonaktifkan. */
  const custom = $derived(terms.filter((term) => !known.has(term)))
  const pickedGroups = $derived(inventory.groups.filter((g) => terms.includes(g.name)))

  const matches = (text: string): boolean => text.toLowerCase().includes(query.trim().toLowerCase())
  const groups = $derived(
    inventory.groups
      .map((group) => ({
        ...group,
        count: inventory.activeHosts.filter((h) => h.groupIds.includes(group.id)).length
      }))
      .filter((group) => matches(group.name))
  )
  const hosts = $derived(inventory.activeHosts.filter((h) => matches(`${h.name} ${h.address}`)))

  function set(next: string[]): void {
    value = next.join(',')
    onchange?.(value)
  }

  function toggle(term: string, on: boolean): void {
    const rest = terms.filter((x) => x !== term && x !== ALL_HOSTS)
    if (term === ALL_HOSTS) set(on ? [ALL_HOSTS] : [])
    else set(on ? [...rest, term] : rest)
  }
</script>

{#if inventory.activeHosts.length === 0}
  <EmptyState
    compact
    icon="server"
    title={t('Belum ada server')}
    description={t('Tambahkan server di Inventory dulu, lalu pilih di sini.')}
  >
    {#snippet action()}
      <Button size="sm" icon="plus" onclick={() => router.go('inventory')}>
        {t('Buka Inventory')}
      </Button>
    {/snippet}
  </EmptyState>
{:else}
  <div class={['flex flex-col gap-3', className]}>
    {#if inventory.activeHosts.length + inventory.groups.length > SEARCH_FROM}
      <Input
        icon="search"
        placeholder={t('Cari server')}
        aria-label={t('Cari server')}
        bind:value={query}
      />
    {/if}

    {#if custom.length}
      <div class="flex flex-wrap items-center gap-1.5">
        {#each custom as term (term)}
          <span
            class="flex items-center gap-1 rounded-md border border-amber-500/30 bg-amber-500/10 py-0.5 pr-0.5 pl-2 text-xs text-amber-300"
            title={t('Pola khusus, atau server yang sudah dihapus atau dinonaktifkan')}
          >
            {term}
            <Button
              size="icon-sm"
              variant="ghost"
              icon="x"
              class="size-5"
              aria-label={t('Batalkan pilihan {name}', { name: term })}
              onclick={() => toggle(term, false)}
            />
          </span>
        {/each}
      </div>
    {/if}

    {#if !query.trim() && inventory.activeHosts.length > 1}
      <Checkbox
        label={t('Semua server ({n})', { n: inventory.activeHosts.length })}
        checked={all}
        onchange={(on) => toggle(ALL_HOSTS, on)}
      />
    {/if}

    {#if groups.length}
      <div class="flex flex-col gap-2">
        <SectionLabel as="p">{t('Group')}</SectionLabel>
        {#each groups as group (group.id)}
          <Checkbox
            label={group.name}
            description={t('{n} server', { n: group.count })}
            checked={all || terms.includes(group.name)}
            disabled={all}
            onchange={(on) => toggle(group.name, on)}
          />
        {/each}
      </div>
    {/if}

    {#if hosts.length}
      <div class="flex flex-col gap-2">
        <SectionLabel as="p">{t('Server')}</SectionLabel>
        {#each hosts as host (host.id)}
          {@const via = pickedGroups.find((g) => host.groupIds.includes(g.id))}
          <Checkbox
            label={host.name}
            description={via && !all
              ? t('{address} · lewat group {group}', { address: host.address, group: via.name })
              : host.address}
            checked={all || Boolean(via) || terms.includes(host.name)}
            disabled={all || Boolean(via)}
            onchange={(on) => toggle(host.name, on)}
          />
        {/each}
      </div>
    {/if}

    {#if !groups.length && !hosts.length}
      <p class="py-3 text-center text-xs text-zinc-500">{t('Tidak ada yang cocok.')}</p>
    {/if}
  </div>
{/if}
