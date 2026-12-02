import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import type { ReactNode } from "react";
import { Pressable, View } from "react-native";

import { consultaLimites } from "@/api/consultas";
import type { BlocoChat, RespostaChat } from "@/api/tipos";
import {
  aparenciaDaOs,
  aparenciaDoBlocoDeAlarme,
  aparenciaDoEstado,
  destinoDaListaCortada,
  ehSituacaoSemAvaliacao,
} from "@/dominio/chat";
import { formatarG, formatarIdade, formatarZ } from "@/dominio/formato";

import { ALVO_DE_TOQUE, SeloEstado } from "./Basicos";
import { SeloSim } from "./Hachura";
import { ReguaDesvio } from "./Instrumento";
import { Texto } from "./Texto";

/**
 * Os blocos da resposta do chat, com os mesmos componentes do resto do app. A API manda o estado em texto
 * e em código; a forma e a cor são daqui (cor só no que está em desvio). O texto do servidor entra sempre
 * como texto: o app não interpreta marcação nenhuma.
 */
export function BlocosDoChat({ resposta }: { resposta: RespostaChat }) {
  const limites = useQuery(consultaLimites()).data;
  const regua = limites
    ? { z_atencao: limites.alarme.z_atencao, z_alarme: limites.alarme.z_alarme }
    : null;
  const semDados = resposta.blocos.some(
    (b) => b.tipo === "titulo_maquina" && b.estado?.codigo === "sem_dados",
  );
  const semReferencia = resposta.blocos.some(
    (b) => b.tipo === "ponto" && ehSituacaoSemAvaliacao(b.estado?.codigo),
  );
  return (
    <View className="gap-2" testID="chat-resposta">
      {resposta.blocos.map((bloco, i) => (
        <Bloco
          key={`${bloco.tipo}-${bloco.id ?? i}`}
          bloco={bloco}
          comando={resposta.comando}
          regua={regua}
        />
      ))}
      {semDados ? (
        <Texto tamanho="13" tom="apoio">
          O número de antes não vale como o de agora. Confira se o dispositivo
          está ligado e na rede.
        </Texto>
      ) : null}
      {semReferencia ? (
        <Texto tamanho="13" tom="apoio">
          Sem referência o ponto não é avaliado. Grave a referência na aba
          Coleta.
        </Texto>
      ) : null}
    </View>
  );
}

type Regua = { z_atencao: number; z_alarme: number } | null;

function Bloco({
  bloco,
  comando,
  regua,
}: {
  bloco: BlocoChat;
  comando: RespostaChat["comando"];
  regua: Regua;
}) {
  switch (bloco.tipo) {
    case "titulo":
      return (
        <Texto peso="forte" accessibilityRole="header">
          {bloco.texto}
        </Texto>
      );
    case "titulo_maquina":
      return <TituloDaMaquina bloco={bloco} />;
    case "rotacao":
      return (
        <Texto familia="mono" tamanho="13">
          {bloco.texto}
        </Texto>
      );
    case "ponto":
      return <LinhaDoPonto bloco={bloco} regua={regua} />;
    case "idade":
      return (
        <Texto tamanho="12" tom="apoio">
          há {formatarIdade(bloco.ha_segundos)}
        </Texto>
      );
    case "alarme":
      return <LinhaDeAlarme bloco={bloco} />;
    case "os":
      return <LinhaDeOs bloco={bloco} />;
    case "comando":
      return (
        <Texto tamanho="13">
          <Texto familia="mono" peso="forte" tamanho="13">
            {bloco.rotulo}
          </Texto>
          : {bloco.texto}
        </Texto>
      );
    case "aviso": {
      const destino = destinoDaListaCortada(comando);
      return (
        <View
          className="border border-linha bg-rebaixo px-3 py-2"
          testID="chat-aviso"
        >
          <Texto tamanho="13">
            {bloco.texto}
            {destino ? ` ${destino}` : ""}
          </Texto>
        </View>
      );
    }
    default:
      return <Texto tamanho="13">{bloco.texto}</Texto>;
  }
}

function TituloDaMaquina({ bloco }: { bloco: BlocoChat }) {
  const aparencia = bloco.estado ? aparenciaDoEstado(bloco.estado) : null;
  return (
    <View className="flex-row flex-wrap items-center gap-x-3 gap-y-1">
      <Texto familia="mono" peso="forte" tamanho="18">
        {bloco.maquina}
      </Texto>
      {bloco.simulado ? <SeloSim /> : null}
      {aparencia ? (
        <SeloEstado
          rotulo={aparencia.rotulo}
          forma={aparencia.forma}
          tom={aparencia.tom}
          tracejado={aparencia.tracejado}
        />
      ) : null}
    </View>
  );
}

