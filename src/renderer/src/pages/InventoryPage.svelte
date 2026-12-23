<script lang="ts">
  import { t } from '../lib/i18n/index.svelte'
  import { onMount } from 'svelte'
  import type { Group, Host } from '@shared/types'
  import Page from '../lib/components/layout/Page.svelte'
  import GroupFormModal from '../lib/components/features/inventory/GroupFormModal.svelte'
  import GroupTable from '../lib/components/features/inventory/GroupTable.svelte'
  import HostTable from '../lib/components/features/inventory/HostTable.svelte'
  import InventoryPreview from '../lib/components/features/inventory/InventoryPreview.svelte'
  import { Button, Card, Tabs, type TabItem } from '../lib/components/ui'
  import { confirmDialog } from '../lib/stores/confirm.svelte'
  import { dialogs } from '../lib/stores/dialogs.svelte'
  import { inventory } from '../lib/stores/inventory.svelte'
  import { providePageContext } from '../lib/stores/page-context.svelte'
  import { attempt } from '../lib/utils/action'

  type Tab = 'hosts' | 'groups' | 'preview'

  let tab = $state<Tab>('hosts')
  let groupModal = $state<{ group: Group | null } | null>(null)

  providePageContext('inventory', () => [`Tab aktif: ${tab}`])

  const tabs: TabItem<Tab>[] = $derived([
    { id: 'hosts', label: t('Host'), count: inventory.hosts.length },
    { id: 'groups', label: t('Group'), count: inventory.groups.length },
    { id: 'preview', label: t('File inventory') }
  ])

  onMount(() => {
    void attempt(() => inventory.load())
  })

  async function deleteHost(host: Host): Promise<void> {
    const ok = await confirmDialog.ask({
      title: t('Hapus host?'),
      message: t('Host {name} akan dihapus dari inventory.', { name: host.name }),
      confirmLabel: t('Hapus'),
      danger: true
    })
    if (ok) await attempt(() => inventory.deleteHost(host.id), t('Host dihapus.'))
  }

  async function deleteGroup(group: Group): Promise<void> {
    const ok = await confirmDialog.ask({
      title: t('Hapus group?'),
      message: t(
        'Group {name} akan dihapus dan dilepas dari semua host. Host-nya tidak ikut terhapus.',
        { name: group.name }
      ),
      confirmLabel: t('Hapus'),
      danger: true
    })
    if (ok) await attempt(() => inventory.deleteGroup(group.id), t('Group dihapus.'))
  }
</script>

<Page title={t('Inventory')} description={t('Daftar server dan pengelompokannya.')}>
  {#snippet actions()}
    <Button icon="download" onclick={() => dialogs.importSshConfig()}>
      {t('Import SSH config')}
    </Button>
    <Button icon="layers" onclick={() => (groupModal = { group: null })}>
      {t('Tambah group')}
    </Button>
    <Button variant="primary" icon="plus" onclick={() => dialogs.newHost()}>
      {t('Tambah host')}
    </Button>
  {/snippet}

  <Tabs {tabs} bind:active={tab} />
  <Card padded={false}>
    {#if tab === 'hosts'}
      <HostTable
        hosts={inventory.hosts}
        onedit={(host) => dialogs.editHost(host)}
        ondelete={deleteHost}
        oncreate={() => dialogs.newHost()}
      />
    {:else if tab === 'groups'}
      <GroupTable
        groups={inventory.groups}
        onedit={(group) => (groupModal = { group })}
        ondelete={deleteGroup}
        oncreate={() => (groupModal = { group: null })}
      />
    {:else}
      <InventoryPreview />
    {/if}
  </Card>
</Page>

{#if groupModal}
  <GroupFormModal group={groupModal.group} onclose={() => (groupModal = null)} />
{/if}
