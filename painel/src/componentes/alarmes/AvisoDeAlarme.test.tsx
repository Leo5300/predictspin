import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { alarmeDeTeste, ordemDeTeste } from '@/testes/ocorrencias'

import { AvisoDeAlarme } from './AvisoDeAlarme'

type Parte = Partial<Parameters<typeof AvisoDeAlarme>[0]>

function props(parte: Parte = {}) {
  return {
    alarme: alarmeDeTeste(),
    posicao: 1,
    total: 1,
    duracaoS: 15,
    rodada: 1,
    aoVerAlarme: vi.fn(),
    aoFechar: vi.fn(),
    aoAnterior: vi.fn(),
    aoProximo: vi.fn(),
    ...parte,
  }
}

const aviso = () => screen.getByRole('alertdialog')
function passar(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms)
  })
}

beforeEach(() => {
  vi.useFakeTimers({
    toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'performance', 'Date'],
  })
})
afterEach(() => {
  vi.useRealTimers()
})

describe('aviso de alarme novo', () => {
  it('aparece como alertdialog não modal, com título, motivo, ação e SIM', () => {
    render(<AvisoDeAlarme {...props()} />)
    const caixa = aviso()
    expect(caixa).toHaveAttribute('aria-modal', 'false')
    expect(caixa).toHaveAccessibleName('ALARME · TORNO-01 · ponto B')
    expect(caixa).toHaveAccessibleDescription(
      /2X fora do normal · pior z do alarme 590,1.*Conferir o estado da ferramenta/,
    )
    expect(caixa).toHaveTextContent('SIM')
    expect(screen.getByRole('button', { name: 'Ver alarme' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Ver OS' })).not.toBeInTheDocument()
  })

  it('com OS: "Ver OS" e a ação recomendada da OS', () => {
    const aoVerOs = vi.fn()
    render(
      <AvisoDeAlarme
        {...props({ aoVerOs, ordem: ordemDeTeste({ acao_recomendada: 'Ação da OS.' }) })}
      />,
    )
    expect(aviso()).toHaveTextContent('Ação da OS.')
    fireEvent.click(screen.getByRole('button', { name: 'Ver OS' }))
    expect(aoVerOs).toHaveBeenCalledOnce()
  })

  it('não reconhece: não há botão de reconhecer e o aviso diz isso', () => {
    render(<AvisoDeAlarme {...props()} />)
    expect(screen.queryByRole('button', { name: /reconhecer/i })).not.toBeInTheDocument()
    expect(aviso()).toHaveTextContent('não reconhece o alarme')
  })

  it('fecha sozinho depois do tempo, com a barra à vista', () => {
    const p = props()
    render(<AvisoDeAlarme {...p} />)
    expect(screen.getByTestId('aviso-tempo')).toHaveTextContent('fecha sozinho em 15 s')
    expect(screen.getByTestId('aviso-barra')).toHaveStyle({ animationDuration: '15s' })
    passar(14_900)
    expect(p.aoFechar).not.toHaveBeenCalled()
    passar(200)
    expect(p.aoFechar).toHaveBeenCalledOnce()
  })

  it('o mouse em cima pausa o tempo e a barra', () => {
    const p = props()
    render(<AvisoDeAlarme {...p} />)
    passar(10_000)
    fireEvent.pointerEnter(aviso())
    passar(60_000)
    expect(p.aoFechar).not.toHaveBeenCalled()
    expect(screen.getByTestId('aviso-barra')).toHaveStyle({ animationPlayState: 'paused' })
    expect(screen.getByTestId('aviso-tempo')).toHaveTextContent('(pausado)')
    fireEvent.pointerLeave(aviso())
    passar(4_900)
    expect(p.aoFechar).not.toHaveBeenCalled()
    passar(200)
    expect(p.aoFechar).toHaveBeenCalledOnce()
  })

  it('o foco dentro dele também pausa (teclado)', () => {
    const p = props()
    render(<AvisoDeAlarme {...p} />)
    act(() => screen.getByRole('button', { name: 'Ver alarme' }).focus())
    passar(60_000)
    expect(p.aoFechar).not.toHaveBeenCalled()
  })

  it('tempo 0: fica até a pessoa fechar', () => {
    const p = props({ duracaoS: 0 })
    render(<AvisoDeAlarme {...p} />)
    passar(10 * 60_000)
    expect(p.aoFechar).not.toHaveBeenCalled()
    expect(aviso()).toHaveTextContent('fica até você fechar')
  })

  it('aparece sem tirar o foco de quem está digitando', () => {
    const { rerender } = render(<input aria-label="Comentário" />)
    const campo = screen.getByRole('textbox', { name: 'Comentário' })
    act(() => campo.focus())
    rerender(
      <>
        <input aria-label="Comentário" />
        <AvisoDeAlarme {...props()} />
      </>,
    )
    expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'Comentário' }))
  })

  it('o primeiro Tab leva ao aviso e, saindo dele, o foco volta para onde estava', () => {
    render(
      <>
        <input aria-label="Comentário" />
        <AvisoDeAlarme {...props()} />
      </>,
    )
    const campo = screen.getByRole('textbox', { name: 'Comentário' })
    act(() => campo.focus())
    fireEvent.keyDown(campo, { key: 'Tab' })
    const ver = screen.getByRole('button', { name: 'Ver alarme' })
    expect(document.activeElement).toBe(ver)
    // voltando para trás no primeiro botão, sai do aviso para o campo
    fireEvent.keyDown(ver, { key: 'Tab', shiftKey: true })
    expect(document.activeElement).toBe(campo)
    // e o próximo Tab segue o caminho normal (o aviso não puxa de novo)
    const evento = fireEvent.keyDown(campo, { key: 'Tab' })
    expect(evento).toBe(true)
    expect(document.activeElement).toBe(campo)
  })

  it('Esc fecha, de qualquer lugar, e devolve o foco se ele estava no aviso', () => {
    const p = props()
    render(
      <>
        <input aria-label="Comentário" />
        <AvisoDeAlarme {...p} />
      </>,
    )
    const campo = screen.getByRole('textbox', { name: 'Comentário' })
    act(() => campo.focus())
    fireEvent.keyDown(campo, { key: 'Tab' })
    fireEvent.keyDown(document.activeElement ?? campo, { key: 'Escape' })
    expect(p.aoFechar).toHaveBeenCalledOnce()
    expect(document.activeElement).toBe(campo)
  })

  it('vários: um por vez, com "+2 novos" e navegação', () => {
    const p = props({ total: 3 })
    render(<AvisoDeAlarme {...p} />)
    expect(screen.getAllByRole('alertdialog')).toHaveLength(1)
    expect(aviso()).toHaveTextContent('+2 novos')
    expect(aviso()).toHaveTextContent('1 de 3')
    expect(screen.getByRole('button', { name: 'Aviso anterior' })).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: 'Próximo aviso' }))
    expect(p.aoProximo).toHaveBeenCalledOnce()
  })

  it('com "reduzir movimento", nada anima: a barra some e o número fica', () => {
    render(<AvisoDeAlarme {...props()} />)
    // o jsdom não avalia media queries: confere que toda animação é só motion-safe e que a barra sai
    expect(aviso().className).toContain('motion-safe:animate-')
    expect(aviso().className).not.toMatch(/(?<!motion-safe:)animate-\[/)
    const barra = screen.getByTestId('aviso-barra')
    expect(barra.className).toContain('motion-safe:animate-')
    expect(barra.parentElement?.className).toContain('motion-reduce:hidden')
    expect(screen.getByTestId('aviso-tempo')).toHaveTextContent('15 s')
  })
})
