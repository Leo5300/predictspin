import {
  aparenciaDaOs,
  aparenciaDoBlocoDeAlarme,
  aparenciaDoEstado,
  destinoDaListaCortada,
  ehSituacaoSemAvaliacao,
} from "./chat";

describe("aparência dos estados do chat", () => {
  it("forma e tom: cor só no desvio", () => {
    expect(aparenciaDoEstado({ texto: "NORMAL", codigo: "normal" })).toEqual({
      rotulo: "NORMAL",
      forma: "circulo",
      tom: "neutro",
      tracejado: false,
    });
    expect(
      aparenciaDoEstado({ texto: "ATENÇÃO", codigo: "atencao" }),
    ).toMatchObject({ forma: "triangulo", tom: "atencao" });
    expect(
      aparenciaDoEstado({ texto: "ALARME", codigo: "alarme" }),
    ).toMatchObject({ forma: "losango", tom: "alarme" });
    expect(
      aparenciaDoEstado({ texto: "PROBLEMA NO SENSOR", codigo: "sensor" }),
    ).toMatchObject({ forma: "quadrado", tom: "info" });
  });

  it("o que não é avaliação fica tracejado e sem cor", () => {
    for (const codigo of [
      "sem_referencia",
      "sem_referencia_completa",
      "calibracao_diferente",
      "nao_avaliavel",
      "sem_leitura",
      "sem_avaliacao",
      "sem_dados",
    ]) {
      expect(aparenciaDoEstado({ texto: codigo, codigo })).toMatchObject({
        forma: "anel",
        tom: "apagado",
        tracejado: true,
      });
    }
    expect(ehSituacaoSemAvaliacao("sem_referencia")).toBe(true);
    expect(ehSituacaoSemAvaliacao("sem_dados")).toBe(false);
    expect(ehSituacaoSemAvaliacao(undefined)).toBe(false);
  });

  it("alarme e instrumento seguem a tabela da lista de alarmes", () => {
    const alarme = aparenciaDoBlocoDeAlarme({
      nivel: { texto: "ALARME", codigo: "alarme" },
      estado: { texto: "ativo", codigo: "ativo_nao_reconhecido" },
    });
    expect(alarme).toMatchObject({
      rotulo: "ALARME",
      tom: "alarme",
      pisca: true,
    });
    const atencao = aparenciaDoBlocoDeAlarme({
      nivel: { texto: "ATENÇÃO", codigo: "atencao" },
      estado: { texto: "ativo", codigo: "ativo_reconhecido" },
    });
    expect(atencao).toMatchObject({
      rotulo: "ATENÇÃO",
      tom: "atencao",
      pisca: false,
    });
    const sensor = aparenciaDoBlocoDeAlarme({
      nivel: { texto: "SENSOR", codigo: "sensor" },
      estado: { texto: "ativo", codigo: "ativo_reconhecido" },
    });
    expect(sensor).toMatchObject({ rotulo: "INSTRUMENTO", forma: "quadrado" });
    const voltou = aparenciaDoBlocoDeAlarme({
      nivel: { texto: "ALARME", codigo: "alarme" },
      estado: { texto: "voltou", codigo: "normalizado_nao_reconhecido" },
    });
    expect(voltou).toMatchObject({ tom: "apagado", vazado: true });
    const suprimido = aparenciaDoBlocoDeAlarme({
      nivel: { texto: "ALARME", codigo: "alarme" },
      estado: { texto: "suprimido", codigo: "suprimido" },
    });
    expect(suprimido).toMatchObject({ tom: "apagado", riscado: true });
  });

  it("OS: neutra, sem cor de desvio", () => {
    expect(aparenciaDaOs("aberta")).toMatchObject({
      rotulo: "ABERTA",
      tom: "neutro",
    });
    expect(aparenciaDaOs("em_andamento")).toMatchObject({
      rotulo: "EM ANDAMENTO",
    });
    expect(aparenciaDaOs("concluida")).toMatchObject({ tom: "apagado" });
    expect(aparenciaDaOs("cancelada")).toMatchObject({ tracejado: true });
  });

  it("lista cortada diz onde ver o resto", () => {
    expect(destinoDaListaCortada("alarmes")).toBe("Veja todos na aba Alarmes.");
    expect(destinoDaListaCortada("os")).toBe("Veja todas na aba OS.");
    expect(destinoDaListaCortada("estado")).toBeNull();
    expect(destinoDaListaCortada(null)).toBeNull();
  });
});
