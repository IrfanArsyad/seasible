<script lang="ts">
  import { inventory } from '../../../stores/inventory.svelte'
  import { provisioning } from '../../../stores/provisioning.svelte'
  import { router } from '../../../stores/router.svelte'
  import { runs } from '../../../stores/runs.svelte'
  import { confirmDialog } from '../../../stores/confirm.svelte'
  import { attempt } from '../../../utils/action'
  import { Badge, Button, Card, Switch } from '../../ui'
  import TargetSelect from '../inventory/TargetSelect.svelte'
  import PlaybookNameModal from '../playbooks/PlaybookNameModal.svelte'
  import YamlPreviewModal from './YamlPreviewModal.svelte'

  let previewYaml = $state<string | null>(null)
  let saveOpen = $state(false)
  let busy = $state<'preview' | 'run' | null>(null)

  const chosen = $derived(provisioning.catalog.filter((r) => provisioning.isSelected(r.id)))
  const targetLabel = $derived(provisioning.limit || `semua host (${inventory.activeHosts.length})`)

  async function preview(): Promise<void> {
    busy = 'preview'
    const yaml = await attempt(() => provisioning.preview())
    busy = null
    if (yaml !== undefined) previewYaml = yaml
  }

  async function run(): Promise<void> {
    const ok = await confirmDialog.ask({
      title: 'Jalankan provisioning?',
      message: `${chosen.length} paket akan dipasang ke ${targetLabel}${provisioning.checkMode ? ' dalam check mode' : ''}.`,
      confirmLabel: 'Jalankan'
    })
    if (!ok) return

    busy = 'run'
    const started = await attempt(() => provisioning.run(), 'Provisioning dimulai.')
    busy = null
    if (started) {
      await runs.load()
      runs.selectedId = started.id
      router.go('runs')
    }
  }

  async function save(name: string): Promise<boolean> {
    const saved = await attempt(
      () => provisioning.saveAsPlaybook(name),
      `Disimpan sebagai ${name}.`
    )
    return saved !== undefined
  }
</script>

<Card title="Ringkasan" class="sticky top-0">
  <div class="flex flex-col gap-4">
    <div>
      <p class="mb-2 text-xs font-medium text-zinc-300">Paket dipilih</p>
      {#if chosen.length === 0}
        <p class="text-xs text-zinc-500">Centang paket di sebelah kiri.</p>
      {:else}
        <div class="flex flex-wrap gap-1.5">
          {#each chosen as recipe (recipe.id)}
            <Badge tone="success">{recipe.label}</Badge>
          {/each}
        </div>
      {/if}
    </div>

    <TargetSelect bind:value={provisioning.limit} />
    <Switch
      label="Check mode"
      description="Simulasi: tampilkan apa yang akan berubah tanpa mengubah server."
      bind:checked={provisioning.checkMode}
    />

    <div class="flex flex-col gap-2 border-t border-border pt-4">
      <Button
        variant="primary"
        icon="play"
        loading={busy === 'run'}
        disabled={chosen.length === 0 || inventory.activeHosts.length === 0}
        onclick={run}
      >
        Pasang sekarang
      </Button>
      <div class="grid grid-cols-2 gap-2">
        <Button
          icon="eye"
          loading={busy === 'preview'}
          disabled={chosen.length === 0}
          onclick={preview}
        >
          Lihat YAML
        </Button>
        <Button icon="save" disabled={chosen.length === 0} onclick={() => (saveOpen = true)}>
          Simpan
        </Button>
      </div>
      {#if chosen.length > 0}
        <Button variant="ghost" size="sm" onclick={() => provisioning.clear()}>
          Kosongkan pilihan
        </Button>
      {/if}
      {#if inventory.activeHosts.length === 0}
        <p class="text-xs text-amber-300">Tambahkan host di Inventory terlebih dahulu.</p>
      {/if}
    </div>
  </div>
</Card>

{#if previewYaml !== null}
  <YamlPreviewModal yaml={previewYaml} onclose={() => (previewYaml = null)} />
{/if}

{#if saveOpen}
  <PlaybookNameModal
    title="Simpan sebagai playbook"
    initialName="provision.yml"
    onsubmit={save}
    onclose={() => (saveOpen = false)}
  />
{/if}
