/**
 * As listas de alarmes por estado e de OS por status, com o total de cada uma. Os contadores das abas e da
 * visão geral vêm do total_elementos da API, não do tamanho da página.
 */
import { useQueries } from '@tanstack/react-query'

import {
  consultaAlarmesPorEstado,
  consultaOrdensPorStatus,
  type Alarme,
  type EstadoAlarme,
  type FiltrosDaApi,
  type OrdemServico,
} from '@/api/adaptadores/alarmes'

const ESTADOS = [
  'ativo_nao_reconhecido',
  'ativo_reconhecido',
  'suprimido',
  'normalizado_nao_reconhecido',
  'encerrado',
] as const satisfies readonly EstadoAlarme[]

const STATUS = [
  'aberta',
  'em_andamento',
  'concluida',
  'cancelada',
] as const satisfies readonly OrdemServico['status'][]

export type Lista<T> = { itens: T[]; total: number; pronta: boolean }

export type ListasDeOcorrencias = {
  alarmes: Record<EstadoAlarme, Lista<Alarme>>
  ordens: Record<OrdemServico['status'], Lista<OrdemServico>>
  /** Todos os alarmes e todas as OS carregados, para os vínculos. */
  todosOsAlarmes: Alarme[]
  todasAsOrdens: OrdemServico[]
  alarmesProntos: boolean
  ordensProntas: boolean
  erro: unknown
}

type Opcoes = {
  /** Consulta periódica, para as telas que não assinam os eventos da máquina. */
  intervaloMs?: number
}

export function useListasDeOcorrencias(
  simulado: boolean,
  filtros: FiltrosDaApi = {},
  { intervaloMs }: Opcoes = {},
): ListasDeOcorrencias {
  const alarmes = useQueries({
    queries: ESTADOS.map((estado) => ({
      ...consultaAlarmesPorEstado(simulado, estado, filtros),
      refetchInterval: intervaloMs,
    })),
  })
  const ordens = useQueries({
    queries: STATUS.map((status) => ({
      ...consultaOrdensPorStatus(simulado, status, {
        maquina_id: filtros.maquina_id,
        ponto: filtros.ponto,
      }),
      refetchInterval: intervaloMs,
    })),
  })

  const porEstado = {} as ListasDeOcorrencias['alarmes']
  ESTADOS.forEach((estado, i) => {
    const dados = alarmes[i]?.data
    porEstado[estado] = {
      itens: dados?.conteudo ?? [],
      total: dados?.total_elementos ?? 0,
      pronta: dados !== undefined,
    }
  })
  const porStatus = {} as ListasDeOcorrencias['ordens']
  STATUS.forEach((status, i) => {
    const dados = ordens[i]?.data
    porStatus[status] = {
      itens: dados?.conteudo ?? [],
      total: dados?.total_elementos ?? 0,
      pronta: dados !== undefined,
    }
  })

  return {
    alarmes: porEstado,
    ordens: porStatus,
    todosOsAlarmes: ESTADOS.flatMap((e) => porEstado[e].itens),
    todasAsOrdens: STATUS.flatMap((s) => porStatus[s].itens),
    alarmesProntos: ESTADOS.every((e) => porEstado[e].pronta),
    ordensProntas: STATUS.every((s) => porStatus[s].pronta),
    erro: [...alarmes, ...ordens].find((c) => c.isError)?.error ?? null,
  }
}
