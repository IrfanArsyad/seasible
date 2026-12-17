<script lang="ts">
  import { onMount } from 'svelte'
  import { playbooks } from '../../../stores/playbooks.svelte'
  import { runs } from '../../../stores/runs.svelte'
  import { attempt } from '../../../utils/action'
  import { Button, Card, Input, Select, Switch } from '../../ui'
  import TargetSelect from '../inventory/TargetSelect.svelte'

  let starting = $state(false)

  const playbookOptions = $derived(playbooks.items.map((p) => ({ value: p.name, label: p.name })))
  const envOptions = $derived([
    { value: '', label: 'Tanpa environment' },
    ...playbooks.environments.map((e) => ({
      value: e.id,
      label: e.name,
      description: `${e.variables.length} variabel${e.variables.some((v) => v.secret) ? ', ada rahasia' : ''}`
    }))
  ])
  /** Extra vars tersimpan di riwayat run dan tercetak di log, jadi tidak cocok untuk password. */
  const secretInExtraVars = $derived(
    /(pass|secret|token|api[_-]?key)\w*\s*=/i.test(runs.draft.extraVars ?? '')
  )

  onMount(() => void attempt(() => playbooks.loadEnvironments()))

  const verbosityOptions = [0, 1, 2, 3, 4].map((v) => ({
    value: v,
    label: v === 0 ? 'Normal' : `-${'v'.repeat(v)}`
  }))

  async function start(): Promise<void> {
    starting = true
    await attempt(() => runs.start(runs.draft), 'Run dimulai.')
    starting = false
  }
</script>

<Card title="Jalankan playbook">
  <div class="grid grid-cols-[2fr_2fr_1.5fr_1fr] gap-4">
    <Select
      label="Playbook"
      placeholder="Pilih playbook"
      options={playbookOptions}
      bind:value={runs.draft.playbook}
    />
    <TargetSelect bind:value={runs.draft.limit} />
    <Select label="Environment" options={envOptions} bind:value={runs.draft.environment} />
    <Select label="Verbosity" options={verbosityOptions} bind:value={runs.draft.verbosity} />
  </div>
  <div class="mt-4 grid grid-cols-[1fr_auto] items-end gap-4">
    <Input
      label="Extra vars"
      placeholder="versi=1.2.0 env=production"
      bind:value={runs.draft.extraVars}
      error={secretInExtraVars
        ? 'Jangan isi password di sini: extra vars tersimpan di riwayat dan tercetak di log. Pakai Rahasia di Environment.'
        : undefined}
      mono
    />
    <div class="flex items-center gap-4 pb-1">
      <Switch
        label="Check mode"
        description="Simulasi tanpa mengubah server."
        bind:checked={runs.draft.checkMode}
      />
      <Button
        variant="primary"
        icon="play"
        loading={starting}
        disabled={!runs.draft.playbook}
        onclick={start}
      >
        Jalankan
      </Button>
    </div>
  </div>
</Card>
