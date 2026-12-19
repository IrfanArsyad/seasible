<script lang="ts">
  import { onMount } from 'svelte'
  import Page from '../lib/components/layout/Page.svelte'
  import ConfigTransferCard from '../lib/components/features/settings/ConfigTransferCard.svelte'
  import ConnectionTestPanel from '../lib/components/features/settings/ConnectionTestPanel.svelte'
  import SettingsForm from '../lib/components/features/settings/SettingsForm.svelte'
  import { Spinner } from '../lib/components/ui'
  import { settings } from '../lib/stores/settings.svelte'
  import { attempt } from '../lib/utils/action'

  onMount(() => {
    void attempt(() => settings.load())
  })
</script>

<Page title="Settings" description="Atur cara Seasible menjalankan Ansible.">
  <div class="grid grid-cols-[1fr_360px] items-start gap-6">
    {#if settings.current}
      <SettingsForm initial={settings.current} />
    {:else}
      <div class="flex justify-center py-12 text-zinc-500"><Spinner size={24} /></div>
    {/if}
    <div class="flex flex-col gap-6">
      <ConnectionTestPanel />
      <ConfigTransferCard />
    </div>
  </div>
</Page>
