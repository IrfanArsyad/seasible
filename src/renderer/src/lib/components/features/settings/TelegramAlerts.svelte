<script lang="ts">
  import type { TelegramChat, TelegramSettings } from '@shared/types'
  import { api } from '../../../api/client'
  import { toast } from '../../../stores/toast.svelte'
  import { attempt } from '../../../utils/action'
  import { Button, Input, SecretInput, Switch } from '../../ui'

  /**
   * Pengaturan notifikasi server ke Telegram. Token baru dipegang komponen induk supaya ikut
   * tersimpan bersama setelan lain; token yang sudah tersimpan tidak pernah dikirim ke renderer.
   */
  let {
    telegram = $bindable(),
    token = $bindable(''),
    hasToken,
    onclearToken
  }: {
    telegram: TelegramSettings
    token: string
    hasToken: boolean
    onclearToken: () => void
  } = $props()

  let searching = $state(false)
  let testing = $state(false)
  let chats = $state<TelegramChat[]>([])

  const CHAT_TYPES: Record<string, string> = {
    private: 'chat pribadi',
    group: 'grup',
    supergroup: 'grup',
    channel: 'channel'
  }

  async function findChat(): Promise<void> {
    searching = true
    const found = await attempt(() => api.app.telegramChats(token || undefined))
    searching = false
    if (!found) return
    chats = found
    if (!found.length) {
      toast.warning(
        'Belum ada pesan ke bot',
        'Buka bot Anda di Telegram, tekan Start atau kirim pesan apa saja, lalu tekan Cari chat lagi.'
      )
    } else if (found.length === 1) {
      pick(found[0])
    }
  }

  function pick(chat: TelegramChat): void {
    telegram.chatId = chat.id
    chats = []
    toast.success(`Chat "${chat.name}" dipilih. Simpan pengaturan supaya berlaku.`)
  }

  async function sendTest(): Promise<void> {
    testing = true
    await attempt(
      () => api.app.testTelegram(telegram.chatId, token || undefined),
      'Pesan uji terkirim. Cek Telegram Anda.'
    )
    testing = false
  }
</script>

<div class="flex flex-col gap-4">
  <Switch
    label="Kirim juga ke Telegram"
    description="Notifikasi sampai ke HP walau Anda tidak di depan komputer."
    bind:checked={telegram.enabled}
  />
  {#if telegram.enabled}
    <ol class="text-muted-foreground list-decimal space-y-1 pl-5 text-xs">
      <li>
        Di Telegram, buka <span class="font-mono">@BotFather</span>, kirim /newbot, lalu salin
        tokennya.
      </li>
      <li>Buka bot baru Anda dan tekan Start (atau tambahkan bot ke grup tim).</li>
      <li>Tempel token di bawah, tekan Cari chat, lalu Kirim tes.</li>
    </ol>
    <SecretInput
      label="Token bot"
      placeholder="123456789:AA..."
      bind:value={token}
      stored={hasToken}
      onclear={onclearToken}
      hint="Disimpan terenkripsi di komputer ini dan tidak ikut ekspor konfigurasi."
    />
    <div class="flex items-end gap-2">
      <Input
        label="Chat ID"
        placeholder="Tekan Cari chat"
        mono
        bind:value={telegram.chatId}
        class="flex-1"
      />
      <Button icon="search" loading={searching} onclick={findChat}>Cari chat</Button>
      <Button icon="send" loading={testing} disabled={!telegram.chatId} onclick={sendTest}>
        Kirim tes
      </Button>
    </div>
    {#if chats.length > 1}
      <div class="flex flex-col gap-1.5">
        <p class="text-muted-foreground text-xs">Pilih chat tujuan:</p>
        <div class="flex flex-wrap gap-2">
          {#each chats as chat (chat.id)}
            <Button size="sm" variant="secondary" onclick={() => pick(chat)}>
              {chat.name}
              <span class="text-muted-foreground">· {CHAT_TYPES[chat.type] ?? chat.type}</span>
            </Button>
          {/each}
        </div>
      </div>
    {/if}
    <Switch
      label="Kabari juga saat sudah pulih"
      description="Kirim pesan ketika server kembali normal."
      bind:checked={telegram.notifyRecovery}
    />
  {/if}
</div>
