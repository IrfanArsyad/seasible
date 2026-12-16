/** Parser warna ANSI sederhana untuk menampilkan output Ansible apa adanya. */

export interface AnsiSegment {
  text: string
  className: string
}

const FOREGROUND: Record<number, string> = {
  30: 'text-zinc-500',
  31: 'text-red-400',
  32: 'text-emerald-400',
  33: 'text-amber-300',
  34: 'text-sky-400',
  35: 'text-fuchsia-400',
  36: 'text-cyan-300',
  37: 'text-zinc-200',
  90: 'text-zinc-500',
  91: 'text-red-300',
  92: 'text-emerald-300',
  93: 'text-yellow-200',
  94: 'text-sky-300',
  95: 'text-fuchsia-300',
  96: 'text-cyan-200',
  97: 'text-white'
}

// CSI (ESC [ ... huruf), OSC (ESC ] ... BEL / ESC \), atau escape satu karakter.
/* eslint-disable no-control-regex -- regex ini memang mencocokkan karakter kontrol ANSI */
const ESCAPE = /\u001b(?:\[([0-9;?]*)([A-Za-z])|\][^\u0007\u001b]*(?:\u0007|\u001b\\)|[@-Z\\^_])/g
const COMPLETE_ESCAPE =
  /^\u001b(?:\[[0-9;?]*[A-Za-z]|\][^\u0007\u001b]*(?:\u0007|\u001b\\)|[@-Z\\^_])/
/* eslint-enable no-control-regex */

interface Style {
  fg: string
  bold: boolean
  dim: boolean
}

/** Parser bertahap: state warna dan escape yang terpotong dibawa ke chunk berikutnya. */
export class AnsiParser {
  private style: Style = { fg: '', bold: false, dim: false }
  private pending = ''

  push(input: string): AnsiSegment[] {
    let text = this.pending + input
    this.pending = ''

    const lastEscape = text.lastIndexOf('\u001b')
    if (lastEscape !== -1 && !COMPLETE_ESCAPE.test(text.slice(lastEscape))) {
      this.pending = text.slice(lastEscape)
      text = text.slice(0, lastEscape)
    }

    text = text.replace(/\r\n/g, '\n').replace(/\r/g, '')

    const segments: AnsiSegment[] = []
    let cursor = 0
    ESCAPE.lastIndex = 0
    for (let match = ESCAPE.exec(text); match; match = ESCAPE.exec(text)) {
      if (match.index > cursor) this.emit(segments, text.slice(cursor, match.index))
      if (match[2] === 'm') this.apply(match[1])
      cursor = ESCAPE.lastIndex
    }
    if (cursor < text.length) this.emit(segments, text.slice(cursor))

    return segments
  }

  private emit(segments: AnsiSegment[], text: string): void {
    const { fg, bold, dim } = this.style
    const className = [fg, bold && 'font-semibold', dim && 'opacity-60'].filter(Boolean).join(' ')
    const last = segments.at(-1)
    if (last && last.className === className) last.text += text
    else segments.push({ text, className })
  }

  private apply(params: string): void {
    const codes = params ? params.split(';').map(Number) : [0]
    for (let i = 0; i < codes.length; i++) {
      const code = codes[i]
      if (code === 0) this.style = { fg: '', bold: false, dim: false }
      else if (code === 1) this.style.bold = true
      else if (code === 2) this.style.dim = true
      else if (code === 22) this.style = { ...this.style, bold: false, dim: false }
      else if (code === 39) this.style.fg = ''
      else if (code === 38 || code === 48) i += codes[i + 1] === 5 ? 2 : 4
      else if (FOREGROUND[code]) this.style.fg = FOREGROUND[code]
    }
  }
}
