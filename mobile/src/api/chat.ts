/**
 * Chat de consulta: manda o texto digitado para POST /api/v1/chat/mensagens (cliente gerado do contrato)
 * e devolve a resposta em blocos. Só lê; nada é gravado no servidor.
 */
import { api, exigir } from "./cliente";
import type { RespostaChat } from "./tipos";

/** Erros (400, 401, 429) saem como ErroApi; sem rede, como ErroRede. */
export function enviarMensagemDoChat(texto: string): Promise<RespostaChat> {
  return exigir(api.POST("/api/v1/chat/mensagens", { body: { texto } }));
}
