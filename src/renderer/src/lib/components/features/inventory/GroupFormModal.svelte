<script lang="ts">
  import { untrack } from 'svelte'
  import type { Group, GroupInput } from '@shared/types'
  import { inventory } from '../../../stores/inventory.svelte'
  import { attempt } from '../../../utils/action'
  import { Button, Input, KeyValueEditor, Modal } from '../../ui'

  interface Props {
    group: Group | null
    onclose: () => void
  }

  let { group, onclose }: Props = $props()

  let form = $state<GroupInput>(
    untrack(() => ({
      id: group?.id,
      name: group?.name ?? '',
      description: group?.description ?? '',
      vars: { ...(group?.vars ?? {}) }
    }))
  )
  let saving = $state(false)

  async function submit(event: SubmitEvent): Promise<void> {
    event.preventDefault()
    saving = true
    const saved = await attempt(
      () => inventory.saveGroup(form),
      group ? 'Group diperbarui.' : 'Group ditambahkan.'
    )
    saving = false
    if (saved) onclose()
  }
</script>

<Modal open title={group ? `Edit group ${group.name}` : 'Tambah group'} {onclose}>
  <form id="group-form" class="flex flex-col gap-4" onsubmit={submit}>
    <Input
      label="Nama"
      placeholder="webservers"
      bind:value={form.name}
      required
      hint="Huruf, angka, dan garis bawah saja."
    />
    <Input label="Deskripsi" placeholder="Server web produksi" bind:value={form.description} />
    <KeyValueEditor label="Variabel group" bind:value={form.vars} />
  </form>

  {#snippet footer()}
    <Button variant="ghost" onclick={onclose}>Batal</Button>
    <Button variant="primary" type="submit" form="group-form" icon="save" loading={saving}>
      Simpan
    </Button>
  {/snippet}
</Modal>
