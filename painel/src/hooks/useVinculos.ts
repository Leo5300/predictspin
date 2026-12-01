/**
 * Junta alarmes e ordens de serviço com o que o contrato já tem: a lista de alarmes diz o id da OS
 * (ordem_servico_id) mas não o número nem o estado; a lista de OS diz o id do alarme de origem (alerta_id)
 * mas não a medida nem o estado. O que não vier nas listas carregadas é buscado pelo id.
 */
import { useQueries } from '@tanstack/react-query'

import {
  consultaAlarme,
  consultaOrdem,
  type Alarme,
  type OrdemServico,
} from '@/api/adaptadores/alarmes'

function faltantes(procurados: readonly (number | null | undefined)[], tem: ReadonlySet<number>) {
  return [...new Set(procurados.filter((id): id is number => typeof id === 'number'))].filter(
    (id) => !tem.has(id),
  )
}

/** Mapa id da OS → OS, para as fichas "OS-… ABERTA" nos alarmes. */
export function useOrdensDosAlarmes(
  alarmes: readonly Alarme[],
  conhecidas: readonly OrdemServico[],
  prontas: boolean,
): ReadonlyMap<number, OrdemServico> {
  const ids = new Set(conhecidas.map((o) => o.id))
  const buscar = prontas
    ? faltantes(
        alarmes.map((a) => a.ordem_servico_id),
        ids,
      )
    : []
  const buscadas = useQueries({ queries: buscar.map((id) => consultaOrdem(id)) })
  const mapa = new Map(conhecidas.map((o) => [o.id, o]))
  for (const consulta of buscadas) if (consulta.data) mapa.set(consulta.data.id, consulta.data)
  return mapa
}

/** Mapa id do alarme → alarme, para a ficha do alarme de origem nas OS. */
export function useAlarmesDasOrdens(
  ordens: readonly OrdemServico[],
  conhecidos: readonly Alarme[],
  prontos: boolean,
): ReadonlyMap<number, Alarme> {
  const ids = new Set(conhecidos.map((a) => a.id))
  const buscar = prontos
    ? faltantes(
        ordens.map((o) => o.alerta_id),
        ids,
      )
    : []
  const buscados = useQueries({ queries: buscar.map((id) => consultaAlarme(id)) })
  const mapa = new Map(conhecidos.map((a) => [a.id, a]))
  for (const consulta of buscados)
    if (consulta.data) mapa.set(consulta.data.alerta.id, consulta.data.alerta)
  return mapa
}
