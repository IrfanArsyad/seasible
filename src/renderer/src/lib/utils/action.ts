import { toMessage } from '@shared/errors'
import { toast } from '../stores/toast.svelte'

/**
 * Jalankan aksi async dan tampilkan hasilnya sebagai toast.
 * Mengembalikan `undefined` bila gagal, sehingga pemanggil tidak perlu try/catch.
 */
export async function attempt<T>(
  action: () => Promise<T>,
  successMessage?: string
): Promise<T | undefined> {
  try {
    const result = await action()
    if (successMessage) toast.success(successMessage)
    return result
  } catch (error) {
    toast.error(toMessage(error))
    return undefined
  }
}
