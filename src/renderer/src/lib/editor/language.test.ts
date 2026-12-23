import { insertNewlineAndIndent, toggleComment } from '@codemirror/commands'
import { indentUnit } from '@codemirror/language'
import { EditorState } from '@codemirror/state'
import { describe, expect, it } from 'vitest'
import { detectFormat, detectIndent } from './language'

describe('jenis file server', () => {
  const name = (path: string, content?: string): string | null => detectFormat(path, content).name

  it.each([
    ['/var/www/app/index.php', 'PHP'],
    ['/var/www/app/.env', 'INI'],
    ['/var/www/app/.env.production', 'INI'],
    ['/etc/nginx/nginx.conf', 'Nginx'],
    ['/etc/nginx/sites-available/app', 'Nginx'],
    ['/etc/nginx/nginx.conf.bak', 'Nginx'],
    ['/etc/systemd/system/app.service', 'INI'],
    ['/etc/php/8.2/mods-available/opcache.ini', 'INI'],
    ['/srv/app/gradle.properties', 'INI'],
    ['/srv/docker/compose.yml.tpl', 'YAML'],
    ['/srv/infra/main.tf', 'Terraform'],
    ['/etc/caddy/Caddyfile', 'Caddyfile'],
    ['/srv/docker-compose.yml', 'YAML'],
    ['/srv/Dockerfile', 'Dockerfile'],
    ['/root/.bashrc', 'Shell'],
    ['/srv/package.json', 'JSON'],
    ['/srv/app.js', 'JavaScript'],
    ['/etc/ssh/sshd_config', null],
    ['/srv/app/bin/test.ts', 'TypeScript'],
    ['/srv/app/resources/views/inertia_layout.edge', 'HTML'],
    ['/srv/app/resources/views/home.blade.php', 'PHP'],
    ['/srv/app/Pages/Home.vue', 'Vue'],
    ['/srv/app/src/App.svelte', 'HTML'],
    ['/srv/app/composer.lock', 'JSON'],
    ['/srv/app/README.md', 'Markdown'],
    ['/srv/app/.gitignore', 'Shell'],
    ['/home/x/daftar-server.tsv', 'TSV'],
    ['/home/x/data.csv', 'CSV'],
    ['/srv/app/storage/logs/laravel.log', 'Log'],
    ['/var/log/nginx/access.log.1', 'Log'],
    ['/var/log/syslog', 'Log']
  ])('%s', (path, expected) => expect(name(path)).toBe(expected))

  it('dikenali dari isi bila namanya tidak cukup', () => {
    expect(name('/usr/local/bin/deploy', '#!/usr/bin/env python3\n')).toBe('Python')
    expect(name('/usr/local/bin/backup', '#!/bin/bash\n')).toBe('Shell')
    expect(name('/opt/proxy.conf', 'server {\n  listen 80;\n}\n')).toBe('Nginx')
    expect(name('/srv/nginx.conf.tpl', 'server {\n  listen 80;\n}\n')).toBe('Nginx')
    expect(name('/srv/views/kepala.tpl', '{* judul *}\n<div>\n  {$x}\n</div>\n')).toBe('HTML')
    expect(name('/opt/app.conf', '[main]\nport=1\n')).toBe('INI')
    expect(name('/etc/ssh/sshd_config', '# komentar\nPort 22\n')).toBe('Shell')
    expect(name('/srv/ekspor', 'a\tb\tc\n1\t2\t3\n')).toBe('TSV')
    expect(name('/srv/index', '<!DOCTYPE html>\n<html>')).toBe('HTML')
    expect(name('/srv/data', '{\n  "a": 1\n}')).toBe('JSON')
    expect(name('/srv/catatan.txt', '# bukan komentar\n')).toBeNull()
  })

  it('Ctrl+/ memberi # di file yang bahasanya tidak punya tanda komentar', async () => {
    for (const [path, expected] of [
      ['/etc/nginx/nginx.conf', '# user x;'],
      ['/srv/.env', '# user x;'],
      ['/srv/catatan.txt', '# user x;'],
      ['/srv/data.tsv', '# user x;'],
      ['/srv/nginx.conf.tpl', '# user x;'],
      ['/srv/main.tf', '# user x;'],
      ['/srv/app.js', '// user x;']
    ]) {
      let state = EditorState.create({
        doc: 'user x;',
        extensions: await detectFormat(path).load()
      })
      toggleComment({ state, dispatch: (tr) => (state = tr.state) })
      expect(state.doc.toString(), path).toBe(expected)
    }
  })

  it('Enter di Terraform dan Caddyfile mempertahankan indentasi baris', async () => {
    for (const path of ['/srv/main.tf', '/etc/caddy/Caddyfile']) {
      const doc = 'blok "x" {\n  ami = "y"\n}'
      const at = doc.indexOf('\n}')
      let state = EditorState.create({
        doc,
        selection: { anchor: at },
        extensions: [indentUnit.of('  '), await detectFormat(path).load()]
      })
      insertNewlineAndIndent({ state, dispatch: (tr) => (state = tr.state) })
      expect(state.doc.toString(), path).toBe('blok "x" {\n  ami = "y"\n  \n}')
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

it('format tabel selalu memakai tab, supaya kolomnya tidak rusak saat menekan Tab', () => {
  expect(detectFormat('/srv/data.tsv').indent).toBe('\t')
})