function LinhaDoPonto({ bloco, regua }: { bloco: BlocoChat; regua: Regua }) {
  const aparencia = bloco.estado ? aparenciaDoEstado(bloco.estado) : null;
  const codigo = bloco.estado?.codigo;
  const avaliado =
    codigo === "normal" || codigo === "atencao" || codigo === "alarme";
  const z = bloco.z_max;
  return (
    <View
      className="gap-1 border-b border-linha pb-2"
      testID={`chat-ponto-${bloco.ponto}`}
      accessible
      accessibilityLabel={`Ponto ${bloco.ponto}: ${bloco.estado?.texto ?? ""}${bloco.rms_g !== null ? `, RMS ${formatarG(bloco.rms_g)} g` : ""}`}
    >
      <View className="flex-row flex-wrap items-center gap-x-3 gap-y-1">
        <Texto familia="mono" peso="forte" tamanho="18">
          {bloco.ponto}
        </Texto>
        {aparencia ? (
          <SeloEstado
            rotulo={aparencia.rotulo}
            forma={aparencia.forma}
            tom={aparencia.tom}
            tracejado={aparencia.tracejado}
          />
        ) : null}
      </View>
      {bloco.rms_g !== null ? (
        <Texto familia="mono" tamanho="13">
          RMS {formatarG(bloco.rms_g)} g
          {avaliado && z !== null ? `  ·  z ${formatarZ(z)}` : ""}
        </Texto>
      ) : null}
      {avaliado && z !== null && regua ? (
        <ReguaDesvio z={z} limites={regua} />
      ) : null}
    </View>
  );
}

function Linha({
  rotuloAcessivel,
  aoToque,
  children,
  testID,
}: {
  rotuloAcessivel: string;
  aoToque: () => void;
  children: ReactNode;
  testID: string;
}) {
  return (
    <Pressable
      onPress={aoToque}
      accessibilityRole="button"
      accessibilityLabel={rotuloAcessivel}
      testID={testID}
      className="gap-1 border border-linha bg-modulo px-3 py-2"
      style={{ minHeight: ALVO_DE_TOQUE }}
    >
      {children}
    </Pressable>
  );
}

function LinhaDeAlarme({ bloco }: { bloco: BlocoChat }) {
  const aparencia = aparenciaDoBlocoDeAlarme(bloco);
  return (
    <Linha
      testID={`chat-alarme-${bloco.id}`}
      rotuloAcessivel={`${aparencia.rotulo}, ${bloco.maquina} ponto ${bloco.ponto}, ${bloco.estado?.texto ?? ""}. Abrir o alarme`}
      aoToque={() =>
        router.push({
          pathname: "/alarmes/[alertaId]",
          params: { alertaId: String(bloco.id) },
        })
      }
    >
      <View className="flex-row flex-wrap items-center gap-x-3 gap-y-1">
        <SeloEstado
          rotulo={aparencia.rotulo}
          forma={aparencia.forma}
          tom={aparencia.tom}
          vazada={aparencia.vazado}
        />
        <Texto familia="mono" peso="forte" tamanho="13">
          {bloco.maquina} · ponto {bloco.ponto}
        </Texto>
        {bloco.simulado ? <SeloSim /> : null}
      </View>
      {bloco.motivo ? <Texto tamanho="13">{bloco.motivo}</Texto> : null}
      <Texto tamanho="12" tom="apoio">
        {bloco.estado?.texto} · há {formatarIdade(bloco.ha_segundos)}
      </Texto>
    </Linha>
  );
}

function LinhaDeOs({ bloco }: { bloco: BlocoChat }) {
  const aparencia = aparenciaDaOs(bloco.estado?.codigo);
  return (
    <Linha
      testID={`chat-os-${bloco.id}`}
      rotuloAcessivel={`Ordem de serviço ${bloco.numero}, ${bloco.estado?.texto ?? ""}. Abrir a ordem`}
      aoToque={() =>
        router.push({
          pathname: "/ordens/[osId]",
          params: { osId: String(bloco.id) },
        })
      }
    >
      <View className="flex-row flex-wrap items-center gap-x-3 gap-y-1">
        <SeloEstado
          rotulo={aparencia.rotulo}
          forma={aparencia.forma}
          tom={aparencia.tom}
          tracejado={aparencia.tracejado}
        />
        <Texto familia="mono" peso="forte" tamanho="13">
          {bloco.numero}
        </Texto>
        {bloco.simulado ? <SeloSim /> : null}
      </View>
      <Texto tamanho="13" tom="apoio">
        {bloco.maquina} · ponto {bloco.ponto}
      </Texto>
      {bloco.motivo ? <Texto tamanho="13">{bloco.motivo}</Texto> : null}
    </Linha>
  );
}
