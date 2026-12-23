<script lang="ts">
  import { t } from '../../../i18n/index.svelte'
  import { commands } from '../../../stores/commands.svelte'
  import { confirmDialog } from '../../../stores/confirm.svelte'
  import { attempt } from '../../../utils/action'
  import { keys } from '../../../utils/platform'
  import { dangerReason } from '@shared/dangerous-command'
  import { Button, Card, Kbd, Switch, Textarea } from '../../ui'
  import TargetSelect from '../inventory/TargetSelect.svelte'
  import SnippetPicker from './SnippetPicker.svelte'

  const placeholder = $derived(
    'systemctl status nginx\n' + t('# Boleh beberapa baris, seperti skrip bash.')
  )

  let running = $state(false)
  const empty = $derived(!commands.draft.command.trim())

  async function run(): Promise<void> {
    if (empty || running) return
    const reason = dangerReason(commands.draft.command)
    if (reason) {
      const target = commands.draft.limit || t('semua host')
      const ok = await confirmDialog.ask({
        title: t('Jalankan perintah berisiko?'),
        message: commands.draft.become
          ? t(
              'Perintah ini terdeteksi {reason}, dan akan dijalankan di {target} sebagai root. Pastikan sudah benar sebelum lanjut.',
              { reason: t(reason), target }
            )
          : t(
              'Perintah ini terdeteksi {reason}, dan akan dijalankan di {target}. Pastikan sudah benar sebelum lanjut.',
              { reason: t(reason), target }
            ),
        confirmLabel: t('Tetap jalankan'),
        danger: true
      })
      if (!ok) return
    }
    running = true
    await attempt(() => commands.run(), t('Perintah dijalankan.'))
    running = false
  }

  function onkeydown(event: KeyboardEvent): void {
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
      event.preventDefault()
      void run()
    }
  }
</script>

<Card
  title={t('Jalankan perintah')}
  description={t(
    'Perintah bash dijalankan di setiap server target lewat Ansible. Output tampil per server dan tersimpan di riwayat.'
  )}
>
  <div class="flex flex-col gap-4">
    <Textarea
      label={t('Perintah')}
      {placeholder}
      rows={5}
      mono
      spellcheck="false"
      bind:value={commands.draft.command}
      {onkeydown}
    />

    <SnippetPicker onpick={(command) => (commands.draft.command = command)} />

    <div class="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-4">
      <TargetSelect bind:value={commands.draft.limit} />
      <div class="flex items-center gap-4 pb-1">
        <Switch
          label={t('Sebagai root')}
          description={t('Lewat sudo di server.')}
          bind:checked={commands.draft.become}
        />
        <Button variant="primary" icon="play" loading={running} disabled={empty} onclick={run}>
          {t('Jalankan')}
        </Button>
      </div>
    </div>

    <p class="flex items-center gap-1.5 text-xs text-zinc-500">
      <Kbd>{keys('Ctrl')}</Kbd><Kbd>Enter</Kbd>
      {t(
        'untuk menjalankan. Perintah interaktif (nano, htop, top) tidak didukung; pakai versi non-interaktif, misalnya'
      )}
      <code class="font-mono">top -bn1</code>.
    </p>
  </div>
</Card>
