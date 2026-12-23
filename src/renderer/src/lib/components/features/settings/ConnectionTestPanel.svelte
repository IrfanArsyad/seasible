<script lang="ts">
  import { slide } from 'svelte/transition'
  import type { InstallAnsibleResult } from '@shared/types'
  import { t } from '../../../i18n/index.svelte'
  import { router } from '../../../stores/router.svelte'
  import { settings } from '../../../stores/settings.svelte'
  import { toast } from '../../../stores/toast.svelte'
  import { attempt } from '../../../utils/action'
  import { Alert, Button, Card } from '../../ui'

  /** Tampilkan tombol ke halaman Settings (dipakai di Dashboard). */
  let { showSettingsLink = false }: { showSettingsLink?: boolean } = $props()

  const result = $derived(settings.lastTest)
  let install = $state<InstallAnsibleResult | null>(null)

  async function installAnsible(): Promise<void> {
    install = null
    const outcome = await attempt(() => settings.installAnsible())
    if (!outcome) return
    install = outcome
    if (outcome.ok) toast.success(outcome.message)
  }
</script>

<Card
  title={t('Tes koneksi')}
  description={t('Pastikan control node bisa dijangkau dan Ansible terpasang.')}
>
  {#snippet actions()}
    <Button
      icon="plug"
      loading={settings.testing}
      disabled={settings.needsSetup}
      onclick={() => attempt(() => settings.testConnection())}
    >
      {t('Tes sekarang')}
    </Button>
  {/snippet}

  <div class="flex flex-col gap-3">
    {#if settings.needsSetup}
      <Alert tone="warning" title={t('Control node belum diatur')}>
        <p>
          {t(
            'Playbook dijalankan dari satu server Linux yang punya Ansible. Pilih salah satu host inventory sebagai control node, lalu klik Pasang Ansible bila belum ada.'
          )}
        </p>
        {#if showSettingsLink}
          <Button
            size="sm"
            variant="soft"
            class="mt-2.5"
            icon="settings"
            onclick={() => router.go('settings', 'executor')}
          >
            {t('Atur control node')}
          </Button>
        {/if}
      </Alert>
    {:else if result}
      <Alert tone={result.ok ? 'success' : 'danger'} title={result.message}>
        {#if result.ansibleVersion}
          <span class="font-mono text-xs">{result.ansibleVersion}</span>
        {/if}
      </Alert>
    {:else}
      <p class="text-xs text-zinc-500">{t('Simpan pengaturan lalu jalankan tes.')}</p>
    {/if}

    {#if settings.ansibleMissing}
      <div
        class="flex flex-wrap items-center justify-between gap-2"
        transition:slide={{ duration: 150 }}
      >
        <p class="text-xs text-zinc-500">
          {t('Pasang lewat apt, dnf, yum, apk, atau pacman.')}
        </p>
        <Button
          size="sm"
          variant="primary"
          icon="download"
          loading={settings.installing}
          onclick={installAnsible}
        >
          {t('Pasang Ansible')}
        </Button>
      </div>
    {/if}

    {#if install && !install.ok}
      <div class="flex flex-col gap-2" transition:slide={{ duration: 150 }}>
        <p class="text-[13px] text-red-300">{install.message}</p>
        {#if install.output}
          <pre
            class="max-h-40 overflow-auto rounded-md border border-border bg-black/30 p-2.5 font-mono text-[11px] leading-relaxed whitespace-pre-wrap text-zinc-400">{install.output}</pre>
        {/if}
      </div>
    {/if}
  </div>
</Card>
