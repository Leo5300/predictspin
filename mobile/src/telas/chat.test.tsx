import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import * as Haptics from "expo-haptics";
import * as SecureStore from "expo-secure-store";
import { router } from "expo-router";

import { reiniciarSaudeParaTeste } from "@/api/saude";
import { iniciarSessao, reiniciarSessaoParaTeste } from "@/api/sessao";
import {
  conversaDoUsuario,
  reiniciarConversa,
  useConversa,
} from "@/estado/conversaChat";
import { reiniciarPreferenciasParaTeste } from "@/estado/preferencias";
import { erroDaApi, montar, simularApi, type Rota } from "@/testes/ajudantes";
import {
  ALARMES_EXEMPLO,
  bloco,
  ESTADO_EXEMPLO,
  OS_EXEMPLO,
  resposta,
  VELHO_EXEMPLO,
} from "@/testes/exemplosDoChat";
import { LIMITES, respostaLogin } from "@/testes/exemplos";

import { TelaChat } from "./TelaChat";

jest.mock("expo-router", () => ({
  ...jest.requireActual("expo-router"),
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn() },
}));

const guardado = (SecureStore as unknown as { __guardado: Map<string, string> })
  .__guardado;

const porComando: Record<string, unknown> = {
  "/estado": ESTADO_EXEMPLO,
  "/alarmes": ALARMES_EXEMPLO,
  "/os": OS_EXEMPLO,
};

/** A API falsa: os limites e a rota do chat. Devolve os textos que chegaram. */
function ligar(
  chat: (texto: string) => ReturnType<Rota> = (t) => ({
    corpo: porComando[t] ?? ESTADO_EXEMPLO,
  }),
) {
  const textos: string[] = [];
  const { fetchSimulado } = simularApi({
    "GET /api/v1/alarmes/limites": () => ({ corpo: LIMITES }),
    "POST /api/v1/chat/mensagens": ({ corpo }) => {
      const texto = (corpo as { texto: string }).texto;
      textos.push(texto);
      return chat(texto);
    },
  });
  return { textos, fetchSimulado };
}

beforeAll(async () => {
  await iniciarSessao(respostaLogin("OPERADOR"));
  ligar();
  const { unmount } = await montar(<TelaChat />);
  await unmount();
}, 120_000);

beforeEach(async () => {
  guardado.clear();
  reiniciarSaudeParaTeste();
  reiniciarPreferenciasParaTeste();
  reiniciarConversa();
  jest.mocked(router.push).mockClear();
  jest.mocked(Haptics.impactAsync).mockClear();
  reiniciarSessaoParaTeste();
  await iniciarSessao(respostaLogin("OPERADOR"));
});

afterAll(() => {
  reiniciarSessaoParaTeste();
  reiniciarSaudeParaTeste();
});

