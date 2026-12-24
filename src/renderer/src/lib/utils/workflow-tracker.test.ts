import { describe, expect, it } from 'vitest'
import { WorkflowRunTracker } from './workflow-tracker'

describe('WorkflowRunTracker', () => {
  it('play yang bukan untuk server ini tidak dianggap sukses', () => {
    const tracker = new WorkflowRunTracker(['n1', 'n2', 'n3', 'n4'])
    // Mode langsung: di web1 hanya alur n1 yang cocok, n3 untuk server lain.
    tracker.push('PLAY [[n1] Server: web1] ***\nTASK [[n2] Nginx | Pasang] ***\nok: [web1]\n')
    tracker.push('PLAY [[n3] Server: db1] ***\nskipping: no hosts matched\nPLAY RECAP ***\n')
    expect(tracker.statuses).toEqual({ n1: 'success', n2: 'success', n3: 'idle', n4: 'idle' })
    // Lalu di db1 sebaliknya; hasil n1 tidak berubah.
    tracker.push('PLAY [[n1] Server: web1] ***\nskipping: no hosts matched\n')
    tracker.push(
      'PLAY [[n3] Server: db1] ***\nTASK [[n4] Swap | Buat] ***\nfatal: [db1]: FAILED!\n'
    )
    tracker.push('PLAY RECAP ***\n')
    expect(tracker.statuses).toEqual({
      n1: 'success',
      n2: 'success',
      n3: 'failed',
      n4: 'failed'
    })
  })
})
