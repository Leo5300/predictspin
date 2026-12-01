/**
 * Uma ocorrência é a história de um ponto fora do normal: o alarme (ISA-18.2) e, quando houver, a ordem de
 * serviço que nasceu dele. Aqui só se escolhe como mostrar o que a API já decidiu: estado, prioridade,
 * motivo e ação vêm prontos. Nenhuma regra de alarme é recalculada.
 */
import type { Alarme, AlarmeDetalhe, OrdemServico } from '@/api/adaptadores/alarmes'

import { formatarDataHora } from './formato'
import { nomeDaClasse } from './modelos'

/** Os estados que o selo único sabe desenhar (alarme e ordem de serviço). */
export type EstadoDoSelo =
  | 'alarme'
  | 'atencao'
  | 'instrumento'
  | 'normalizado'
  | 'suprimido'
  | 'encerrado'
  | 'aberta'
  | 'assumida'
  | 'concluida'
  | 'cancelada'

export const ROTULO_DO_SELO: Record<EstadoDoSelo, string> = {
  alarme: 'ALARME',
  atencao: 'ATENÇÃO',
  instrumento: 'INSTRUMENTO',
  normalizado: 'NORMALIZADO',
  suprimido: 'SUPRIMIDO',
  encerrado: 'ENCERRADO',
  aberta: 'ABERTA',
  assumida: 'ASSUMIDA',
  concluida: 'CONCLUÍDA',
  cancelada: 'CANCELADA',
}

/**
 * O selo de um alarme diz o estado de agora: enquanto está ativo, o nível (ou "instrumento"); depois que
 * voltou ao normal, foi suprimido ou encerrado, isso. Assim a cor só aparece no que ainda está em desvio.
 */
export function seloDoAlarme(alarme: Pick<Alarme, 'estado' | 'nivel' | 'tipo'>): EstadoDoSelo {
  if (alarme.estado === 'suprimido') return 'suprimido'
  if (alarme.estado === 'encerrado') return 'encerrado'
  if (alarme.estado === 'normalizado_nao_reconhecido') return 'normalizado'
  if (alarme.tipo === 'instrumento') return 'instrumento'
  return nivelDoSelo(alarme.nivel)
}

/** Nível da API como selo: alarme, atenção ou (voltou ao normal) normalizado. */
export function nivelDoSelo(nivel: string): EstadoDoSelo {
  return nivel === 'alarme' ? 'alarme' : nivel === 'atencao' ? 'atencao' : 'normalizado'
}

const SELO_DA_OS: Record<OrdemServico['status'], EstadoDoSelo> = {
  aberta: 'aberta',
  em_andamento: 'assumida',
  concluida: 'concluida',
  cancelada: 'cancelada',
}

export function seloDaOs(ordem: Pick<OrdemServico, 'status'>): EstadoDoSelo {
  return SELO_DA_OS[ordem.status]
}

/** Aguarda reconhecimento: ativo sem "eu vi", ou voltou ao normal sem ninguém ver. */
export function aguardaReconhecimento(alarme: Pick<Alarme, 'estado'>): boolean {
  return (
    alarme.estado === 'ativo_nao_reconhecido' || alarme.estado === 'normalizado_nao_reconhecido'
  )
}

export function estaAtivo(alarme: Pick<Alarme, 'estado'>): boolean {
  return alarme.estado === 'ativo_nao_reconhecido' || alarme.estado === 'ativo_reconhecido'
}

/* ------------------------------------------------------------------ linha do tempo da ocorrência */

export type Mudanca = AlarmeDetalhe['historico'][number]

/** A marca de um passo: a forma de um estado ou o "eu vi" e o retorno do técnico. */
export type MarcaDoPasso = EstadoDoSelo | 'reconhecido' | 'retorno'

export type PassoDaOcorrencia = {
  id: string
  marca: MarcaDoPasso
  titulo: string
  /** Instante ISO da API; nulo quando a API não guarda a hora do passo. */
  quando: string | null
  detalhe?: string
}

export type LinhaDoTempoDaOcorrencia = {
  passos: PassoDaOcorrencia[]
  /** Idas e voltas de nível que não viraram passo (o histórico completo mostra uma a uma). */
  mudancasDeNivel: number
}

export const ROTULO_MOTIVO_DA_OS: Record<string, string> = {
  alarme_continuo: 'alarme contínuo',
  severidade: 'severidade acumulada',
}

export const ROTULO_RETORNO: Record<'confirmada' | 'rejeitada', string> = {
  confirmada: 'confirmada: havia problema',
  rejeitada: 'rejeitada: falso positivo',
}

/** A API escreve o fim da supressão em ISO dentro do texto; aqui vira a hora local. */
export function comHorasLocais(texto: string): string {
  return texto.replace(/\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?Z/g, (iso) => formatarDataHora(iso))
}

function por(usuario: string | null | undefined): string {
  return usuario ? ` por ${usuario}` : ''
}

