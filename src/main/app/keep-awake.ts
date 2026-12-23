import { powerSaveBlocker } from 'electron'

let blocker: number | null = null

/**
 * macOS memperlambat aplikasi yang jendelanya tersembunyi (App Nap) dan bisa menidurkan
 * komputer di tengah transfer besar. Tahan itu selama masih ada transfer.
 */
export function keepAwake(busy: boolean): void {
  if (process.platform !== 'darwin' || busy === (blocker !== null)) return
  if (busy) blocker = powerSaveBlocker.start('prevent-app-suspension')
  else {
    powerSaveBlocker.stop(blocker!)
    blocker = null
  }
}
