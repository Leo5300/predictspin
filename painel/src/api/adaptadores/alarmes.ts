/**
 * ADAPTADOR ÚNICO de alarmes e ordens de serviço. As telas só conversam com este arquivo; ele chama
 * as rotas /api/v1/alertas e /api/v1/ordens-servico (contrato em painel/openapi.json). Real e
 * simulado nunca se misturam: toda consulta leva "simulado".
 */
import { queryOptions } from '@tanstack/react-query'

import { api, exigir } from '../cliente'
import type { components } from '../esquema'

export type Alarme = components['schemas']['AlertaResposta']
export type AlarmeDetalhe = components['schemas']['AlertaDetalheResposta']
export type EstadoAlarme = Alarme['estado']
export type OrdemServico = components['schemas']['OrdemServicoResposta']
export type RetornoTecnico = NonNullable<OrdemServico['retorno_tecnico']>

export const chavesAlarmes = {
  alarmes: (simulado: boolean) => ['alarmes', simulado] as const,
  alarme: (id: number) => ['alarme', id] as const,
  ordens: (simulado: boolean) => ['ordens-servico', simulado] as const,
  ordem: (id: number) => ['ordem-servico', id] as const,
}

/** Quantos itens a tela mostra de uma vez (não reconhecidos e em aberto vêm primeiro). */
const TAMANHO = 100

/** Filtros que a própria API aplica (assim o contador vale para o total, não só para a página). */
export type FiltrosDaApi = {
  maquina_id?: number
  ponto?: string
  prioridade?: Alarme['prioridade']
  /** Início do período (criado_em), ISO. */
  de?: string
}

/**
 * Os alarmes de um estado. A chave começa por ['alarmes', simulado], então os eventos ao vivo e as ações
 * refazem todas as listas de uma vez.
 */
export function consultaAlarmesPorEstado(
  simulado: boolean,
  estado: EstadoAlarme,
  filtros: FiltrosDaApi = {},
) {
  return queryOptions({
    queryKey: [...chavesAlarmes.alarmes(simulado), estado, filtros] as const,
    queryFn: ({ signal }) =>
      exigir(
        api.GET('/api/v1/alertas', {
          params: { query: { ...filtros, simulado, estado, size: TAMANHO } },
          signal,
        }),
      ),
  })
}

/** As OS de um status (a rota de OS aceita máquina e ponto; prioridade e período são da tela). */
export function consultaOrdensPorStatus(
  simulado: boolean,
  status: OrdemServico['status'],
  filtros: Pick<FiltrosDaApi, 'maquina_id' | 'ponto'> = {},
) {
  return queryOptions({
    queryKey: [...chavesAlarmes.ordens(simulado), status, filtros] as const,
    queryFn: ({ signal }) =>
      exigir(
        api.GET('/api/v1/ordens-servico', {
          params: { query: { ...filtros, simulado, status, size: TAMANHO } },
          signal,
        }),
      ),
  })
}

export function consultaAlarme(id: number) {
  return queryOptions({
    queryKey: chavesAlarmes.alarme(id),
    queryFn: ({ signal }) =>
      exigir(api.GET('/api/v1/alertas/{id}', { params: { path: { id } }, signal })),
  })
}

/** "Eu vi": não apaga nem conserta nada. */
export function reconhecerAlarme(id: number): Promise<Alarme> {
  return exigir(api.POST('/api/v1/alertas/{id}/reconhecer', { params: { path: { id } } }))
}

/** Só ADMIN: motivo e prazo obrigatórios; volta sozinho ao fim do prazo. */
export function suprimirAlarme(id: number, motivo: string, minutos: number): Promise<Alarme> {
  return exigir(
    api.POST('/api/v1/alertas/{id}/suprimir', {
      params: { path: { id } },
      body: { motivo, minutos },
    }),
  )
}

export function cancelarSupressao(id: number): Promise<Alarme> {
  return exigir(api.POST('/api/v1/alertas/{id}/cancelar-supressao', { params: { path: { id } } }))
}

export function assumirOrdem(id: number): Promise<OrdemServico> {
  return exigir(api.POST('/api/v1/ordens-servico/{id}/assumir', { params: { path: { id } } }))
}

export type CondicaoEncontrada = NonNullable<OrdemServico['condicao_encontrada']>

export function consultaOrdem(id: number) {
  return queryOptions({
    queryKey: chavesAlarmes.ordem(id),
    queryFn: ({ signal }) =>
      exigir(api.GET('/api/v1/ordens-servico/{id}', { params: { path: { id } }, signal })),
  })
}

/** Retorno do técnico; a condição encontrada (opcional) vira rótulo do próximo treino. */
export function concluirOrdem(
  id: number,
  retorno: RetornoTecnico,
  comentario: string,
  condicao?: CondicaoEncontrada,
): Promise<OrdemServico> {
  return exigir(
    api.POST('/api/v1/ordens-servico/{id}/concluir', {
      params: { path: { id } },
      body: { retorno, comentario: comentario.trim() || undefined, condicao_encontrada: condicao },
    }),
  )
}