function passosDoAlarme(
  historico: readonly Mudanca[],
  instrumento: boolean,
): LinhaDoTempoDaOcorrencia {
  const passos: PassoDaOcorrencia[] = []
  let mudancasDeNivel = 0
  let jaEmAlarme = false
  historico.forEach((h, i) => {
    const base = { id: `alarme-${i}`, quando: h.ocorrido_em }
    const detalhe = h.detalhe ? comHorasLocais(h.detalhe) : undefined
    switch (h.acao) {
      case 'abriu':
        jaEmAlarme = h.nivel === 'alarme'
        passos.push({
          ...base,
          marca: instrumento ? 'instrumento' : nivelDoSelo(h.nivel),
          titulo: instrumento
            ? 'Alerta de instrumento aberto'
            : h.nivel === 'alarme'
              ? 'Alarme aberto'
              : 'Aberto em atenção',
          detalhe,
        })
        break
      case 'piorou':
      case 'melhorou':
        // só a primeira chegada ao nível de alarme muda a história; o resto fica contado
        if (h.acao === 'piorou' && h.nivel === 'alarme' && !jaEmAlarme) {
          jaEmAlarme = true
          passos.push({ ...base, marca: 'alarme', titulo: 'Piorou para alarme' })
        } else mudancasDeNivel += 1
        break
      case 'reconhecido':
        passos.push({ ...base, marca: 'reconhecido', titulo: `Reconhecido${por(h.usuario)}` })
        break
      case 'normalizou':
        passos.push({ ...base, marca: 'normalizado', titulo: 'Voltou ao normal' })
        break
      case 'suprimido':
        passos.push({ ...base, marca: 'suprimido', titulo: `Suprimido${por(h.usuario)}`, detalhe })
        break
      case 'supressao_encerrada':
        passos.push({
          ...base,
          marca: 'suprimido',
          titulo: `Supressão encerrada${por(h.usuario)}`,
          detalhe,
        })
        break
      case 'encerrado':
        passos.push({ ...base, marca: 'encerrado', titulo: 'Alarme encerrado', detalhe })
        break
      default:
        // uma ação que a API venha a criar aparece com o nome dela, em vez de sumir
        passos.push({
          ...base,
          marca: 'encerrado',
          titulo: String(h.acao).replaceAll('_', ' '),
          detalhe,
        })
    }
  })
  return { passos, mudancasDeNivel }
}

function passosDaOs(ordem: OrdemServico): PassoDaOcorrencia[] {
  const passos: PassoDaOcorrencia[] = [
    {
      id: 'os-aberta',
      marca: 'aberta',
      titulo: `${ordem.numero} aberta`,
      quando: ordem.aberta_em,
      detalhe: `por ${ROTULO_MOTIVO_DA_OS[ordem.motivo_abertura] ?? ordem.motivo_abertura}`,
    },
  ]
  // quem conclui sem assumir vira o responsável, com a mesma hora: não houve passo "assumida"
  if (ordem.assumida_em && ordem.assumida_em !== ordem.concluida_em) {
    passos.push({
      id: 'os-assumida',
      marca: 'assumida',
      titulo: `Assumida${por(ordem.responsavel)}`,
      quando: ordem.assumida_em,
    })
  }
  if (ordem.retorno_tecnico) {
    const partes = [
      ordem.condicao_encontrada ? `encontrado: ${nomeDaClasse(ordem.condicao_encontrada)}` : '',
      ordem.comentario_tecnico ?? '',
    ].filter(Boolean)
    passos.push({
      id: 'os-retorno',
      marca: 'retorno',
      titulo: `Retorno do técnico: ${ROTULO_RETORNO[ordem.retorno_tecnico]}`,
      quando: ordem.concluida_em ?? null,
      detalhe: partes.join(' · ') || undefined,
    })
  }
  if (ordem.concluida_em) {
    passos.push({
      id: 'os-concluida',
      marca: 'concluida',
      titulo: 'OS concluída',
      quando: ordem.concluida_em,
    })
  }
  if (ordem.status === 'cancelada') {
    passos.push({ id: 'os-cancelada', marca: 'cancelada', titulo: 'OS cancelada', quando: null })
  }
  return passos
}

/**
 * A história da ocorrência, a mesma no detalhe do alarme e no da OS: alarme aberto, reconhecido, volta ao
 * normal, OS aberta, assumida, retorno do técnico e conclusão. Só entram os passos que aconteceram, na
 * ordem do relógio (no empate vale a ordem em que a API os registrou).
 */
export function linhaDoTempo(
  historico: readonly Mudanca[],
  tipo: Alarme['tipo'],
  ordem: OrdemServico | null | undefined,
): LinhaDoTempoDaOcorrencia {
  const alarme = passosDoAlarme(historico, tipo === 'instrumento')
  const passos = [...alarme.passos, ...(ordem ? passosDaOs(ordem) : [])]
  const instante = (p: PassoDaOcorrencia) =>
    p.quando ? Date.parse(p.quando) : Number.POSITIVE_INFINITY
  return {
    passos: passos
      .map((p, i) => [p, i] as const)
      .sort(([a, i], [b, j]) => instante(a) - instante(b) || i - j)
      .map(([p]) => p),
    mudancasDeNivel: alarme.mudancasDeNivel,
  }
}
