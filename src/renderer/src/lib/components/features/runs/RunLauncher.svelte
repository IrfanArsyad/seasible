<script lang="ts">
  import { playbooks } from '../../../stores/playbooks.svelte'
  import { runs } from '../../../stores/runs.svelte'
  import { attempt } from '../../../utils/action'
  import { Button, Card, Input, Select, Switch } from '../../ui'
  import TargetSelect from '../inventory/TargetSelect.svelte'

  let starting = $state(false)

  const playbookOptions = $derived(playbooks.items.map((p) => ({ value: p.name, label: p.name })))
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
  <div class="grid grid-cols-[2fr_2fr_1fr] gap-4">
    <Select
      label="Playbook"
      placeholder="Pilih playbook"
      options={playbookOptions}
      bind:value={runs.draft.playbook}
    />
    <TargetSelect bind:value={runs.draft.limit} />
    <Select label="Verbosity" options={verbosityOptions} bind:value={runs.draft.verbosity} />
  </div>
  <div class="mt-4 grid grid-cols-[1fr_auto] items-end gap-4">
    <Input
      label="Extra vars"
      placeholder="versi=1.2.0 env=production"
      bind:value={runs.draft.extraVars}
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
