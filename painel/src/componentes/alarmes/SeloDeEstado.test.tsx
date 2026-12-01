import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { ROTULO_DO_SELO, seloDaOs, seloDoAlarme, type EstadoDoSelo } from '@/dominio/ocorrencia'

import { CAMINHOS_DO_SELO } from './formasDoSelo'
import { FaixaDeEstado, SeloDeEstado } from './SeloDeEstado'

const ESTADOS = Object.keys(ROTULO_DO_SELO) as EstadoDoSelo[]

describe('SeloDeEstado', () => {
  it.each(ESTADOS)('%s: texto e forma própria (o estado se lê sem a cor)', (estado) => {
    const { container } = render(<SeloDeEstado estado={estado} />)
    const selo = container.querySelector(`[data-selo="${estado}"]`)
    expect(selo).toHaveTextContent(ROTULO_DO_SELO[estado])
    const forma = selo?.querySelector('svg')
    expect(forma).toHaveAttribute('aria-hidden', 'true')
    expect(forma).toHaveAttribute('data-forma', estado)
    expect(forma?.querySelectorAll('path')).toHaveLength(CAMINHOS_DO_SELO[estado].length)
  })

  it('os dez estados têm desenhos diferentes', () => {
    const desenhos = new Set(ESTADOS.map((e) => CAMINHOS_DO_SELO[e].join('|')))
    expect(desenhos.size).toBe(ESTADOS.length)
    expect(ESTADOS).toHaveLength(10)
  })

  it('cor só no desvio: alarme, atenção e instrumento; o resto é neutro (ISA-101)', () => {
    for (const estado of ESTADOS) {
      const { container, unmount } = render(<SeloDeEstado estado={estado} />)
      const classes = container.firstElementChild?.getAttribute('class') ?? ''
      const colorido = /\bbg-(alarme|atencao)\b/.test(classes)
      expect(colorido, estado).toBe(['alarme', 'atencao', 'instrumento'].includes(estado))
      unmount()
    }
  })

  it('usa texto de 14 px na linha e de 16 px no topo (nada abaixo de 14 px)', () => {
    const { rerender } = render(<SeloDeEstado estado="alarme" />)
    expect(screen.getByText('ALARME')).toHaveClass('text-comum')
    rerender(<SeloDeEstado estado="alarme" tamanho="topo" />)
    expect(screen.getByText('ALARME')).toHaveClass('text-chave')
  })

  it('a faixa é decorativa para o leitor de tela e só pisca quando pedem', () => {
    const { container, rerender } = render(<FaixaDeEstado estado="alarme" />)
    const faixa = container.firstElementChild
    expect(faixa).toHaveAttribute('aria-hidden', 'true')
    expect(faixa).not.toHaveAttribute('data-piscando')
    rerender(<FaixaDeEstado estado="alarme" piscando />)
    expect(container.firstElementChild).toHaveAttribute('data-piscando', 'true')
    expect(container.querySelector('svg')?.getAttribute('class')).toContain('motion-safe:animate')
  })
})

describe('estado do selo a partir do que a API mandou', () => {
  it('alarme ativo mostra o nível; os outros estados mostram o próprio estado', () => {
    const base = { nivel: 'alarme', tipo: 'maquina' } as const
    expect(seloDoAlarme({ ...base, estado: 'ativo_nao_reconhecido' })).toBe('alarme')
    expect(seloDoAlarme({ ...base, estado: 'ativo_reconhecido', nivel: 'atencao' })).toBe('atencao')
    expect(seloDoAlarme({ ...base, estado: 'ativo_reconhecido', tipo: 'instrumento' })).toBe(
      'instrumento',
    )
    expect(seloDoAlarme({ ...base, estado: 'normalizado_nao_reconhecido' })).toBe('normalizado')
    expect(seloDoAlarme({ ...base, estado: 'suprimido' })).toBe('suprimido')
    expect(seloDoAlarme({ ...base, estado: 'encerrado' })).toBe('encerrado')
  })

  it('OS em andamento aparece como assumida', () => {
    expect(seloDaOs({ status: 'aberta' })).toBe('aberta')
    expect(seloDaOs({ status: 'em_andamento' })).toBe('assumida')
    expect(seloDaOs({ status: 'concluida' })).toBe('concluida')
    expect(seloDaOs({ status: 'cancelada' })).toBe('cancelada')
  })
})
