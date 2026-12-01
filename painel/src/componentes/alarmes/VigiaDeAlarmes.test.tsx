import { act, screen, waitFor } from '@testing-library/react'
import { toast } from 'sonner'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { definirFonte } from '@/estado/preferencias'
import { ligarApiFalsa, type DadosDaApi } from '@/testes/apiFalsa'
import { montarComRotas } from '@/testes/comRotas'
import { alarmeDeTeste } from '@/testes/ocorrencias'

import { IndicadorDeNaoReconhecidos } from './IndicadorDeNaoReconhecidos'
import { VigiaDeAlarmes } from './VigiaDeAlarmes'

vi.mock('sonner', () => ({ toast: vi.fn() }))

beforeEach(() => {
  vi.mocked(toast).mockClear()
  definirFonte('simulado')
})
afterEach(() => {
  vi.unstubAllGlobals()
  definirFonte('real')
})

function montar(dados: DadosDaApi) {
  const api = ligarApiFalsa(dados)
  const tela = montarComRotas(() => (
    <>
      <IndicadorDeNaoReconhecidos />
      <VigiaDeAlarmes />
    </>
  ))
  /** Como o evento ao vivo ou a consulta periódica: refaz as listas. */
  const refazer = () => act(() => tela.cliente.invalidateQueries({ queryKey: ['alarmes'] }))
  /** A primeira leitura das duas listas chegou (antes dela, nada é "novo"). */
  const primeiraLeitura = () =>
    waitFor(() => {
      const listas = tela.cliente.getQueryCache().findAll({ queryKey: ['alarmes'] })
      expect(listas.length).toBeGreaterThanOrEqual(2)
      expect(listas.every((l) => l.state.status === 'success')).toBe(true)
    })
  return { api, ...tela, refazer, primeiraLeitura }
}

describe('vigia de alarmes novos em qualquer tela', () => {
  it('o que já estava não abre aviso; o indicador mostra quantos esperam reconhecimento', async () => {
    montar({
      alarmes: [
        alarmeDeTeste({ id: 5 }),
        alarmeDeTeste({ id: 4, estado: 'normalizado_nao_reconhecido' }),
      ],
      ordens: [],
    })
    const indicador = await screen.findByTestId('indicador-nao-reconhecidos')
    expect(indicador).toHaveTextContent('2 alarmes não reconhecidos')
    expect(indicador).toHaveAttribute('href', '/alarmes?aba=reconhecer')
    expect(indicador).toHaveAttribute('data-pior', 'alarme')
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  })

  it('alarme novo abre o aviso e anuncia, sem reconhecer nada', async () => {
    const dados: DadosDaApi = { alarmes: [alarmeDeTeste({ id: 5 })], ordens: [] }
    const { api, refazer } = montar(dados)
    await screen.findByTestId('indicador-nao-reconhecidos')
    dados.alarmes.push(alarmeDeTeste({ id: 6, ponto: 'C' }))
    await refazer()
    const caixa = await screen.findByRole('alertdialog')
    expect(caixa).toHaveAccessibleName('ALARME · TORNO-01 · ponto C')
    expect(screen.getByTestId('anuncio-alarme')).toHaveTextContent(
      'Alarme novo: TORNO-01, ponto C.',
    )
    expect(api.pedidosPara('/reconhecer', 'POST')).toHaveLength(0)
    expect(screen.getByTestId('indicador-nao-reconhecidos')).toHaveTextContent('2 alarmes')
  })

  it('atenção é só aviso discreto, e ensaio de condição também', async () => {
    const dados: DadosDaApi = { alarmes: [], ordens: [] }
    const { refazer, primeiraLeitura } = montar(dados)
    await primeiraLeitura()
    dados.alarmes.push(
      alarmeDeTeste({ id: 7, nivel: 'atencao', ponto: 'A' }),
      alarmeDeTeste({
        id: 8,
        durante_ensaio_de_condicao: true,
        condicao_ensaio: 'desbalanceamento',
      }),
    )
    await refazer()
    await waitFor(() => expect(toast).toHaveBeenCalledTimes(2))
    expect(vi.mocked(toast).mock.calls[0]?.[0]).toBe('ATENÇÃO · TORNO-01 · ponto A · SIM')
    expect(vi.mocked(toast).mock.calls[1]?.[1]).toMatchObject({
      description: expect.stringContaining('durante ensaio de condição') as unknown,
    })
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  })

  it('vários seguidos: uma caixa só com "+1 novo"; reconhecido em outro lugar sai da fila', async () => {
    const dados: DadosDaApi = { alarmes: [], ordens: [] }
    const { refazer, primeiraLeitura } = montar(dados)
    await primeiraLeitura()
    dados.alarmes.push(alarmeDeTeste({ id: 9, ponto: 'A' }), alarmeDeTeste({ id: 10 }))
    await refazer()
    await screen.findByRole('alertdialog')
    expect(screen.getAllByRole('alertdialog')).toHaveLength(1)
    expect(screen.getByRole('alertdialog')).toHaveTextContent('+1 novo')
    // o primeiro foi reconhecido (por outra pessoa, ou na própria lista)
    const primeiro = dados.alarmes[0]
    if (primeiro) primeiro.estado = 'ativo_reconhecido'
    await refazer()
    await waitFor(() =>
      expect(screen.getByRole('alertdialog')).toHaveAccessibleName('ALARME · TORNO-01 · ponto B'),
    )
    expect(screen.getByRole('alertdialog')).not.toHaveTextContent('novo')
  })

  it('só normalizados esperando: indicador neutro, sem cor de alarme', async () => {
    montar({
      alarmes: [alarmeDeTeste({ id: 3, estado: 'normalizado_nao_reconhecido' })],
      ordens: [],
    })
    const indicador = await screen.findByTestId('indicador-nao-reconhecidos')
    expect(indicador).toHaveAttribute('data-pior', 'normalizado')
    expect(indicador.className).not.toContain('bg-alarme')
    expect(indicador).toHaveTextContent('1 alarme não reconhecido')
  })
})
