import { useQuery } from '@tanstack/react-query'
import * as Haptics from 'expo-haptics'
import { useEffect, useRef, useState, type ComponentRef } from 'react'
import { AccessibilityInfo, KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, View } from 'react-native'

import { enviarMensagemDoChat } from '@/api/chat'
import { consultaLimites } from '@/api/consultas'
import { ErroApi, ErroRede, mensagemDoErro } from '@/api/erros'
import { useSessao } from '@/api/sessao'
import { ALVO_DE_TOQUE, Botao, useCoresDoCampo } from '@/componentes/Basicos'
import { BlocosDoChat } from '@/componentes/BlocosDoChat'
import { Cabecalho } from '@/componentes/Casca'
import { SeloSim } from '@/componentes/Hachura'
import { Texto } from '@/componentes/Texto'
import {
  conversaDoUsuario,
  limparConversa,
  perguntar,
  resolver,
  useConversa,
  type MensagemDoChat,
} from '@/estado/conversaChat'
import { useAgora, useCores } from '@/hooks/basicos'

const ATALHOS = ['/estado', '/alarmes', '/os', '/ajuda'] as const

/**
 * Chat de consulta: o mesmo chat do Telegram e do painel, dentro do app. Só lê (estado, alarmes, ordens de
 * serviço e ajuda): não decide nada nem executa ação. A conversa fica só na memória do app. O tamanho do
 * texto vem da API (ps.chat); aqui nenhum limite é escrito à mão.
 */
export function TelaChat() {
  const sessao = useSessao()
  const usuarioId = sessao.fase === 'autenticada' ? sessao.usuario.id : null
  useEffect(() => {
    if (usuarioId !== null) conversaDoUsuario(usuarioId)
  }, [usuarioId])
  const { mensagens } = useConversa()
  const limites = useQuery(consultaLimites()).data
  const cores = useCores()
  const coresDoCampo = useCoresDoCampo()
  const [texto, setTexto] = useState('')
  const [esperaAte, setEsperaAte] = useState(0)
  const agora = useAgora(1000)
  const rolagem = useRef<ComponentRef<typeof ScrollView>>(null)
  const yDaUltimaPergunta = useRef(0)
  const idDaUltimaPergunta = [...mensagens].reverse().find((m) => m.autor === 'usuario')?.id
  const esperaS = Math.max(0, Math.ceil((esperaAte - agora) / 1000))
  const ocupado = mensagens.some((m) => m.autor === 'chat' && m.pendente)
  const bloqueado = ocupado || esperaS > 0
  const haDadoSimulado = mensagens.some((m) => m.autor === 'chat' && m.resposta?.ha_dado_simulado)

  const enviar = async (bruto: string) => {
    const pergunta = bruto.trim()
    if (!pergunta || bloqueado) return
    setTexto('')
    const id = perguntar(pergunta)
    try {
      resolver(id, { resposta: await enviarMensagemDoChat(pergunta) })
      // um toque leve ao chegar a resposta; nenhum som
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined)
      void AccessibilityInfo.announceForAccessibility('Resposta do chat recebida')
    } catch (e) {
      const espera = e instanceof ErroApi && e.status === 429 ? (e.esperarS ?? 1) : null
      if (espera !== null) setEsperaAte(agora + espera * 1000)
      resolver(id, {
        erro: {
          texto: mensagemDoErro(e),
          semConexao: e instanceof ErroRede,
          esperarS: espera,
        },
      })
    }
  }

  return (
    <KeyboardAvoidingView
      className="flex-1 bg-fundo"
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      testID="tela-chat"
    >
      <Cabecalho
        titulo="Chat"
        subtitulo="só consulta, não executa nenhuma ação"
        voltar
        extra={
          <Pressable
            onPress={limparConversa}
            disabled={mensagens.length === 0}
            accessibilityRole="button"
            accessibilityLabel="Limpar conversa"
            accessibilityState={{ disabled: mensagens.length === 0 }}
            className="items-center justify-center px-2"
            style={{
              minHeight: ALVO_DE_TOQUE,
              opacity: mensagens.length === 0 ? 0.4 : 1,
            }}
            testID="limpar-conversa"
          >
            <Texto tamanho="13" peso="forte">
              Limpar
            </Texto>
          </Pressable>
        }
      />
      {haDadoSimulado ? (
        <View className="flex-row items-center gap-2 border-b border-linha px-4 py-1">
          <SeloSim />
          <Texto tamanho="12" tom="apoio">
            dado simulado, não é medição
          </Texto>
        </View>
      ) : null}
      <ScrollView
        ref={rolagem}
        className="flex-1"
        contentContainerStyle={{ padding: 16, gap: 12, flexGrow: 1 }}
        // a conversa mostra o começo da resposta nova (as longas começam pelo título): a última pergunta vai ao topo
        onContentSizeChange={() => rolagem.current?.scrollTo({ y: yDaUltimaPergunta.current, animated: false })}
        keyboardShouldPersistTaps="handled"
        accessibilityLiveRegion="polite"
        testID="conversa-do-chat"
      >
        {mensagens.length === 0 ? (
          <View className="gap-2">
            <Texto tom="apoio">Nenhuma pergunta ainda. Toque num atalho ou escreva, por exemplo, /estado.</Texto>
            <Texto tamanho="13" tom="apoio">
              A conversa fica só na memória do app: some quando você fecha o app.
            </Texto>
          </View>
        ) : (
          mensagens.map((m) => (
            <Mensagem
              key={m.id}
              mensagem={m}
              aoPosicionar={m.id === idDaUltimaPergunta ? (y) => (yDaUltimaPergunta.current = y) : undefined}
              bloqueado={bloqueado}
              aoRepetir={(t) => void enviar(t)}
            />
          ))
        )}
      </ScrollView>
      <View className="gap-2 border-t border-linha bg-modulo px-4 pt-2 pb-3">
        <View className="flex-row flex-wrap gap-2" accessibilityLabel="Atalhos">
          {ATALHOS.map((a) => (
            <Pressable
              key={a}
              onPress={() => void enviar(a)}
              disabled={bloqueado}
              accessibilityRole="button"
              accessibilityLabel={a}
              accessibilityState={{ disabled: bloqueado }}
              className="items-center justify-center border border-linha-forte bg-modulo px-3"
              style={{
                minHeight: ALVO_DE_TOQUE,
                opacity: bloqueado ? 0.5 : 1,
                borderRadius: 2,
              }}
              testID={`atalho-${a.slice(1)}`}
            >
              <Texto familia="mono" peso="forte" tamanho="15">
                {a}
              </Texto>
            </Pressable>
          ))}
        </View>
        <View className="flex-row items-center gap-2">
          <TextInput
            value={texto}
            onChangeText={setTexto}
            onSubmitEditing={() => void enviar(texto)}
            maxLength={limites?.chat.texto_max}
            returnKeyType="send"
            autoCapitalize="none"
            autoCorrect={false}
            placeholder="/estado, /alarmes, /os ou /ajuda"
            placeholderTextColor={cores.fraco}
            accessibilityLabel="Pergunta ao chat"
            maxFontSizeMultiplier={1.3}
            {...coresDoCampo}
            className="flex-1 border border-linha-forte bg-rebaixo px-3 font-sans text-texto"
            style={{ minHeight: ALVO_DE_TOQUE, fontSize: 15, borderRadius: 2 }}
            testID="texto-do-chat"
          />
          <View style={{ minWidth: 96 }}>
            <Botao
              titulo={esperaS > 0 ? `Aguarde ${esperaS} s` : 'Enviar'}
              variante="acao"
              desabilitado={bloqueado || texto.trim() === ''}
              onPress={() => void enviar(texto)}
              testID="enviar-chat"
            />
          </View>
        </View>
        {limites ? (
          <Texto tamanho="12" tom="apoio">
            Até {limites.chat.texto_max} caracteres por mensagem.
          </Texto>
        ) : null}
      </View>
    </KeyboardAvoidingView>
  )
}

