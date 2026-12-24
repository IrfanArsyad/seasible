import type { RunStatus } from '@shared/types'
import { AnsiParser } from './ansi'

export type NodeRunStatus = 'idle' | 'running' | 'success' | 'failed' | 'skipped'

const PLAY = /^PLAY \[\[([A-Za-z0-9_-]+)\]/
const TASK = /^(?:TASK|RUNNING HANDLER) \[\[([A-Za-z0-9_-]+)\]/
const FAILED = /^(?:fatal|failed):\s/
const DONE = /^(?:ok|changed):\s/
const SKIPPED = /^skipping:\s/
/** Play yang bukan untuk host ini. Mode langsung memutar semua play di tiap server. */
const NO_HOSTS = 'skipping: no hosts matched'

/**
 * Baca output Ansible baris per baris dan tentukan status tiap node workflow.
 * Nama play dan task diawali tag `[id-node]` oleh compiler di main process.
 */
export class WorkflowRunTracker {
  readonly statuses: Record<string, NodeRunStatus> = {}
  private readonly parser = new AnsiParser()
  private partial = ''
  private target: string | null = null
  private targetWas: NodeRunStatus = 'idle'
  private current: string | null = null
  private currentHadResult = false
  private currentOnlySkipped = true
  /** Status sebelum baris `fatal` terakhir, untuk dibatalkan bila diikuti `...ignoring`. */
  private undoFailure: {
    node: string
    nodeWas: NodeRunStatus
    target: string | null
    targetWas?: NodeRunStatus
  } | null = null

  constructor(nodeIds: string[]) {
    for (const id of nodeIds) this.statuses[id] = 'idle'
  }

  push(chunk: string): void {
    const text = this.parser
      .push(chunk)
      .map((s) => s.text)
      .join('')
    const lines = (this.partial + text).split('\n')
    this.partial = lines.pop() ?? ''
    for (const line of lines) this.line(line.trim())
  }

  /** Tutup status saat run selesai. */
  finish(status: RunStatus): void {
    if (this.partial) this.line(this.partial.trim())
    this.partial = ''
    if (status !== 'success') {
      // Run dibatalkan/gagal: node yang sedang berjalan dianggap gagal, bukan sukses.
      for (const [id, value] of Object.entries(this.statuses)) {
        if (value === 'running') this.statuses[id] = 'failed'
      }
    }
    this.closeCurrent()
    this.closeTarget()
  }

  private line(line: string): void {
    if (line && line !== '...ignoring' && !FAILED.test(line)) this.undoFailure = null
    let match = PLAY.exec(line)
    if (match) {
      this.closeCurrent()
      this.closeTarget()
      this.target = match[1]
      this.targetWas = this.statuses[this.target] ?? 'idle'
      this.set(this.target, 'running')
      return
    }

    match = TASK.exec(line)
    if (match) {
      if (match[1] !== this.current) {
        this.closeCurrent()
        this.current = match[1]
        this.currentHadResult = false
        this.currentOnlySkipped = true
        this.set(this.current, 'running')
      }
      return
    }

    if (line.startsWith('PLAY RECAP')) {
      this.closeCurrent()
      this.closeTarget()
      return
    }

    if (line === NO_HOSTS && this.target) {
      // Tidak ada yang dikerjakan: kembalikan statusnya, jangan dianggap sukses.
      if (this.target in this.statuses) this.statuses[this.target] = this.targetWas
      this.target = null
      return
    }

    if (!this.current) return
    if (line === '...ignoring') {
      this.revertFailure()
    } else if (FAILED.test(line)) {
      this.undoFailure = {
        node: this.current,
        nodeWas: this.statuses[this.current],
        target: this.target,
        targetWas: this.target ? this.statuses[this.target] : undefined
      }
      this.set(this.current, 'failed')
      if (this.target) this.set(this.target, 'failed')
      return
    } else if (DONE.test(line)) {
      this.currentHadResult = true
      this.currentOnlySkipped = false
    } else if (SKIPPED.test(line)) {
      this.currentHadResult = true
    }
  }

  private revertFailure(): void {
    const undo = this.undoFailure
    if (!undo || undo.node !== this.current) return
    this.statuses[undo.node] = undo.nodeWas
    this.currentHadResult = true
    this.currentOnlySkipped = false
    if (undo.target && undo.targetWas) this.statuses[undo.target] = undo.targetWas
  }

  private closeCurrent(): void {
    if (this.current && this.statuses[this.current] === 'running') {
      this.statuses[this.current] =
        this.currentHadResult && this.currentOnlySkipped ? 'skipped' : 'success'
    }
    this.current = null
  }

  private closeTarget(): void {
    if (this.target && this.statuses[this.target] === 'running')
      this.statuses[this.target] = 'success'
    this.target = null
  }

  private set(id: string, status: NodeRunStatus): void {
    if (id in this.statuses && this.statuses[id] !== 'failed') this.statuses[id] = status
  }
}
