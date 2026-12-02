/**
 * Regras de apresentação do chat que não dependem da tela: que forma, tom e rótulo cada código de estado
 * ganha. A API manda o estado em texto e em código; a forma e a cor são decididas aqui (ISA-101: cor só
 * no que está em desvio).
 */
import type { BlocoChat, EstadoChat } from "@/api/tipos";

import {
  aparenciaDoAlarme,
  type AparenciaDoAlarme,
  type EstadoAlarme,
} from "./alarme";
import type { Forma, Tom } from "./estado";

const SITUACOES = [
  "sem_referencia",
  "sem_referencia_completa",
  "calibracao_diferente",
  "nao_avaliavel",
];

export type AparenciaDoEstado = {
  rotulo: string;
  forma: Forma;
  tom: Tom;
  /** Contorno tracejado: não é uma avaliação (sem referência, sem dados...). */
  tracejado: boolean;
};

/** Estado de um ponto ou da máquina. */
export function aparenciaDoEstado(estado: EstadoChat): AparenciaDoEstado {
  switch (estado.codigo) {
    case "normal":
      return {
        rotulo: estado.texto,
        forma: "circulo",
        tom: "neutro",
        tracejado: false,
      };
    case "atencao":
      return {
        rotulo: estado.texto,
        forma: "triangulo",
        tom: "atencao",
        tracejado: false,
      };
    case "alarme":
      return {
        rotulo: estado.texto,
        forma: "losango",
        tom: "alarme",
        tracejado: false,
      };
    case "sensor":
      return {
        rotulo: estado.texto,
        forma: "quadrado",
        tom: "info",
        tracejado: false,
      };
    default:
      return {
        rotulo: estado.texto,
        forma: "anel",
        tom: "apagado",
        tracejado: true,
      };
  }
}

export function ehSituacaoSemAvaliacao(codigo: string | undefined): boolean {
  return codigo !== undefined && SITUACOES.includes(codigo);
}

/** Alarme ou alerta de instrumento: a mesma tabela de formas e tons da lista de alarmes. */
export function aparenciaDoBlocoDeAlarme(
  bloco: Pick<BlocoChat, "estado" | "nivel">,
): AparenciaDoAlarme {
  const nivel = bloco.nivel?.codigo;
  return aparenciaDoAlarme({
    estado: (bloco.estado?.codigo ?? "ativo_reconhecido") as EstadoAlarme,
    nivel:
      nivel === "alarme"
        ? "alarme"
        : nivel === "atencao"
          ? "atencao"
          : "normal",
    tipo: nivel === "sensor" ? "instrumento" : "maquina",
  });
}

/** Rótulo e forma de uma ordem de serviço (neutros: OS não é desvio da máquina). */
export function aparenciaDaOs(codigo: string | undefined): AparenciaDoEstado {
  switch (codigo) {
    case "em_andamento":
      return {
        rotulo: "EM ANDAMENTO",
        forma: "quadrado",
        tom: "neutro",
        tracejado: false,
      };
    case "concluida":
      return {
        rotulo: "CONCLUÍDA",
        forma: "quadrado",
        tom: "apagado",
        tracejado: false,
      };
    case "cancelada":
      return {
        rotulo: "CANCELADA",
        forma: "quadrado",
        tom: "apagado",
        tracejado: true,
      };
    default:
      return {
        rotulo: "ABERTA",
        forma: "quadrado",
        tom: "neutro",
        tracejado: true,
      };
  }
}

/** "Veja todos" depende do comando: para onde a pessoa vai para ver a lista inteira. */
export function destinoDaListaCortada(
  comando: string | null | undefined,
): string | null {
  return comando === "alarmes"
    ? "Veja todos na aba Alarmes."
    : comando === "os"
      ? "Veja todas na aba OS."
      : null;
}
