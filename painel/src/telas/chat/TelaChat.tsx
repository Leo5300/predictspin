import { useQuery } from '@tanstack/react-query'
import { useEffect, useRef, useState, type RefObject, type SyntheticEvent } from 'react'

import { enviarMensagemDoChat } from '@/api/adaptadores/chat'
import { consultaLimites } from '@/api/adaptadores/referencia'
import { ErroApi, ErroRede, mensagemDoErro } from '@/api/erros'
import { useSessao } from '@/api/sessao'
import { BlocosDoChat } from '@/componentes/chat/BlocosDoChat'
import { Modulo, Painel } from '@/componentes/instrumento/Modulo'
import { SeloSim } from '@/componentes/instrumento/SeloSim'
import { Button } from '@/componentes/ui/button'
import { Input } from '@/componentes/ui/input'
import {
  conversaDoUsuario,
  limparConversa,
  perguntar,
  resolver,
  useConversa,
  type MensagemDoChat,
} from '@/estado/conversaChat'
import { useSegundo } from '@/estado/relogio'
import { cn } from '@/lib/utils'

const ATALHOS = ['/estado', '/alarmes', '/os', '/ajuda'] as const

/**
 * Chat de consulta: o mesmo chat do Telegram, dentro do painel. Só lê (estado, alarmes, ordens de serviço e
 * ajuda), não decide nada e não executa ação. A conversa fica só na memória da aba. O tamanho do texto e o
 * limite de mensagens vêm da API (ps.chat); aqui nenhum número é escrito à mão.
 */
export function TelaChat() {
  const sessao = useSessao()
  const usuarioId = sessao.fase === 'autenticada' ? sessao.usuario.id : null
  useEffect(() => {
    if (usuarioId !== null) conversaDoUsuario(usuarioId)
  }, [usuarioId])
  const { mensagens } = useConversa()
  const limites = useQuery(consultaLimites()).data
  const [texto, setTexto] = useState('')
  const [esperaAte, setEsperaAte] = useState(0)
  const { epocaMs } = useSegundo()
  const campo = useRef<HTMLInputElement>(null)
  const esperaS = Math.max(0, Math.ceil((esperaAte - epocaMs) / 1000))
  const ocupado = mensagens.some((m) => m.autor === 'chat' && m.pendente)
  const haDadoSimulado = mensagens.some((m) => m.autor === 'chat' && m.resposta?.ha_dado_simulado)

  // a conversa mostra o começo da resposta nova (as longas começam pelo título): a última pergunta vai ao topo
  const ultimaPergunta = useRef<HTMLDivElement>(null)
  const idDaUltimaPergunta = [...mensagens].reverse().find((m) => m.autor === 'usuario')?.id
  useEffect(() => {
    // o jsdom dos testes não tem scrollIntoView
    // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
    ultimaPergunta.current?.scrollIntoView?.({ block: 'start' })
  }, [mensagens])

  const enviar = async (bruto: string) => {
    const pergunta = bruto.trim()
    if (!pergunta || ocupado || esperaS > 0) return
    setTexto('')
    const id = perguntar(pergunta)
    try {
      resolver(id, { resposta: await enviarMensagemDoChat(pergunta) })
    } catch (e) {
      const espera = e instanceof ErroApi && e.status === 429 ? (e.esperarS ?? 1) : null
      if (espera !== null) setEsperaAte(epocaMs + espera * 1000)
      resolver(id, {
        erro: { texto: mensagemDoErro(e), sem_conexao: e instanceof ErroRede, esperar_s: espera },
      })
    }
    campo.current?.focus()
  }

  const aoEnviar = (e: SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault()
    void enviar(texto)
  }

  return (
    <div className="flex flex-col gap-3">
      <header className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <h1 className="text-24 font-semibold">Chat</h1>
        {haDadoSimulado ? <SeloSim /> : null}
      </header>
      <Painel>
        <Modulo
          rotulo="Conversa"
          explica="chat"
          simulado={haDadoSimulado}
          detalhe="só consulta; a conversa some ao recarregar a página"
          acoes={
            <Button
              variant="outline"
              onClick={() => {
                limparConversa()
                campo.current?.focus()
              }}
              disabled={mensagens.length === 0}
            >
              Limpar conversa
            </Button>
          }
        >
          <div
            role="log"
            aria-live="polite"
            aria-relevant="additions"
            aria-label="Conversa com o chat"
            // a conversa rola: precisa receber o foco para ser lida com as setas do teclado
            // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
            tabIndex={0}
            data-testid="conversa-do-chat"
            className="flex max-h-[64vh] min-h-56 flex-col gap-3 overflow-y-auto py-1 focus-visible:outline-2 focus-visible:outline-foco max-md:max-h-none"
          >
            {mensagens.length === 0 ? (
              <p className="text-comum text-apoio">
                Nenhuma pergunta ainda. Use um atalho abaixo ou escreva, por exemplo, /estado.
              </p>
            ) : (
              mensagens.map((m) => (
                <Mensagem
                  key={m.id}
                  mensagem={m}
                  referencia={m.id === idDaUltimaPergunta ? ultimaPergunta : undefined}
                  aoRepetir={(t) => void enviar(t)}
                  bloqueado={ocupado || esperaS > 0}
                />
              ))
            )}
          </div>
          <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Atalhos">
            {ATALHOS.map((a) => (
              <Button
                key={a}
                variant="outline"
                disabled={ocupado || esperaS > 0}
                onClick={() => void enviar(a)}
              >
                <span className="valor">{a}</span>
              </Button>
            ))}
          </div>
          <form onSubmit={aoEnviar} className="mt-2 flex flex-wrap items-start gap-2">
            <label htmlFor="texto-do-chat" className="sr-only">
              Pergunta ao chat
            </label>
            <Input
              id="texto-do-chat"
              ref={campo}
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              maxLength={limites?.chat.texto_max}
              autoComplete="off"
              placeholder="/estado, /alarmes, /os ou /ajuda"
              aria-describedby="ajuda-do-chat"
              className="min-w-0 flex-1 basis-56"
            />
            <Button type="submit" disabled={ocupado || esperaS > 0 || texto.trim() === ''}>
              {esperaS > 0 ? `Aguarde ${esperaS} s` : 'Enviar'}
            </Button>
          </form>
          <p id="ajuda-do-chat" className="mt-2 text-12 text-apoio">
            Enter envia. O chat só lê: não reconhece alarme, não assume nem conclui ordem de
            serviço.
            {limites ? ` Até ${limites.chat.texto_max} caracteres por mensagem.` : ''}
          </p>
        </Modulo>
      </Painel>
    </div>
  )
}

