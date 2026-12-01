import { screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { porQueDisparou } from '@/dominio/ocorrencia'
import { definirFonte } from '@/estado/preferencias'
import { ligarApiFalsa } from '@/testes/apiFalsa'
import { montarComRotas } from '@/testes/comRotas'
import { alarmeDeTeste, mudanca, ordemDeTeste } from '@/testes/ocorrencias'

vi.mock('@/api/sessao', async (importar) => ({
  ...(await importar<typeof import('@/api/sessao')>()),
  useSessao: () => ({
    fase: 'autenticada',
    token: 'teste',
    expiraEm: '',
    usuario: { id: 1, nome: 'Teste', papel: 'ADMIN', email: 't@exemplo.com', ativo: true },
  }),
}))
vi.mock('@/api/eventos', async (importar) => ({
  ...(await importar<typeof import('@/api/eventos')>()),
  assinarEventos: () => () => undefined,
}))
// o gráfico desenha em canvas (uPlot), que o jsdom não tem: aqui basta saber o que ele recebeu
vi.mock('@/componentes/instrumento/GraficoTendencia', () => ({
  GraficoTendencia: ({ descricao }: { descricao: string }) => (
    <div role="img" aria-label={descricao} />
  ),
}))

import { TelaDetalheAlerta } from './TelaDetalheAlerta'

beforeEach(() => definirFonte('simulado'))
afterEach(() => {
  vi.unstubAllGlobals()
  definirFonte('real')
})

describe('"por que disparou" só com o que a API manda', () => {
  it('ativo: quantas vezes a variação normal, o z exato e o pior momento', () => {
    const p = porQueDisparou(alarmeDeTeste({ z: 29.2, pior_z: 590.1 }))
    expect(p.frase).toBe(
      '2X do ponto B está 29× acima da variação normal (z 29,2); o pior momento do alarme chegou a z 590,1.',
    )
    expect(p.sobreOPior).toContain('a API não diz em qual medida')
  })

  it('quando o pior é o de agora, não conta outro momento', () => {
    expect(porQueDisparou(alarmeDeTeste({ z: 7.04, pior_z: 7.04 })).frase).toBe(
      '2X do ponto B está 7,0× acima da variação normal (z 7,0); é o pior momento do alarme até aqui.',
    )
  })

  it('depois de voltar ao normal, não diz "está": o z é o da última medida antes da volta', () => {
    const p = porQueDisparou(
      alarmeDeTeste({
        estado: 'normalizado_nao_reconhecido',
        normalizado_em: '2026-12-01T05:00:00Z',
        z: 0.5,
        pior_z: 590.1,
      }),
    )
    expect(p.frase).toBe(
      'O alarme saiu do normal e voltou. No pior momento chegou a z 590,1 (590× acima da variação normal). Na última medida antes de voltar, 2X do ponto B estava com z 0,5.',
    )
    expect(p.frase).not.toContain('está')
  })

  it('alerta de instrumento usa o motivo da API', () => {
    expect(
      porQueDisparou(
        alarmeDeTeste({ tipo: 'instrumento', z: null, explicacao: 'Sensor B: sumiu do envio.' }),
      ).frase,
    ).toBe('Sensor B: sumiu do envio.')
  })
})

describe('Detalhe do alarme', () => {
  it('topo, ação em destaque, motivo, linha do tempo, gráfico e detalhes técnicos recolhidos', async () => {
    ligarApiFalsa({
      alarmes: [alarmeDeTeste()],
      ordens: [],
      historicos: { 63: [mudanca('abriu', '2026-12-01T04:39:27Z')] },
    })
    montarComRotas(() => <TelaDetalheAlerta id={63} />)
    const topo = await screen.findByRole('region', { name: 'Resumo da ocorrência' })
    expect(within(topo).getByRole('heading', { level: 1 })).toHaveTextContent('TORNO-01 · ponto B')
    expect(topo).toHaveTextContent('ALARME')
    expect(topo).toHaveTextContent('ferramenta e porta-ferramenta')
    expect(topo).toHaveTextContent('Prioridadealta')
    expect(topo).toHaveTextContent('Sem ordem de serviço ligada a este alarme.')
    expect(within(topo).getByRole('button', { name: /Segure para reconhecer/ })).toHaveAttribute(
      'data-variante',
      'principal',
    )
    expect(screen.getByRole('region', { name: 'Ação recomendada' })).toHaveTextContent(
      'Conferir o estado da ferramenta',
    )
    expect(screen.getByRole('region', { name: 'Por que disparou' })).toHaveTextContent(
      '2X do ponto B está 29× acima da variação normal (z 29,2)',
    )
    expect(screen.getByRole('list', { name: 'Linha do tempo da ocorrência' })).toBeInTheDocument()
    expect(
      await screen.findByRole('img', { name: '2X do ponto B no período do alarme' }),
    ).toBeInTheDocument()
    const tecnicos = screen.getByText('Detalhes técnicos').closest('details')
    expect(tecnicos).not.toHaveAttribute('open')
    expect(
      within(tecnicos as HTMLElement).getByRole('region', {
        name: 'Segunda opinião',
        hidden: true,
      }),
    ).toBeInTheDocument()
  })

  it('com OS: a ficha leva à OS, a ação é a da OS (uma vez só) e a história é a mesma', async () => {
    ligarApiFalsa({
      alarmes: [alarmeDeTeste({ ordem_servico_id: 25 })],
      ordens: [
        ordemDeTeste({
          status: 'em_andamento',
          responsavel: 'Bruno',
          assumida_em: '2026-12-01T04:40:00Z',
          acao_recomendada: 'Ação gravada na abertura da OS.',
        }),
      ],
      historicos: { 63: [mudanca('abriu', '2026-12-01T04:39:27Z')] },
    })
    montarComRotas(() => <TelaDetalheAlerta id={63} />)
    expect(
      await screen.findByRole('link', { name: 'Ordem de serviço OS-2026-0025, assumida' }),
    ).toHaveAttribute('href', '/ordens/25')
    const acao = await screen.findByRole('region', { name: 'Ação recomendada' })
    expect(acao).toHaveTextContent('Ação gravada na abertura da OS.')
    expect(screen.getAllByRole('region', { name: 'Ação recomendada' })).toHaveLength(1)
    // a ação atual do alarme, diferente da da OS, só aparece nos detalhes recolhidos
    expect(acao).not.toHaveTextContent('reduzir o avanço')
    const linha = screen.getByRole('list', { name: 'Linha do tempo da ocorrência' })
    await waitFor(() => expect(linha).toHaveTextContent('Assumida por Bruno'))
    expect(linha).toHaveTextContent('OS-2026-0025 aberta')
  })
})
