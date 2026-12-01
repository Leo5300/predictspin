import { screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { definirFonte } from '@/estado/preferencias'
import { useListasDeOcorrencias } from '@/hooks/useListasDeOcorrencias'
import { ligarApiFalsa, type DadosDaApi } from '@/testes/apiFalsa'
import { montarComRotas } from '@/testes/comRotas'
import { alarmeDeTeste, ordemDeTeste } from '@/testes/ocorrencias'

vi.mock('@/api/sessao', async (importar) => ({
  ...(await importar<typeof import('@/api/sessao')>()),
  useSessao: () => ({
    fase: 'autenticada',
    token: 'teste',
    expiraEm: '',
    usuario: { id: 1, nome: 'Teste', papel: 'OPERADOR', email: 't@exemplo.com', ativo: true },
  }),
}))

import { FaixaDeResumo, OcorrenciasAtivas } from './Ocorrencias'

function Tela() {
  const listas = useListasDeOcorrencias(true)
  return (
    <>
      <FaixaDeResumo listas={listas} />
      <OcorrenciasAtivas listas={listas} />
    </>
  )
}

beforeEach(() => definirFonte('simulado'))
afterEach(() => {
  vi.unstubAllGlobals()
  definirFonte('real')
})

const resumo = (nome: string) => screen.getByTestId(`resumo-${nome}`)

describe('visão geral: resumo e ocorrências ativas', () => {
  it('cada número vem do total da API e leva à aba certa', async () => {
    const dados: DadosDaApi = {
      alarmes: [
        alarmeDeTeste({ id: 1, ponto: 'A', criado_em: '2026-12-01T03:00:00Z' }),
        alarmeDeTeste({ id: 2, estado: 'ativo_reconhecido', nivel: 'atencao' }),
        alarmeDeTeste({
          id: 3,
          estado: 'normalizado_nao_reconhecido',
          normalizado_em: '2026-12-01T05:00:00Z',
        }),
      ],
      ordens: [
        ordemDeTeste({ id: 25, status: 'aberta' }),
        ordemDeTeste({ id: 26, status: 'concluida' }),
      ],
    }
    ligarApiFalsa(dados)
    montarComRotas(() => <Tela />)
    await waitFor(() => expect(resumo('Alarmes ativos')).toHaveTextContent('2'))
    expect(resumo('Alarmes ativos')).toHaveAttribute('href', '/alarmes?aba=ativos')
    expect(resumo('Aguardando reconhecimento')).toHaveTextContent('2')
    expect(resumo('Aguardando reconhecimento')).toHaveAttribute('href', '/alarmes?aba=reconhecer')
    await waitFor(() => expect(resumo('OS abertas')).toHaveTextContent('1'))
    expect(resumo('OS abertas')).toHaveAttribute('href', '/alarmes?aba=os')
    // as duas ativas são do mesmo torno
    expect(resumo('Máquinas fora do normal')).toHaveTextContent('1')
    // há alarme ativo: forma e cor de alarme só neste número
    expect(resumo('Alarmes ativos').querySelector('svg')).toHaveAttribute('data-forma', 'alarme')
    expect(resumo('OS abertas').querySelector('svg')).toBeNull()

    const lista = screen.getByRole('list', { name: 'Ocorrências ativas' })
    expect(within(lista).getAllByTestId('linha-alarme')).toHaveLength(2)
    // o operador também reconhece (qualquer usuário)
    expect(
      within(lista).getByRole('button', { name: /Segure para reconhecer: alarme 1/ }),
    ).toBeInTheDocument()
  })

  it('sem nada ativo: números neutros e quando o último voltou ao normal', async () => {
    ligarApiFalsa({
      alarmes: [
        alarmeDeTeste({
          id: 9,
          estado: 'encerrado',
          // 3 h e 2 min: o relógio da tela anda de 5 em 5 s e não pode cair abaixo de 3 h
          normalizado_em: new Date(Date.now() - 3 * 3600_000 - 120_000).toISOString(),
        }),
      ],
      ordens: [],
    })
    montarComRotas(() => <Tela />)
    expect(await screen.findByText('Nenhum alarme ativo.')).toBeInTheDocument()
    expect(screen.getByText('O último voltou ao normal há 3 h.')).toBeInTheDocument()
    expect(resumo('Alarmes ativos')).toHaveTextContent('0')
    expect(resumo('Alarmes ativos').querySelector('svg')).toBeNull()
  })
})
