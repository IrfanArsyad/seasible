import { CompletionContext } from '@codemirror/autocomplete'
import { EditorState } from '@codemirror/state'
import { describe, expect, it } from 'vitest'
import { ansibleCompletions, GUIDE, playbookDiagnostics, PLAYBOOK_SKELETON } from './ansible'

describe('cek error playbook', () => {
  it('kerangka dan semua potongan panduan bebas error', () => {
    expect(playbookDiagnostics(PLAYBOOK_SKELETON)).toEqual([])
    for (const item of GUIDE.flatMap((s) => s.items)) {
      const play = `- name: x\n  hosts: all\n  tasks:\n${item.task
        .split('\n')
        .map((l) => (l ? `    ${l}` : l))
        .join('\n')}`
      expect(playbookDiagnostics(play), item.label).toEqual([])
    }
  })

  it('menandai YAML rusak, tab, dan play tanpa hosts', () => {
    expect(playbookDiagnostics('- name: x\n  hosts: [all\n')[0].message).toMatch(/^YAML/)
    expect(
      playbookDiagnostics('- name: x\n\thosts: all\n').some((d) => /Tab/.test(d.message))
    ).toBe(true)
    expect(playbookDiagnostics('- name: x\n  tasks: []\n')[0].message).toMatch(/hosts/)
    expect(playbookDiagnostics('name: x\n')[0].message).toMatch(/daftar play/)
  })
})

describe('saran otomatis', () => {
  const complete = (doc: string): string[] => {
    const state = EditorState.create({ doc })
    const result = ansibleCompletions(new CompletionContext(state, doc.length, true))
    return result?.options.map((o) => o.label) ?? []
  }

  it('menyarankan modul di dalam task dan kunci play di tingkat atas', () => {
    expect(complete('- name: x\n  tasks:\n    - name: y\n      ansible.b')).toContain(
      'ansible.builtin.apt'
    )
    expect(complete('- name: x\n  ho')).toContain('hosts')
  })

  it('tidak menyarankan apa pun di posisi nilai', () => {
    expect(complete('- name: x\n  hosts: al')).toEqual([])
  })
})
