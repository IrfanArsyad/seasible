<script lang="ts">
  import { t } from '../lib/i18n/index.svelte'
  import { onMount } from 'svelte'
  import Page from '../lib/components/layout/Page.svelte'
  import SettingsForm, {
    SETTINGS_TABS,
    type SettingsTab
  } from '../lib/components/features/settings/SettingsForm.svelte'
  import { Icon, Spinner } from '../lib/components/ui'
  import { router } from '../lib/stores/router.svelte'
  import { settings } from '../lib/stores/settings.svelte'
  import { attempt } from '../lib/utils/action'
  import { HUE_TEXT } from '../lib/utils/hues'

  const isTab = (value: string | null): value is SettingsTab =>
    SETTINGS_TABS.some((item) => item.id === value)

  let tab = $state<SettingsTab>('general')

  // Tautan seperti "Atur notifikasi" membuka tab yang tepat, juga saat halaman sudah terbuka.
  $effect(() => {
    const section = router.section
    if (router.current === 'settings' && isTab(section)) {
      tab = section
      router.section = null
    }
  })

  onMount(() => {
    void attempt(() => settings.load())
  })
</script>

<Page title={t('Settings')} description={t('Atur cara Seasible menjalankan Ansible.')}>
  <div class="grid items-start gap-6 md:grid-cols-[200px_minmax(0,48rem)]">
    <div
      class="flex gap-1 overflow-x-auto md:sticky md:top-0 md:flex-col"
      role="tablist"
      aria-label={t('Bagian Settings')}
      aria-orientation="vertical"
    >
      {#each SETTINGS_TABS as item (item.id)}
        {@const active = tab === item.id}
        <button
          type="button"
          role="tab"
          aria-selected={active}
          onclick={() => (tab = item.id)}
          class={[
            'flex shrink-0 items-center gap-2.5 rounded-md px-2.5 py-2 text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring',
            active
              ? 'bg-white/[0.07] ring-1 ring-white/[0.05]'
              : 'text-zinc-400 hover:bg-white/[0.03] hover:text-zinc-100'
          ]}
        >
          <Icon name={item.icon} size={16} class={['shrink-0', HUE_TEXT[item.hue]]} />
          <span class="min-w-0">
            <span
              class={['block text-[13px] font-medium', active ? 'text-zinc-50' : 'text-zinc-300']}
            >
              {t(item.label)}
            </span>
            <span class="hidden truncate text-[11px] text-zinc-500 md:block">
              {t(item.caption)}
            </span>
          </span>
        </button>
      {/each}
    </div>
    {#if settings.current}
      <SettingsForm initial={settings.current} {tab} />
    {:else}
      <div class="flex justify-center py-12 text-zinc-500"><Spinner size={24} /></div>
    {/if}
  </div>
</Page>
