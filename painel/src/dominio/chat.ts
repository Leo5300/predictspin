/** Regras de apresentação do chat que não dependem da tela: que selo cada código de estado ganha. */
import type { BlocoChat } from '@/api/adaptadores/chat'

import type { EstadoDoSelo } from './ocorrencia'

/** Selo do estado de um alarme ou alerta: a mesma tabela de formas e cores do resto do painel. */
export function seloDoBloco(bloco: Pick<BlocoChat, 'estado' | 'nivel'>): EstadoDoSelo {
  const estado = bloco.estado?.codigo
  if (estado === 'suprimido') return 'suprimido'
  if (estado === 'encerrado') return 'encerrado'
  if (estado === 'normalizado_nao_reconhecido') return 'normalizado'
  const nivel = bloco.nivel?.codigo
  if (nivel === 'sensor') return 'instrumento'
  return nivel === 'alarme' ? 'alarme' : nivel === 'atencao' ? 'atencao' : 'normalizado'
}

export const SELO_DA_OS: Record<string, EstadoDoSelo> = {
  aberta: 'aberta',
  em_andamento: 'assumida',
  concluida: 'concluida',
  cancelada: 'cancelada',
}

export const SITUACOES = [
  'sem_referencia',
  'sem_referencia_completa',
  'calibracao_diferente',
  'nao_avaliavel',
]
