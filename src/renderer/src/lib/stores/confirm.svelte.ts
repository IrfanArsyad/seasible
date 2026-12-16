export interface ConfirmOptions {
  title: string
  message: string
  confirmLabel?: string
  danger?: boolean
}

interface PendingConfirm extends ConfirmOptions {
  resolve: (confirmed: boolean) => void
}

/** Dialog konfirmasi berbasis Promise: `if (await confirmDialog.ask({...})) { ... }` */
class ConfirmStore {
  pending = $state.raw<PendingConfirm | null>(null)

  ask(options: ConfirmOptions): Promise<boolean> {
    this.pending?.resolve(false)
    return new Promise((resolve) => {
      this.pending = { ...options, resolve }
    })
  }

  settle(confirmed: boolean): void {
    this.pending?.resolve(confirmed)
    this.pending = null
  }
}

export const confirmDialog = new ConfirmStore()