function Mensagem({
  mensagem,
  aoPosicionar,
  bloqueado,
  aoRepetir,
}: {
  mensagem: MensagemDoChat
  bloqueado: boolean
  aoRepetir: (texto: string) => void
  aoPosicionar?: (y: number) => void
}) {
  if (mensagem.autor === 'usuario') {
    return (
      <View className="items-end" testID="mensagem-do-usuario" onLayout={(e) => aoPosicionar?.(e.nativeEvent.layout.y)}>
        <View className="max-w-[85%] border border-linha-forte bg-rebaixo px-3 py-2">
          <Texto familia="mono" tamanho="13" accessibilityLabel={`Você: ${mensagem.texto}`}>
            {mensagem.texto}
          </Texto>
        </View>
      </View>
    )
  }
  return (
    <View
      className="gap-2 border border-linha bg-modulo px-3 py-2"
      testID="mensagem-do-chat"
      accessibilityLabel="Resposta do chat"
    >
      {mensagem.pendente ? (
        <Texto tom="apoio">Consultando…</Texto>
      ) : mensagem.erro ? (
        <View className="gap-2" accessibilityRole="alert">
          <Texto>{mensagem.erro.texto}</Texto>
          {mensagem.erro.esperarS === null ? (
            <Botao titulo="Tentar de novo" desabilitado={bloqueado} onPress={() => aoRepetir(mensagem.pergunta)} />
          ) : null}
        </View>
      ) : mensagem.resposta ? (
        <BlocosDoChat resposta={mensagem.resposta} />
      ) : null}
    </View>
  )
}