describe("Chat do app", () => {
  it("começa vazio, avisa que só consulta e que a conversa some, com 4 atalhos", async () => {
    ligar();
    await montar(<TelaChat />);
    expect(await screen.findByText(/Nenhuma pergunta ainda/)).toBeTruthy();
    expect(screen.getByText(/some quando você fecha o app/)).toBeTruthy();
    expect(
      screen.getByText(/só consulta, não executa nenhuma ação/),
    ).toBeTruthy();
    for (const a of ["estado", "alarmes", "os", "ajuda"])
      expect(screen.getByTestId(`atalho-${a}`)).toBeTruthy();
    expect(
      await screen.findByText("Até 200 caracteres por mensagem."),
    ).toBeTruthy();
    expect(screen.getByTestId("texto-do-chat").props.maxLength).toBe(200);
  });

  it("atalho /estado: máquina, estados em texto, SIM e um bloco por ponto; haptics leve na resposta", async () => {
    const { textos } = ligar();
    await montar(<TelaChat />);
    await fireEvent.press(await screen.findByTestId("atalho-estado"));
    expect(await screen.findByTestId("chat-resposta")).toBeTruthy();
    expect(textos).toEqual(["/estado"]);
    expect(screen.getByText("TORNO-01")).toBeTruthy();
    for (const p of ["A", "B", "C"])
      expect(screen.getByTestId(`chat-ponto-${p}`)).toBeTruthy();
    expect(screen.getAllByText("ATENÇÃO").length).toBeGreaterThan(0);
    expect(screen.getAllByText("SIM").length).toBeGreaterThan(0);
    expect(screen.getByText(/Grave a referência na aba Coleta/)).toBeTruthy();
    await waitFor(() =>
      expect(Haptics.impactAsync).toHaveBeenCalledWith("light"),
    );
  });

  it("digitar e enviar pelo teclado", async () => {
    const { textos } = ligar();
    await montar(<TelaChat />);
    await fireEvent.changeText(
      await screen.findByTestId("texto-do-chat"),
      "  /alarmes ",
    );
    await fireEvent(screen.getByTestId("texto-do-chat"), "submitEditing");
    expect(await screen.findByTestId("chat-alarme-66")).toBeTruthy();
    expect(textos).toEqual(["/alarmes"]);
    expect(screen.getByTestId("texto-do-chat").props.value).toBe("");
  });

  it("alarme e OS abrem o detalhe que já existe", async () => {
    ligar();
    await montar(<TelaChat />);
    await fireEvent.press(await screen.findByTestId("atalho-alarmes"));
    await fireEvent.press(await screen.findByTestId("chat-alarme-66"));
    expect(router.push).toHaveBeenCalledWith({
      pathname: "/alarmes/[alertaId]",
      params: { alertaId: "66" },
    });
    expect(
      screen.getByText(/Mostrando 10 de 12\. Veja todos na aba Alarmes\./),
    ).toBeTruthy();
    expect(screen.getByText("INSTRUMENTO")).toBeTruthy();

    await fireEvent.press(screen.getByTestId("atalho-os"));
    await fireEvent.press(await screen.findByTestId("chat-os-27"));
    expect(router.push).toHaveBeenCalledWith({
      pathname: "/ordens/[osId]",
      params: { osId: "27" },
    });
  });

  it("vazio honesto e dado velho sem nenhum valor", async () => {
    ligar((t) => ({
      corpo:
        t === "/alarmes"
          ? resposta(
              "alarmes",
              [
                bloco({
                  tipo: "texto",
                  texto: "Nenhum alarme em aberto.",
                  simulado: false,
                }),
              ],
              false,
            )
          : VELHO_EXEMPLO,
    }));
    await montar(<TelaChat />);
    await fireEvent.press(await screen.findByTestId("atalho-alarmes"));
    expect(await screen.findByText("Nenhum alarme em aberto.")).toBeTruthy();
    expect(screen.queryByText("SIM")).toBeNull();
    await fireEvent.press(screen.getByTestId("atalho-estado"));
    expect(await screen.findByText("sem dados há 3 min")).toBeTruthy();
    expect(screen.queryByTestId("chat-ponto-A")).toBeNull();
    expect(
      screen.getByText(/Confira se o dispositivo está ligado e na rede/),
    ).toBeTruthy();
  });

  it("texto do servidor com marcação aparece como texto", async () => {
    const perigoso = "<b>negrito</b><script>alert(1)</script>";
    ligar(() => ({
      corpo: resposta("alarmes", [bloco({ tipo: "titulo", texto: perigoso })]),
    }));
    await montar(<TelaChat />);
    await fireEvent.press(await screen.findByTestId("atalho-alarmes"));
    expect(await screen.findByText(perigoso)).toBeTruthy();
  });

  it("sem conexão: mensagem e tentar de novo", async () => {
    let falhar = true;
    ligar((t) => {
      if (falhar) throw new TypeError("offline");
      return { corpo: porComando[t] };
    });
    await montar(<TelaChat />);
    await fireEvent.press(await screen.findByTestId("atalho-estado"));
    expect(
      await screen.findByText(/Acordando o servidor|Sem conexão/),
    ).toBeTruthy();
    falhar = false;
    await fireEvent.press(screen.getByText("Tentar de novo"));
    expect(await screen.findByTestId("chat-ponto-A")).toBeTruthy();
  });

  it("429: mostra quanto esperar e segura o envio", async () => {
    ligar(() => ({
      ...erroDaApi(429, "Muitas mensagens em pouco tempo. Espere 42 s."),
      cabecalhos: { "Retry-After": "42" },
    }));
    await montar(<TelaChat />);
    await fireEvent.press(await screen.findByTestId("atalho-estado"));
    expect(await screen.findByText(/Tente de novo em 42 s/)).toBeTruthy();
    expect(await screen.findByText(/Aguarde 4\d s/)).toBeTruthy();
    expect(
      screen.getByTestId("atalho-alarmes").props.accessibilityState.disabled,
    ).toBe(true);
  });

  it("limpar apaga a conversa, e outra pessoa nunca vê a anterior", async () => {
    ligar();
    await montar(<TelaChat />);
    await fireEvent.press(await screen.findByTestId("atalho-estado"));
    await screen.findByTestId("chat-resposta");
    await fireEvent.press(screen.getByTestId("limpar-conversa"));
    expect(screen.queryByTestId("chat-resposta")).toBeNull();
    await fireEvent.press(screen.getByTestId("atalho-estado"));
    await screen.findByTestId("chat-resposta");

    let quantas = -1;
    function Espia() {
      quantas = useConversa().mensagens.length;
      return null;
    }
    await montar(<Espia />);
    expect(quantas).toBe(2);
    const { act } = jest.requireActual<
      typeof import("@testing-library/react-native")
    >("@testing-library/react-native");
    await act(async () => conversaDoUsuario(999));
    expect(quantas).toBe(0);
  });
});
