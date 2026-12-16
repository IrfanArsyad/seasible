import { AnsiParser, type AnsiSegment } from './ansi'

/**
 * Menampung output log secara bertahap. Setiap chunk di-parse sekali saja,
 * sehingga log panjang tetap ringan saat terus bertambah.
 */
export class LogBuffer {
  chunks = $state.raw<AnsiSegment[][]>([])
  private readonly parser = new AnsiParser()

  push(text: string): void {
    const segments = this.parser.push(text)
    if (segments.length > 0) this.chunks = [...this.chunks, segments]
  }

  get isEmpty(): boolean {
    return this.chunks.length === 0
  }
}
