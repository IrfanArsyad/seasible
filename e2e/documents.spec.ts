import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { expect, openPage, test } from './fixtures'

/**
 * AI palsu bergaya OpenAI: giliran pertama memanggil create_document, giliran berikutnya
 * menjawab teks. Dengan begitu alur penuh teruji tanpa AI sungguhan: chat, render PDF di
 * Electron, kartu file, lalu hapus.
 */
async function fakeAi(mode: 'tool' | 'text' = 'tool'): Promise<{ server: Server; url: string }> {
  const sse = (chunks: unknown[]): string =>
    chunks.map((c) => `data: ${JSON.stringify(c)}\n\n`).join('') + 'data: [DONE]\n\n'
  const server = createServer((req, res) => {
    let body = ''
    req.on('data', (chunk) => (body += chunk))
    req.on('end', () => {
      const messages = (JSON.parse(body || '{}').messages ?? []) as { role: string }[]
      const toolDone = messages.some((m) => m.role === 'tool')
      res.writeHead(200, { 'Content-Type': 'text/event-stream' })
      if (mode === 'text') {
        const text = '# Catatan Serah Terima\n\n- Server web aman\n- Backup jalan tiap malam'
        res.end(sse([{ choices: [{ delta: { content: text } }] }]))
        return
      }
      if (toolDone) {
        res.end(sse([{ choices: [{ delta: { content: 'Dokumen sudah siap.' } }] }]))
        return
      }
      const args = JSON.stringify({
        title: 'Laporan Server Juni',
        format: 'pdf',
        content: '## Ringkasan\n\n| Server | Status |\n|---|---|\n| web | Online |'
      })
      res.end(
        sse([
          {
            choices: [
              {
                delta: {
                  tool_calls: [
                    {
                      index: 0,
                      id: 'call_1',
                      function: { name: 'create_document', arguments: args }
                    }
                  ]
                }
              }
            ]
          }
        ])
      )
    })
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const { port } = server.address() as AddressInfo
  return { server, url: `http://127.0.0.1:${port}/v1` }
}

test('asisten membuat PDF yang tampil sebagai kartu file, bisa dihapus', async ({ page }) => {
  const ai = await fakeAi()
  try {
    await page.evaluate(async (baseUrl) => {
      const current = await window.api.settings.get()
      await window.api.settings.save({
        ...current,
        ai: { ...current.ai, provider: 'router', baseUrl, model: 'palsu' }
      })
    }, ai.url)
    await page.reload()
    await openPage(page, 'Asisten AI')

    await page.getByRole('textbox', { name: 'Pesan' }).fill('Buatkan laporan server dalam PDF')
    await page.getByRole('textbox', { name: 'Pesan' }).press('Enter')

    const card = page.getByRole('group', { name: 'Dokumen laporan-server-juni.pdf' })
    await expect(card).toBeVisible({ timeout: 20_000 })
    await expect(card.getByText(/KB|B ·/)).toBeVisible()
    await expect(page.getByRole('button', { name: 'WhatsApp' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Telegram' })).toBeVisible()
    await expect(page.getByText('Dokumen sudah siap.')).toBeVisible()

    await card.getByRole('button', { name: 'Hapus sekarang' }).click()
    await expect(page.getByText('Sudah dihapus dari komputer ini')).toBeVisible()
    await expect(page.getByRole('button', { name: 'WhatsApp' })).toBeHidden()
  } finally {
    ai.server.close()
  }
})

test('jawaban asisten bisa dijadikan file PDF lewat tombol Jadikan file', async ({ page }) => {
  const ai = await fakeAi('text')
  try {
    await page.evaluate(async (baseUrl) => {
      const current = await window.api.settings.get()
      await window.api.settings.save({
        ...current,
        ai: { ...current.ai, provider: 'router', baseUrl, model: 'palsu' }
      })
    }, ai.url)
    await page.reload()
    await openPage(page, 'Asisten AI')
    const input = page.getByRole('textbox', { name: 'Pesan' })
    await input.fill('Tulis catatan serah terima')
    await input.press('Enter')
    await expect(page.getByText('Backup jalan tiap malam')).toBeVisible()

    await page.getByRole('button', { name: 'Jadikan file' }).click()
    await page.getByRole('menuitem', { name: 'PDF' }).click()
    const card = page.getByRole('group', { name: 'Dokumen catatan-serah-terima.pdf' })
    await expect(card).toBeVisible({ timeout: 20_000 })
    await expect(page.getByRole('button', { name: 'WhatsApp' })).toBeVisible()
  } finally {
    ai.server.close()
  }
})
