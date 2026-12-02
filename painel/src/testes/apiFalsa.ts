/**
 * API falsa dos testes de tela: responde no lugar do fetch, com os mesmos caminhos e filtros das rotas
 * usadas pelas ocorrências. Os adaptadores do painel rodam de verdade. Nada aqui sai da máquina.
 */
import { vi } from 'vitest'

import type { Alarme, OrdemServico } from '@/api/adaptadores/alarmes'
import type { Mudanca } from '@/dominio/ocorrencia'

export type DadosDaApi = {
  alarmes: Alarme[]
  ordens: OrdemServico[]
  historicos?: Record<number, Mudanca[]>
}

export const LIMITES_DE_TESTE = {
  alarme: {
    z_atencao: 3,
    z_alarme: 5,
    atraso_s: 15,
    saida_s: 15,
    rajada_min: 10,
    supressao_opcoes_min: [15, 60],
  },
  os: { alarme_continuo_s: 120, severidade_limite: 600 },
  modelo: { confianca_min: 0.6 },
  chat: { texto_max: 200, mensagens: 20, janela_s: 60 },
}

const MAQUINA = {
  id: 1,
  codigo: 'TORNO-01',
  modelo: 'Tormax 30',
  fabricante: 'ROMI',
  classe: 'torno',
  ativo: true,
  rotacoes_nominais_rpm: [1120],
  local: { id: 1, nome: 'Oficina de teste', uf: 'SP' },
}

const PONTOS = ['A', 'B', 'C'].map((codigo, i) => ({
  id: i + 1,
  codigo,
  papel: 'ferramenta_peca',
  descricao: codigo,
  fixacao: 'imã',
  ativo: true,
}))

function pagina<T>(conteudo: T[], size: number) {
  return {
    conteudo: conteudo.slice(0, size),
    pagina: 0,
    tamanho: size,
    total_elementos: conteudo.length,
    total_paginas: Math.ceil(conteudo.length / size),
  }
}

function json(corpo: unknown, status = 200): Response {
  return new Response(JSON.stringify(corpo), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

export function ligarApiFalsa(dados: DadosDaApi) {
  const chamadas: { metodo: string; caminho: string; busca: URLSearchParams; corpo?: unknown }[] =
    []

  const responder = async (requisicao: Request): Promise<Response> => {
    const url = new URL(requisicao.url)
    const caminho = url.pathname.replace('/api/v1', '')
    const busca = url.searchParams
    const metodo = requisicao.method
    const corpo =
      metodo === 'POST' ? (await requisicao.text()) || undefined : (undefined as unknown)
    chamadas.push({
      metodo,
      caminho,
      busca,
      corpo: typeof corpo === 'string' ? (JSON.parse(corpo) as unknown) : corpo,
    })
    const size = Number(busca.get('size') ?? 20)

    if (caminho === '/alarmes/limites') return json(LIMITES_DE_TESTE)
    if (caminho === '/maquinas') return json(pagina([MAQUINA], size))
    if (caminho === '/maquinas/1/pontos') return json(pagina(PONTOS, size))
    if (caminho === '/maquinas/1/janelas') return json(pagina([], size))
    if (caminho === '/maquinas/1/serie')
      return json({
        maquina_id: 1,
        simulado: busca.get('simulado') === 'true',
        de: busca.get('de'),
        ate: busca.get('ate'),
        baldes: 1,
        segundos_por_balde: 60,
        pontos: [],
        intervalos: [],
      })
    if (caminho === '/alertas') {
      const filtrados = dados.alarmes.filter(
        (a) =>
          String(a.simulado) === busca.get('simulado') &&
          (!busca.get('estado') || a.estado === busca.get('estado')) &&
          (!busca.get('ponto') || a.ponto === busca.get('ponto')) &&
          (!busca.get('prioridade') || a.prioridade === busca.get('prioridade')) &&
          (!busca.get('de') || Date.parse(a.criado_em) >= Date.parse(busca.get('de') ?? '')),
      )
      return json(pagina(filtrados, size))
    }
    if (caminho === '/ordens-servico') {
      const filtradas = dados.ordens.filter(
        (o) =>
          String(o.simulado) === busca.get('simulado') &&
          (!busca.get('status') || o.status === busca.get('status')) &&
          (!busca.get('ponto') || o.ponto === busca.get('ponto')),
      )
      return json(pagina(filtradas, size))
    }
    const alerta = /^\/alertas\/(\d+)(\/reconhecer)?$/.exec(caminho)
    if (alerta) {
      const a = dados.alarmes.find((x) => x.id === Number(alerta[1]))
      if (!a) return json({ status: 404, mensagem: 'não achado' }, 404)
      if (alerta[2]) {
        a.estado = a.estado === 'normalizado_nao_reconhecido' ? 'encerrado' : 'ativo_reconhecido'
        a.reconhecido_em = new Date().toISOString()
        return json(a)
      }
      return json({ alerta: a, historico: dados.historicos?.[a.id] ?? [] })
    }
    const os = /^\/ordens-servico\/(\d+)(\/assumir|\/concluir)?$/.exec(caminho)
    if (os) {
      const o = dados.ordens.find((x) => x.id === Number(os[1]))
      if (!o) return json({ status: 404, mensagem: 'não achada' }, 404)
      if (os[2] === '/assumir') o.status = 'em_andamento'
      if (os[2] === '/concluir') o.status = 'concluida'
      return json(o)
    }
    return json({ status: 404, mensagem: 'rota não simulada' }, 404)
  }

  vi.stubGlobal('fetch', (entrada: Request) => responder(entrada))
  return {
    chamadas,
    pedidosPara: (trecho: string, metodo = 'GET') =>
      chamadas.filter((c) => c.metodo === metodo && c.caminho.includes(trecho)),
  }
}
