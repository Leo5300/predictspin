/**
 * Aviso de alarme novo em qualquer tela: quando abrir, o que entra na fila e em que ordem. Segue o mesmo
 * critério do push do app e do chatbot (CriterioDeAviso na API): alarme de máquina que ENTRA em ALARME
 * (abrindo já em alarme ou piorando de atenção) e alerta de instrumento; nunca suprimido, e ensaio de
 * condição não abre o aviso (quem está no torno provocou de propósito). ATENÇÃO é aviso discreto. Um
 * aviso por alarme: se ele volta a oscilar, não avisa de novo. Nada aqui reconhece nem muda alarme.
 */
import type { Alarme } from '@/api/adaptadores/alarmes'

import { aguardaReconhecimento } from './ocorrencia'

export type TipoDeAviso = 'modal' | 'discreto' | 'nenhum'

export function tipoDeAviso(
  alarme: Pick<Alarme, 'estado' | 'nivel' | 'tipo' | 'durante_ensaio_de_condicao'>,
): TipoDeAviso {
  // reconhecido, suprimido ou encerrado: não há o que avisar
  if (!aguardaReconhecimento(alarme)) return 'nenhum'
  if (alarme.durante_ensaio_de_condicao) return 'discreto'
  if (alarme.tipo === 'instrumento') return 'modal'
  return alarme.nivel === 'alarme' ? 'modal' : 'discreto'
}

export type MemoriaDoVigia = {
  /** Maior id que já existia quando o painel começou a olhar: dali para baixo, nada é "novo". */
  marco: number
  vistos: ReadonlyMap<number, TipoDeAviso>
}

export type Observacao = {
  memoria: MemoriaDoVigia
  /** Alarmes que acabaram de pedir o aviso em cima da tela, do mais antigo para o mais novo. */
  modais: Alarme[]
  /** Alarmes que pedem só o aviso discreto. */
  discretos: Alarme[]
}

/**
 * Compara a lista de não reconhecidos com o que já foi visto. Na primeira vez só guarda: o que já estava
 * lá quando a pessoa abriu o painel fica no indicador do topo, sem aviso.
 */
export function observar(memoria: MemoriaDoVigia | null, alarmes: readonly Alarme[]): Observacao {
  const ordenados = [...alarmes].sort((a, b) => a.id - b.id)
  if (!memoria) {
    return {
      memoria: {
        marco: ordenados.at(-1)?.id ?? 0,
        // o que já existia nunca vira aviso; atenção que já existia ainda pode piorar para alarme
        vistos: new Map(ordenados.map((a) => [a.id, tipoDeAviso(a)])),
      },
      modais: [],
      discretos: [],
    }
  }
  const vistos = new Map(memoria.vistos)
  const modais: Alarme[] = []
  const discretos: Alarme[] = []
  for (const a of ordenados) {
    const tipo = tipoDeAviso(a)
    const antes = vistos.get(a.id)
    if (antes === undefined) {
      vistos.set(a.id, tipo)
      // antigo que só agora coube na página não é novidade
      if (a.id <= memoria.marco) continue
      if (tipo === 'modal') modais.push(a)
      else if (tipo === 'discreto') discretos.push(a)
    } else if (antes === 'discreto' && tipo === 'modal') {
      vistos.set(a.id, 'modal')
      modais.push(a)
    }
  }
  return { memoria: { marco: memoria.marco, vistos }, modais, discretos }
}

/* ------------------------------------------------------------------ fila: um aviso por vez */

export type FilaDeAvisos = { ids: readonly number[]; atual: number }

export const FILA_VAZIA: FilaDeAvisos = { ids: [], atual: 0 }

/** Entram no fim; o que está na tela não troca sozinho (para o clique não cair em outro alarme). */
export function enfileirar(fila: FilaDeAvisos, ids: readonly number[]): FilaDeAvisos {
  const novos = ids.filter((id) => !fila.ids.includes(id))
  return novos.length === 0 ? fila : { ids: [...fila.ids, ...novos], atual: fila.atual }
}

/** Tira da fila o que já foi reconhecido em algum lugar, sem trocar o aviso da tela se der. */
export function retirar(fila: FilaDeAvisos, fora: ReadonlySet<number>): FilaDeAvisos {
  if (!fila.ids.some((id) => fora.has(id))) return fila
  const ids = fila.ids.filter((id) => !fora.has(id))
  const naTela = fila.ids[fila.atual]
  const posicao = naTela === undefined ? -1 : ids.indexOf(naTela)
  return {
    ids,
    atual: posicao >= 0 ? posicao : Math.max(0, Math.min(fila.atual, ids.length - 1)),
  }
}

export function navegar(fila: FilaDeAvisos, passo: 1 | -1): FilaDeAvisos {
  const atual = Math.max(0, Math.min(fila.ids.length - 1, fila.atual + passo))
  return atual === fila.atual ? fila : { ...fila, atual }
}

/* ------------------------------------------------------------------ estado do vigia */

export type EstadoDoVigia = {
  /** Fonte observada (simulado ou real) e a versão dos dados já processada. */
  simulado: boolean
  processado: string | null
  memoria: MemoriaDoVigia | null
  fila: FilaDeAvisos
  /** Sobe quando chega aviso novo: reinicia o tempo de fechar e o anúncio. */
  rodada: number
  /** Os discretos da última leva, com o número dela (para o efeito que os mostra rodar uma vez). */
  discretos: { lote: number; alarmes: readonly Alarme[] }
  /** Os modais da última leva, para o anúncio ao leitor de tela. */
  anunciados: readonly Alarme[]
}

export function vigiaInicial(simulado: boolean): EstadoDoVigia {
  return {
    simulado,
    processado: null,
    memoria: null,
    fila: FILA_VAZIA,
    rodada: 0,
    discretos: { lote: 0, alarmes: [] },
    anunciados: [],
  }
}

/** Uma leva de dados novos: o que avisar e o que sai da fila. Função pura. */
export function processarLeva(
  anterior: EstadoDoVigia,
  simulado: boolean,
  versao: string,
  naoReconhecidos: readonly Alarme[],
): EstadoDoVigia {
  const base = anterior.simulado === simulado ? anterior : vigiaInicial(simulado)
  const { memoria, modais, discretos } = observar(base.memoria, naoReconhecidos)
  const presentes = new Set(naoReconhecidos.map((a) => a.id))
  const semOsReconhecidos = retirar(
    base.fila,
    new Set(base.fila.ids.filter((id) => !presentes.has(id))),
  )
  return {
    simulado,
    processado: versao,
    memoria,
    fila: enfileirar(
      semOsReconhecidos,
      modais.map((a) => a.id),
    ),
    rodada: modais.length > 0 ? base.rodada + 1 : base.rodada,
    discretos:
      discretos.length > 0 ? { lote: base.discretos.lote + 1, alarmes: discretos } : base.discretos,
    anunciados: modais.length > 0 ? modais : base.anunciados,
  }
}
