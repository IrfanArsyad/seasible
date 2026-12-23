<script lang="ts">
  import { untrack } from 'svelte'
  import { t } from '../../../i18n/index.svelte'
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
      group ? t('Group diperbarui.') : t('Group ditambahkan.')
    )
    saving = false
    if (saved) onclose()
  }
</script>

<Modal
  open
  title={group ? t('Edit group {name}', { name: group.name }) : t('Tambah group')}
  {onclose}
>
  <form id="group-form" class="flex flex-col gap-4" onsubmit={submit}>
    <Input
      label={t('Nama')}
      placeholder="webservers"
      bind:value={form.name}
      required
      hint={t('Huruf, angka, dan garis bawah saja.')}
    />
    <Input
      label={t('Deskripsi')}
      placeholder={t('Server web produksi')}
      bind:value={form.description}
    />
    <KeyValueEditor label={t('Variabel group')} bind:value={form.vars} />
  </form>

  {#snippet footer()}
    <Button variant="ghost" onclick={onclose}>{t('Batal')}</Button>
    <Button variant="primary" type="submit" form="group-form" icon="save" loading={saving}>
      {t('Simpan')}
    </Button>
  {/snippet}
</Modal>
