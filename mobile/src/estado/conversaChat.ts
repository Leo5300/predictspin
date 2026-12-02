/**
 * A conversa do chat, só na memória do app: some quando o app é fechado e quando outra pessoa entra.
 * Fica fora do componente para sobreviver à troca de tela. Nada vai para o aparelho (armazenamento) nem
 * para o servidor.
 */
import { useSyncExternalStore } from "react";

import type { RespostaChat } from "@/api/tipos";

export type ErroDoChat = {
  texto: string;
  semConexao: boolean;
  esperarS: number | null;
};

export type MensagemDoChat =
  | { id: number; autor: "usuario"; texto: string }
  | {
      id: number;
      autor: "chat";
      /** O que a pessoa perguntou (para repetir quando deu erro). */
      pergunta: string;
      pendente: boolean;
      resposta?: RespostaChat;
      erro?: ErroDoChat;
    };

type Conversa = {
  usuarioId: number | null;
  mensagens: readonly MensagemDoChat[];
};

let conversa: Conversa = { usuarioId: null, mensagens: [] };
let proximoId = 1;
const ouvintes = new Set<() => void>();

function mudar(nova: Conversa) {
  conversa = nova;
  ouvintes.forEach((ouvinte) => ouvinte());
}

function assinar(ouvinte: () => void) {
  ouvintes.add(ouvinte);
  return () => {
    ouvintes.delete(ouvinte);
  };
}

export function useConversa(): Conversa {
  return useSyncExternalStore(assinar, () => conversa);
}

/** Garante que a conversa é de quem está logado: outra pessoa nunca vê a conversa anterior. */
export function conversaDoUsuario(usuarioId: number) {
  if (conversa.usuarioId !== usuarioId) mudar({ usuarioId, mensagens: [] });
}

/** Põe a pergunta e a resposta pendente; devolve o id da resposta, para resolvê-la depois. */
export function perguntar(texto: string): number {
  const idPergunta = proximoId++;
  const idResposta = proximoId++;
  mudar({
    ...conversa,
    mensagens: [
      ...conversa.mensagens,
      { id: idPergunta, autor: "usuario", texto },
      { id: idResposta, autor: "chat", pergunta: texto, pendente: true },
    ],
  });
  return idResposta;
}

export function resolver(
  id: number,
  resultado: { resposta: RespostaChat } | { erro: ErroDoChat },
) {
  mudar({
    ...conversa,
    mensagens: conversa.mensagens.map((m) =>
      m.id === id && m.autor === "chat"
        ? { ...m, pendente: false, ...resultado }
        : m,
    ),
  });
}

export function limparConversa() {
  mudar({ ...conversa, mensagens: [] });
}

/** Só para os testes. */
export function reiniciarConversa() {
  mudar({ usuarioId: null, mensagens: [] });
}
