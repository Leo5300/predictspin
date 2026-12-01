import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { linhaDoTempo } from '@/dominio/ocorrencia'
import { formatarDataHora } from '@/dominio/formato'
import { mudanca, ordemDeTeste } from '@/testes/ocorrencias'

import { LinhaDoTempo } from './LinhaDoTempo'

const passos = () =>
  within(screen.getByRole('list', { name: 'Linha do tempo da ocorrência' }))
    .getAllByRole('listitem')
    .map((li) => li.textContent)

function montar(args: Parameters<typeof linhaDoTempo>) {
  const historia = linhaDoTempo(...args)
  return render(
    <LinhaDoTempo passos={historia.passos} mudancasDeNivel={historia.mudancasDeNivel} />,
  )
}

describe('LinhaDoTempo da ocorrência', () => {
  it('só o que aconteceu: um alarme aberto sem OS tem um passo, sem passos futuros', () => {
    montar([[mudanca('abriu', '2026-12-01T04:39:27Z')], 'maquina', null])
    expect(passos()).toHaveLength(1)
    expect(passos()[0]).toContain('Alarme aberto')
    expect(passos()[0]).toContain(formatarDataHora('2026-12-01T04:39:27Z'))
    expect(screen.queryByText(/assumida|concluída|Retorno/i)).not.toBeInTheDocument()
  })

  it('história completa, na ordem do relógio, com quem assumiu e o retorno do técnico', () => {
    montar([
      [
        mudanca('abriu', '2026-12-01T04:39:27Z'),
        mudanca('reconhecido', '2026-12-01T04:39:40Z', { usuario: 'Ana' }),
        mudanca('normalizou', '2026-12-01T04:41:00Z'),
      ],
      'maquina',
      ordemDeTeste({
        status: 'concluida',
        aberta_em: '2026-12-01T04:39:28Z',
        assumida_em: '2026-12-01T04:40:00Z',
        concluida_em: '2026-12-01T04:42:00Z',
        responsavel: 'Bruno',
        retorno_tecnico: 'confirmada',
        comentario_tecnico: 'base reapertada',
        condicao_encontrada: 'desbalanceamento',
      }),
    ])
    const textos = passos()
    expect(textos.map((t) => t.replace(/\d\d\/\d\d \d\d:\d\d:\d\d.*$/, ''))).toEqual([
      'Alarme aberto',
      'OS-2026-0025 aberta',
      'Reconhecido por Ana',
      'Assumida por Bruno',
      'Voltou ao normal',
      'Retorno do técnico: confirmada: havia problema',
      'OS concluída',
    ])
    expect(textos[1]).toContain('por severidade acumulada')
    expect(textos[5]).toContain('encontrado: desbalanceamento · base reapertada')
    for (const t of textos) expect(t).toMatch(/\d\d\/\d\d \d\d:\d\d:\d\d/)
  })

  it('concluir sem assumir não inventa o passo "assumida" (a API grava a mesma hora)', () => {
    montar([
      [mudanca('abriu', '2026-12-01T04:39:27Z')],
      'maquina',
      ordemDeTeste({
        status: 'concluida',
        assumida_em: '2026-12-01T04:42:00Z',
        concluida_em: '2026-12-01T04:42:00Z',
        responsavel: 'Bruno',
        retorno_tecnico: 'rejeitada',
      }),
    ])
    expect(passos().join('\n')).not.toContain('Assumida')
    expect(passos().join('\n')).toContain('Retorno do técnico: rejeitada: falso positivo')
  })

  it('idas e voltas de nível não enchem a história, mas são contadas', () => {
    montar([
      [
        mudanca('abriu', '2026-12-01T04:39:00Z', { nivel: 'atencao' }),
        mudanca('piorou', '2026-12-01T04:39:30Z', { nivel: 'alarme' }),
        mudanca('melhorou', '2026-12-01T04:40:00Z', { nivel: 'atencao' }),
        mudanca('piorou', '2026-12-01T04:40:30Z', { nivel: 'alarme' }),
      ],
      'maquina',
      null,
    ])
    expect(passos().map((t) => t.split(/\d\d\//)[0])).toEqual([
      'Aberto em atenção',
      'Piorou para alarme',
    ])
    expect(screen.getByText(/mudanças de nível/)).toHaveTextContent('Mais 2 mudanças de nível')
  })

  it('supressão mostra quem, o motivo e o fim na hora local, não em ISO', () => {
    montar([
      [
        mudanca('abriu', '2026-12-01T04:39:00Z'),
        mudanca('suprimido', '2026-12-01T04:40:00Z', {
          usuario: 'Ana',
          detalhe: 'manutenção ao lado (até 2026-12-01T05:40:00.123456Z)',
        }),
      ],
      'maquina',
      null,
    ])
    const suprimido = passos()[1] ?? ''
    expect(suprimido).toContain('Suprimido por Ana')
    expect(suprimido).toContain(`até ${formatarDataHora('2026-12-01T05:40:00.123Z')}`)
    expect(suprimido).not.toContain('T05:40')
  })

  it('alerta de instrumento abre com o nome próprio e a forma de instrumento', () => {
    const { container } = montar([
      [mudanca('abriu', '2026-12-01T04:39:00Z', { nivel: 'atencao', detalhe: 'sinal caiu' })],
      'instrumento',
      null,
    ])
    expect(passos()[0]).toContain('Alerta de instrumento aberto')
    expect(container.querySelector('li svg')).toHaveAttribute('data-forma', 'instrumento')
  })
})
