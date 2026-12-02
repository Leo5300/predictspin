/**
 * ADAPTADOR ÚNICO do chat de consulta. A tela só conversa com este arquivo; ele chama
 * POST /api/v1/chat/mensagens (contrato em painel/openapi.json). O chat só lê: nada é gravado no servidor.
 */
import { api, exigir } from '../cliente'
import type { components } from '../esquema'

export type RespostaChat = components['schemas']['RespostaChat']
export type BlocoChat = components['schemas']['BlocoChat']
export type EstadoChat = components['schemas']['EstadoChat']

/** Manda o texto digitado e devolve a resposta em blocos. Erros (400, 401, 429) saem como ErroApi. */
export function enviarMensagemDoChat(texto: string): Promise<RespostaChat> {
  return exigir(api.POST('/api/v1/chat/mensagens', { body: { texto } }))
}
