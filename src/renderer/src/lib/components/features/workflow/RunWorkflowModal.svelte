<script lang="ts">
  import { untrack } from 'svelte'
  import { withTarget } from '@shared/workflow-layout'
  import { t } from '../../../i18n/index.svelte'
  import { inventory } from '../../../stores/inventory.svelte'
  import { workflows, type WorkflowChain } from '../../../stores/workflows.svelte'
  import { targetHosts } from '../../../utils/host-target'
  import { Alert, Button, Checkbox, Modal, Switch } from '../../ui'
  import ServerPicker from '../inventory/ServerPicker.svelte'
  import ServerSelect from '../inventory/ServerSelect.svelte'

  interface Props {
    open?: boolean
    /** ID node Server ke pola host yang dipilih. */
    onrun: (limits: Record<string, string>) => void
    /** Pengguna ingin melengkapi langkah ini dulu. */
    onfix: (stepId: string) => void
  }

  let { open = $bindable(false), onrun, onfix }: Props = $props()

  /** Alur yang dicentang; hanya dipakai bila workflow punya lebih dari satu alur. */
  let picked = $state<string[]>([])
  let limits = $state<Record<string, string>>({})

  const chains = $derived(workflows.chains)
  const single = $derived(chains.length === 1 ? chains[0] : null)

  /** Server awal: yang tersimpan, yang dipakai terakhir, atau satu-satunya server yang ada. */
  function initialLimit(chain: WorkflowChain): string {
    const only = inventory.activeHosts.length === 1 ? inventory.activeHosts[0].name : ''
    return chain.limit || workflows.runLimits[chain.id] || only
  }

  $effect.pre(() => {
    if (!open) return
    // Hanya saat dibuka: data yang disegarkan di belakang tidak boleh menghapus pilihan.
    untrack(() => {
      limits = Object.fromEntries(chains.map((c) => [c.id, initialLimit(c)]))
      picked = single ? [single.id] : workflows.chainsOfSelection()
    })
  })

  const chosen = $derived(chains.filter((c) => picked.includes(c.id)))
  const hosts = $derived(
    new Set(chosen.flatMap((c) => targetHosts(limits[c.id] ?? '').map((h) => h.id)))
  )
  const everyServer = $derived(
    inventory.activeHosts.length > 1 && hosts.size === inventory.activeHosts.length
  )
  const problemOf = (chain: WorkflowChain): WorkflowChain['steps'][number] | undefined =>
    chain.steps.find((s) => workflows.problems[s.id])
  const ready = $derived(
    chosen.length > 0 &&
      chosen.every((c) => targetHosts(limits[c.id] ?? '').length > 0 && !problemOf(c))
  )

  const stepsText = (chain: WorkflowChain): string =>
    t('{n} langkah: {steps}', {
      n: chain.steps.length,
      steps: chain.steps.map((s) => t(s.data.label)).join(' → ')
    })

  /** Nama alur mengikuti server yang sedang dipilih di sini, bukan yang tersimpan. */
  const titleOf = ({ id, label, limit }: WorkflowChain): string =>
    t(withTarget({ kind: 'target', label, limit }, limits[id] ?? '').label)

  function toggle(id: string, on: boolean): void {
    picked = on ? [...picked.filter((p) => p !== id), id] : picked.filter((p) => p !== id)
  }

  function submit(): void {
    if (!ready) return
    onrun(Object.fromEntries(chosen.map((c) => [c.id, limits[c.id]])))
    open = false
  }
</script>

<Modal
  bind:open
  title={t('Jalankan di server mana?')}
  description={single
    ? `${workflows.name} · ${stepsText(single)}`
    : t('"{name}" punya {n} alur. Centang yang mau dijalankan, lalu pilih servernya.', {
        name: workflows.name,
        n: chains.length
      })}
>
  <div class="flex flex-col gap-4">
    {#if single}
      <div class="max-h-72 overflow-y-auto rounded-lg border border-border p-3.5">
        <ServerPicker bind:value={() => limits[single.id] ?? '', (v) => (limits[single.id] = v)} />
      </div>
    {:else}
      <div class="-mb-1 flex items-center justify-between px-3">
        <Checkbox
          bind:checked={
            () => chosen.length === chains.length,
            (value) => (picked = value ? chains.map((c) => c.id) : [])
          }
          indeterminate={chosen.length > 0 && chosen.length < chains.length}
          label={t('Pilih semua')}
        />
        <span class="text-xs text-zinc-500">{t('{n} dipilih', { n: chosen.length })}</span>
      </div>
      <ul class="flex flex-col gap-2">
        {#each chains as chain (chain.id)}
          {@const on = picked.includes(chain.id)}
          {@const problem = problemOf(chain)}
          <li
            class={[
              'flex flex-col gap-2.5 rounded-lg border px-3 py-2.5 transition-colors',
              on ? 'border-primary-500/50 bg-primary-500/[0.06]' : 'border-border'
            ]}
          >
            <Checkbox
              checked={on}
              onchange={(value) => toggle(chain.id, value)}
              label={titleOf(chain)}
              description={stepsText(chain)}
            />
            {#if on}
              <div class="flex flex-col gap-2 pl-6.5">
                <ServerSelect
                  placeholder={t('Pilih server')}
                  invalid={!targetHosts(limits[chain.id] ?? '').length}
                  bind:value={() => limits[chain.id] ?? '', (v) => (limits[chain.id] = v)}
                />
                {#if problem}
                  <Alert tone="warning">
                    {workflows.problems[problem.id]}
                    {#snippet action()}
                      <Button
                        size="sm"
                        onclick={() => {
                          open = false
                          onfix(problem.id)
                        }}
                      >
                        {t('Lengkapi')}
                      </Button>
                    {/snippet}
                  </Alert>
                {/if}
              </div>
            {/if}
          </li>
        {/each}
      </ul>
    {/if}

    {#if workflows.orphans.length}
      <Alert tone="warning">
        {t('Tidak ikut dijalankan karena belum tersambung: {steps}', {
          steps: workflows.orphans.map((s) => t(s.data.label)).join(', ')
        })}
      </Alert>
    {/if}

    {#if everyServer}
      <Alert tone="warning">
        {t('Ini akan berjalan di semua server aktif ({n}).', { n: hosts.size })}
      </Alert>
    {/if}

    <Switch
      label={t('Simulasi dulu (check mode)')}
      description={t('Hanya melihat apa yang akan berubah. Server tidak diubah.')}
      bind:checked={workflows.checkMode}
    />
  </div>
  {#snippet footer()}
    <Button variant="ghost" onclick={() => (open = false)}>{t('Batal')}</Button>
    <Button variant="primary" icon="play" disabled={!ready} onclick={submit}>
      {#if !chosen.length}
        {t('Pilih alur dulu')}
      {:else if !hosts.size}
        {t('Pilih server dulu')}
      {:else if workflows.checkMode}
        {t('Simulasikan di {n} server', { n: hosts.size })}
      {:else}
        {t('Jalankan di {n} server', { n: hosts.size })}
      {/if}
    </Button>
  {/snippet}
</Modal>
