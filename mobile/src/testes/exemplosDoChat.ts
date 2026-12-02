import type { BlocoChat, RespostaChat } from "@/api/tipos";

/** Um bloco vazio: cada teste preenche só o que o tipo usa. Valores inventados, não são medição. */
export function bloco(
  extra: Partial<BlocoChat> & Pick<BlocoChat, "tipo">,
): BlocoChat {
  return {
    texto: null,
    rotulo: null,
    simulado: true,
    maquina: null,
    ponto: null,
    estado: null,
    nivel: null,
    rms_g: null,
    z_max: null,
    rotacao_rpm: null,
    marcha_rpm: null,
    id: null,
    numero: null,
    motivo: null,
    hora_do_dado: null,
    ha_segundos: null,
    ...extra,
  };
}

export function resposta(
  comando: RespostaChat["comando"],
  blocos: BlocoChat[],
  haDadoSimulado = true,
): RespostaChat {
  return {
    comando,
    blocos,
    gerado_em: "2026-11-12T10:00:05Z",
    ha_dado_simulado: haDadoSimulado,
  };
}

/** /estado com A em atenção, B normal e C sem referência. */
export const ESTADO_EXEMPLO = resposta("estado", [
  bloco({
    tipo: "titulo_maquina",
    maquina: "TORNO-01",
    estado: { texto: "ATENÇÃO", codigo: "atencao" },
  }),
  bloco({
    tipo: "rotacao",
    texto: "Rotação 1120 rpm · marcha 1120 rpm",
    rotacao_rpm: 1120,
    marcha_rpm: 1120,
  }),
  bloco({
    tipo: "ponto",
    ponto: "A",
    estado: { texto: "ATENÇÃO", codigo: "atencao" },
    rms_g: 0.165,
    z_max: 3.6,
  }),
  bloco({
    tipo: "ponto",
    ponto: "B",
    estado: { texto: "NORMAL", codigo: "normal" },
    rms_g: 0.2,
    z_max: 0.4,
  }),
  bloco({
    tipo: "ponto",
    ponto: "C",
    estado: { texto: "SEM REFERÊNCIA", codigo: "sem_referencia" },
    rms_g: 0.06,
  }),
  bloco({ tipo: "idade", texto: "há 3 s", ha_segundos: 3 }),
]);

export const ALARMES_EXEMPLO = resposta("alarmes", [
  bloco({ tipo: "titulo", texto: "Alarmes em aberto: 12" }),
  bloco({
    tipo: "alarme",
    id: 66,
    maquina: "TORNO-01",
    ponto: "A",
    nivel: { texto: "ALARME", codigo: "alarme" },
    estado: {
      texto: "ativo, não reconhecido",
      codigo: "ativo_nao_reconhecido",
    },
    motivo: "A·2X 65,7σ acima do típico da marcha 1120",
    ha_segundos: 95,
  }),
  bloco({
    tipo: "alarme",
    id: 64,
    maquina: "TORNO-01",
    ponto: "C",
    nivel: { texto: "SENSOR", codigo: "sensor" },
    estado: { texto: "ativo, reconhecido", codigo: "ativo_reconhecido" },
    motivo: "o sensor sumiu do envio há 30 s",
    ha_segundos: 320,
  }),
  bloco({ tipo: "aviso", texto: "Mostrando 10 de 12." }),
]);

export const OS_EXEMPLO = resposta("os", [
  bloco({ tipo: "titulo", texto: "Ordens abertas e em andamento: 1" }),
  bloco({
    tipo: "os",
    id: 27,
    numero: "OS-2026-0027",
    maquina: "TORNO-01",
    ponto: "A",
    estado: { texto: "aberta", codigo: "aberta" },
    motivo:
      "Conferir com o técnico o alinhamento e o aperto do conjunto do cabeçote e da placa.",
    ha_segundos: 40,
  }),
]);

export const VELHO_EXEMPLO = resposta("estado", [
  bloco({
    tipo: "titulo_maquina",
    maquina: "TORNO-01",
    estado: { texto: "sem dados há 3 min", codigo: "sem_dados" },
    ha_segundos: 180,
  }),
]);
