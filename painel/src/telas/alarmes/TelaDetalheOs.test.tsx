import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { definirFonte } from '@/estado/preferencias'
import { ligarApiFalsa } from '@/testes/apiFalsa'
import { montarComRotas } from '@/testes/comRotas'
import { alarmeDeTeste, mudanca, ordemDeTeste } from '@/testes/ocorrencias'

const sessao = vi.hoisted((): { papel: 'ADMIN' | 'TECNICO' | 'OPERADOR' } => ({
  papel: 'TECNICO',
}))

vi.mock('@/api/sessao', async (importar) => ({
  ...(await importar<typeof import('@/api/sessao')>()),
  useSessao: () => ({
    fase: 'autenticada',
    token: 'teste',
    expiraEm: '',
    usuario: { id: 1, nome: 'Teste', papel: sessao.papel, email: 't@exemplo.com', ativo: true },
  }),
}))
vi.mock('@/api/eventos', async (importar) => ({
  ...(await importar<typeof import('@/api/eventos')>()),
  assinarEventos: () => () => undefined,
}))

import { TelaDetalheOs } from './TelaDetalheOs'

beforeEach(() => {
  sessao.papel = 'TECNICO'
  definirFonte('simulado')
})
afterEach(() => {
  vi.unstubAllGlobals()
  definirFonte('real')
})

const historicos = { 63: [mudanca('abriu', '2026-12-01T04:39:27Z')] }

describe('Detalhe da OS', () => {
  it('mesmo topo do alarme, origem, ação, a mesma história e a severidade traduzida', async () => {
    ligarApiFalsa({
      alarmes: [alarmeDeTeste({ ordem_servico_id: 25 })],
      ordens: [ordemDeTeste()],
      historicos,
    })
    montarComRotas(() => <TelaDetalheOs id={25} />)
    const topo = await screen.findByRole('region', { name: 'Resumo da ocorrência' })
    expect(within(topo).getByRole('heading', { level: 1 })).toHaveTextContent('TORNO-01 · ponto B')
    expect(topo).toHaveTextContent('ABERTA')
    expect(topo).toHaveTextContent('OS-2026-0025')
    expect(topo).toHaveTextContent('sem responsável')
    await waitFor(() => expect(topo).toHaveTextContent('severidade alta650 z·s'))
    expect(
      await within(topo).findByRole('link', {
        name: 'Alarme 63 de origem: ponto B, 2X, alarme',
      }),
    ).toHaveAttribute('href', '/alarmes/63')
    expect(screen.getByRole('region', { name: 'Ação recomendada' })).toHaveTextContent(
      'Conferir o estado da ferramenta',
    )
    const linha = screen.getByRole('list', { name: 'Linha do tempo da ocorrência' })
    await waitFor(() => expect(linha).toHaveTextContent('Alarme aberto'))
    expect(linha).toHaveTextContent('OS-2026-0025 aberta')
  })

  it('aberta: "Assumir OS" é a ação primária e "Concluir OS" fica secundária', async () => {
    const api = ligarApiFalsa({
      alarmes: [alarmeDeTeste({ ordem_servico_id: 25 })],
      ordens: [ordemDeTeste()],
      historicos,
    })
    montarComRotas(() => <TelaDetalheOs id={25} />)
    const assumir = await screen.findByRole('button', { name: 'Assumir OS' })
    const concluir = screen.getByRole('button', { name: 'Concluir OS' })
    expect(assumir.className).toContain('bg-acao')
    expect(concluir.className).not.toContain('bg-acao')
    fireEvent.click(assumir)
    await waitFor(() => expect(api.pedidosPara('/assumir', 'POST')).toHaveLength(1))
  })

  it('concluída: o resultado no lugar do formulário', async () => {
    ligarApiFalsa({
      alarmes: [alarmeDeTeste({ estado: 'encerrado', ordem_servico_id: 25 })],
      ordens: [
        ordemDeTeste({
          status: 'concluida',
          responsavel: 'Bruno',
          concluida_em: '2026-12-01T05:00:00Z',
          assumida_em: '2026-12-01T04:50:00Z',
          retorno_tecnico: 'confirmada',
          condicao_encontrada: 'desbalanceamento',
          comentario_tecnico: 'base reapertada',
        }),
      ],
      historicos,
    })
    montarComRotas(() => <TelaDetalheOs id={25} />)
    const resultado = await screen.findByRole('region', { name: 'Resultado' })
    expect(resultado).toHaveTextContent('confirmada: havia problema')
    expect(resultado).toHaveTextContent('desbalanceamento')
    expect(resultado).toHaveTextContent('base reapertada')
    expect(screen.queryByRole('button', { name: /Concluir OS|Assumir/ })).not.toBeInTheDocument()
    const linha = screen.getByRole('list', { name: 'Linha do tempo da ocorrência' })
    await waitFor(() => expect(linha).toHaveTextContent('OS concluída'))
    expect(linha).toHaveTextContent('Assumida por Bruno')
    expect(linha).toHaveTextContent('Retorno do técnico: confirmada: havia problema')
  })

  it('o operador vê, mas não assume nem conclui', async () => {
    sessao.papel = 'OPERADOR'
    ligarApiFalsa({ alarmes: [alarmeDeTeste()], ordens: [ordemDeTeste()], historicos })
    montarComRotas(() => <TelaDetalheOs id={25} />)
    expect(
      await screen.findByText('Só técnico ou administrador assume e conclui a ordem de serviço.'),
    ).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Concluir OS|Assumir/ })).not.toBeInTheDocument()
  })
})
