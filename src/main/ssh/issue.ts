import type { HostIssue } from '@shared/types'

/**
 * Error SSH yang jenisnya diketahui, sehingga UI bisa menawarkan langkah perbaikan
 * (isi passphrase, edit host, lupakan fingerprint) dan bukan hanya pesan.
 */
export class SshIssueError extends Error {
  constructor(
    readonly issue: HostIssue,
    message: string,
    options?: ErrorOptions
  ) {
    super(message, options)
    this.name = 'SshIssueError'
  }
}

/** Host mati, tidak terjangkau, port tertutup, atau waktu habis. */
export class SshNetworkError extends SshIssueError {
  constructor(message: string, options?: ErrorOptions) {
    super('network', message, options)
    this.name = 'SshNetworkError'
  }
}

export function issueOf(error: unknown): HostIssue | undefined {
  return error instanceof SshIssueError ? error.issue : undefined
}