function Mensagem({
  mensagem,
  referencia,
  aoRepetir,
  bloqueado,
}: {
  mensagem: MensagemDoChat
  aoRepetir: (texto: string) => void
  bloqueado: boolean
  referencia?: RefObject<HTMLDivElement | null>
}) {
  if (mensagem.autor === 'usuario') {
    return (
      <div ref={referencia} className="flex justify-end" data-autor="usuario">
        <p className="valor max-w-[85%] border border-linha-forte bg-rebaixo px-3 py-2 text-comum text-texto [overflow-wrap:anywhere]">
          <span className="sr-only">Você: </span>
          {mensagem.texto}
        </p>
      </div>
    )
  }
  return (
    <div
      data-autor="chat"
      aria-busy={mensagem.pendente || undefined}
      className={cn(
        'flex max-w-full flex-col gap-2 border border-linha bg-modulo px-3 py-2 @min-[40rem]:max-w-[92%]',
      )}
    >
      {mensagem.resposta?.ha_dado_simulado ? (
        <span aria-hidden="true" className="hachura -mx-3 -mt-2 h-1.5 border-b border-linha" />
      ) : null}
      <span className="sr-only">Chat: </span>
      {mensagem.pendente ? (
        <p className="text-comum text-apoio">Consultando…</p>
      ) : mensagem.erro ? (
        <div role="alert" className="flex flex-col items-start gap-2">
          <p className="text-comum text-texto">{mensagem.erro.texto}</p>
          {mensagem.erro.esperar_s === null ? (
            <Button
              variant="outline"
              disabled={bloqueado}
              onClick={() => aoRepetir(mensagem.pergunta)}
            >
              Tentar de novo
            </Button>
          ) : null}
        </div>
      ) : mensagem.resposta ? (
        <BlocosDoChat resposta={mensagem.resposta} />
      ) : null}
    </div>
  )
}
