/**
 * Uma ocorrência é a história de um ponto fora do normal: o alarme (ISA-18.2) e, quando houver, a ordem de
 * serviço que nasceu dele. Aqui só se escolhe como mostrar o que a API já decidiu: estado, prioridade,
 * motivo e ação vêm prontos. Nenhuma regra de alarme é recalculada.
 */
import type { Alarme, OrdemServico } from '@/api/adaptadores/alarmes'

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
