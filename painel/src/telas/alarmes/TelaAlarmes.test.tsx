import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { Aba } from '@/dominio/ocorrencia'
import { definirFonte } from '@/estado/preferencias'
import { ligarApiFalsa } from '@/testes/apiFalsa'
import { montarComRotas } from '@/testes/comRotas'
import { alarmeDeTeste, ordemDeTeste } from '@/testes/ocorrencias'

const sessao = vi.hoisted((): { papel: 'ADMIN' | 'TECNICO' | 'OPERADOR' } => ({
  papel: 'ADMIN',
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

import { TelaAlarmes } from './TelaAlarmes'

/** A aba vem da rota; aqui um estado faz o papel dela. */
function ComAba({ inicial }: { inicial: Aba }) {
  const [aba, setAba] = useState<Aba>(inicial)
  return <TelaAlarmes aba={aba} aoTrocarAba={setAba} />
}

const minutosAtras = (min: number) => new Date(Date.now() - min * 60_000).toISOString()

function dados() {
  return {
    alarmes: [
      alarmeDeTeste({ id: 66, ponto: 'C', metrica: 'o3x', criado_em: minutosAtras(2) }),
      alarmeDeTeste({
        id: 63,
        ponto: 'B',
        estado: 'ativo_reconhecido',
        reconhecido_em: minutosAtras(1),
        reconhecido_por: 'Ana',
        criado_em: minutosAtras(30),
        ordem_servico_id: 25,
      }),
      // mesmo ponto e mesmo intervalo do 66: o mesmo acontecimento por outra medida
      alarmeDeTeste({
        id: 64,
        ponto: 'C',
        metrica: 'vel_rms_mm_s',
        estado: 'normalizado_nao_reconhecido',
        criado_em: minutosAtras(6),
        normalizado_em: minutosAtras(4),
      }),
      alarmeDeTeste({
        id: 10,
        ponto: 'A',
        estado: 'encerrado',
        criado_em: minutosAtras(600),
        // 125 min: o relógio da tela é arredondado a 5 s e não cai abaixo de 2 h
        normalizado_em: minutosAtras(125),
        encerrado_em: minutosAtras(110),
      }),
    ],
    ordens: [ordemDeTeste({ id: 25, status: 'em_andamento', alerta_id: 63, responsavel: 'Bruno' })],
  }
}

beforeEach(() => {
  sessao.papel = 'ADMIN'
  definirFonte('simulado')
})
afterEach(() => {
  vi.unstubAllGlobals()
  definirFonte('real')
})

const aba = (nome: RegExp) => screen.findByRole('tab', { name: nome })
const linhas = () => screen.queryAllByTestId('linha-alarme')

describe('Tela de alarmes: uma lista com abas', () => {
  it('quatro abas, cada uma com o contador que vem do total da API', async () => {
    ligarApiFalsa(dados())
    montarComRotas(() => <ComAba inicial="ativos" />)
    await waitFor(() => expect(screen.getByTestId('contador-ativos')).toHaveTextContent('2'))
    expect(screen.getByTestId('contador-reconhecer')).toHaveTextContent('2')
    expect(screen.getByTestId('contador-os')).toHaveTextContent('1')
    expect(screen.getByTestId('contador-historico')).toHaveTextContent('1')
    expect(await aba(/^Ativos/)).toHaveAttribute('aria-selected', 'true')
  })

  it('o alarme com OS mostra o número e o estado dela; a ação recomendada não se repete', async () => {
    ligarApiFalsa(dados())
    montarComRotas(() => <ComAba inicial="ativos" />)
    const comOs = await waitFor(() => {
      const linha = linhas().find((l) => l.dataset.alarme === '63')
      if (!linha) throw new Error('a linha do alarme 63 ainda não apareceu')
      return linha
    })
    const ficha = await within(comOs).findByRole('link', {
      name: 'Ordem de serviço OS-2026-0025, assumida',
    })
    expect(ficha).toHaveAttribute('href', '/ordens/25')
    expect(comOs).toHaveTextContent('A ação recomendada está na OS-2026-0025')
    expect(comOs).not.toHaveTextContent('Conferir o estado da ferramenta')
    expect(comOs).toHaveTextContent('reconhecido por Ana')
    expect(comOs).toHaveTextContent('prioridade alta')
    expect(comOs).toHaveTextContent('2X fora do normal · pior z do alarme 590,1')
  })

  it('a aba "OS abertas" mostra o alarme de origem de cada OS, com estado e link', async () => {
    ligarApiFalsa(dados())
    montarComRotas(() => <ComAba inicial="ativos" />)
    fireEvent.click(await aba(/^OS abertas/))
    const lista = await screen.findByRole('list', { name: 'Lista de ordens de serviço' })
    const origem = await within(lista).findByRole('link', {
      name: 'Alarme 63 de origem: ponto B, 2X, alarme',
    })
    expect(origem).toHaveAttribute('href', '/alarmes/63')
  })

  it('agrupa o mesmo ponto no mesmo intervalo, "2 medidas", e cada um com o próprio reconhecimento', async () => {
    const api = ligarApiFalsa(dados())
    montarComRotas(() => <ComAba inicial="reconhecer" />)
    const grupo = await screen.findByTestId('grupo-alarmes')
    const expandir = within(grupo).getByRole('button', { name: /2 medidas/ })
    expect(expandir).toHaveAttribute('aria-expanded', 'false')
    expect(grupo).toHaveTextContent('2 aguardando reconhecimento no grupo')
    expect(within(grupo).getAllByTestId('linha-alarme')).toHaveLength(1)
    fireEvent.click(expandir)
    expect(expandir).toHaveAttribute('aria-expanded', 'true')
    expect(within(grupo).getAllByTestId('linha-alarme')).toHaveLength(2)
    expect(
      within(grupo).getByRole('button', { name: /Segure para reconhecer 3X/ }),
    ).toBeInTheDocument()
    expect(
      within(grupo).getByRole('button', { name: /Segure para reconhecer velocidade/ }),
    ).toBeInTheDocument()
    // nenhum pedido de reconhecimento saiu só por abrir o grupo
    expect(api.pedidosPara('/reconhecer', 'POST')).toHaveLength(0)

    // segurar o botão de um membro reconhece só o alarme dele
    const botao = within(grupo).getByRole('button', { name: /Segure para reconhecer velocidade/ })
    fireEvent.keyDown(botao, { key: ' ' })
    await waitFor(() => expect(api.pedidosPara('/reconhecer', 'POST')).toHaveLength(1), {
      timeout: 3000,
    })
    expect(api.pedidosPara('/reconhecer', 'POST')[0]?.caminho).toBe('/alertas/64/reconhecer')
  })

  it('lista vazia diz quando o último voltou ao normal', async () => {
    const d = dados()
    d.alarmes = d.alarmes.filter((a) => a.id === 10)
    d.ordens = []
    ligarApiFalsa(d)
    montarComRotas(() => <ComAba inicial="ativos" />)
    expect(await screen.findByText('Nenhum alarme ativo.')).toBeInTheDocument()
    expect(screen.getByText('Último voltou ao normal há 2 h.')).toBeInTheDocument()
  })

  it('filtros numa barra, enviados à API, com "limpar filtros"', async () => {
    const api = ligarApiFalsa(dados())
    montarComRotas(() => <ComAba inicial="ativos" />)
    const barra = await screen.findByRole('group', { name: 'Filtros' })
    expect(within(barra).queryByRole('button', { name: 'Limpar filtros' })).not.toBeInTheDocument()
    await waitFor(() => expect(linhas().length).toBeGreaterThan(0))
    await waitFor(() =>
      expect(within(barra).getByRole('option', { name: 'B' })).toBeInTheDocument(),
    )
    fireEvent.change(within(barra).getByRole('combobox', { name: 'Ponto' }), {
      target: { value: 'B' },
    })
    await waitFor(() => expect(screen.getByTestId('contador-ativos')).toHaveTextContent('1'))
    expect(api.pedidosPara('/alertas').some((c) => c.busca.get('ponto') === 'B')).toBe(true)
    fireEvent.click(within(barra).getByRole('button', { name: 'Limpar filtros' }))
    await waitFor(() => expect(screen.getByTestId('contador-ativos')).toHaveTextContent('2'))
  })

  it('o operador reconhece, mas não suprime nem age na OS', async () => {
    sessao.papel = 'OPERADOR'
    ligarApiFalsa(dados())
    montarComRotas(() => <ComAba inicial="ativos" />)
    await screen.findByRole('button', { name: /Segure para reconhecer: alarme 66/ })
    expect(screen.queryByRole('button', { name: /Mais ações/ })).not.toBeInTheDocument()
    fireEvent.click(await aba(/^OS abertas/))
    await screen.findByRole('list', { name: 'Lista de ordens de serviço' })
    expect(screen.queryByRole('button', { name: /Concluir OS|Assumir OS/ })).not.toBeInTheDocument()
  })
})
