import { toggleComment } from '@codemirror/commands'
import { EditorState } from '@codemirror/state'
import { describe, expect, it } from 'vitest'
import { detectIndent, detectLanguage, loadLanguage } from './language'

describe('jenis file server', () => {
  const name = (path: string, content?: string): string | undefined =>
    detectLanguage(path, content)?.name

  it.each([
    ['/var/www/app/index.php', 'PHP'],
    ['/var/www/app/.env', 'Properties files'],
    ['/var/www/app/.env.production', 'Properties files'],
    ['/etc/nginx/nginx.conf', 'Nginx'],
    ['/etc/nginx/sites-available/app', 'Nginx'],
    ['/etc/nginx/nginx.conf.bak', 'Nginx'],
    ['/etc/systemd/system/app.service', 'Properties files'],
    ['/srv/docker-compose.yml', 'YAML'],
    ['/srv/Dockerfile', 'Dockerfile'],
    ['/root/.bashrc', 'Shell'],
    ['/srv/package.json', 'JSON'],
    ['/srv/app.js', 'JavaScript'],
    ['/etc/ssh/sshd_config', undefined]
  ])('%s', (path, expected) => expect(name(path)).toBe(expected))

  it('dikenali dari isi bila namanya tidak cukup', () => {
    expect(name('/usr/local/bin/deploy', '#!/usr/bin/env python3\n')).toBe('Python')
    expect(name('/usr/local/bin/backup', '#!/bin/bash\n')).toBe('Shell')
    expect(name('/opt/proxy.conf', 'server {\n  listen 80;\n}\n')).toBe('Nginx')
    expect(name('/opt/app.conf', '[main]\nport=1\n')).toBe('Properties files')
    expect(name('/etc/ssh/sshd_config', '# komentar\nPort 22\n')).toBe('Shell')
    expect(name('/var/log/app.log', '# bukan komentar\n')).toBeUndefined()
  })

  it('Ctrl+/ memberi # di file yang bahasanya tidak punya tanda komentar', async () => {
    for (const [path, expected] of [
      ['/etc/nginx/nginx.conf', '# user x;'],
      ['/srv/.env', '# user x;'],
      ['/srv/catatan.txt', '# user x;'],
      ['/srv/app.js', '// user x;']
    ]) {
      let state = EditorState.create({
        doc: 'user x;',
        extensions: await loadLanguage(detectLanguage(path))
      })
      toggleComment({ state, dispatch: (tr) => (state = tr.state) })
      expect(state.doc.toString(), path).toBe(expected)
    }
  })
})

it('satuan indentasi mengikuti isi file', () => {
  expect(detectIndent('a {\n\tb\n\tc\n}')).toBe('\t')
  expect(detectIndent('a:\n  b:\n    c: 1\n  d: 2\n')).toBe('  ')
  expect(detectIndent('if x:\n    a\n    if y:\n        b\n')).toBe('    ')
  expect(detectIndent('/**\n * x\n */\n')).toBe('    ')
  expect(detectIndent('', 'YAML')).toBe('  ')
})
