import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { TimerOff } from 'lucide-react'
import type { ReactNode } from 'react'

import type { BlocoChat, EstadoChat, RespostaChat } from '@/api/adaptadores/chat'
import { consultaLimites } from '@/api/adaptadores/referencia'
import { SeloDeEstado } from '@/componentes/alarmes/SeloDeEstado'
import { Idade } from '@/componentes/instrumento/Idade'
import { ReguaDesvio } from '@/componentes/instrumento/ReguaDesvio'
import { SeloAvaliacao } from '@/componentes/instrumento/Selos'
import { SeloSim } from '@/componentes/instrumento/SeloSim'
import { EstadoDoPonto } from '@/componentes/instrumento/EstadoDoPonto'
import { Explica } from '@/componentes/ui/explica'
import { desvioDoZ, classeDoDesvio, reguaEmZ } from '@/dominio/estado'
import { formatarG, formatarHora, formatarNumero } from '@/dominio/formato'
import { SELO_DA_OS, SITUACOES, seloDoBloco } from '@/dominio/chat'
import { cn } from '@/lib/utils'

/**
 * Os blocos da resposta do chat, desenhados com os mesmos componentes do resto do painel. A API manda o
 * estado em texto e em código; a forma e a cor são daqui (ISA-101: cor só no que está em desvio). Todo texto
 * que vem do servidor entra como texto (nunca como marcação).
 */

const PILULA_NEUTRA =
  'inline-flex h-6 shrink-0 items-center border border-dashed border-linha-forte px-1.5 text-12 font-medium tracking-[0.06em] whitespace-nowrap text-apoio uppercase'

/** Estado de um ponto ou da máquina: forma, cor (só no desvio) e texto. */
function EstadoDoBloco({ estado }: { estado: EstadoChat }) {
  const { codigo, texto } = estado
  if (codigo === 'normal' || codigo === 'atencao' || codigo === 'alarme') {
    return <SeloAvaliacao avaliacao={codigo} />
  }
  if (codigo === 'sensor') {
    return (
      <span className="inline-flex flex-wrap items-center gap-1.5">
        <SeloDeEstado estado="instrumento" />
        <span className="text-comum text-texto">{texto.toLowerCase()}</span>
      </span>
    )
  }
  if (SITUACOES.includes(codigo)) return <EstadoDoPonto avaliacao={{ situacao: codigo }} />
  if (codigo === 'sem_dados') {
    return (
      <span
        data-estado-chat="sem_dados"
        className="inline-flex items-center gap-1 border border-dashed border-linha-forte px-1 py-0.5 text-12 leading-none font-medium whitespace-nowrap text-texto"
      >
        <TimerOff aria-hidden="true" className="size-3.5 shrink-0" strokeWidth={1.5} />
        {texto}
      </span>
    )
  }
  return <span className={PILULA_NEUTRA}>{texto}</span>
}

function TituloDaMaquina({ bloco }: { bloco: BlocoChat }) {
  const estado = bloco.estado
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <span className="text-chave font-semibold text-texto">
        <span className="valor">{bloco.maquina}</span>
      </span>
      {bloco.simulado ? <SeloSim /> : null}
      {estado ? <EstadoDoBloco estado={estado} /> : null}
      {estado?.codigo === 'sem_dados' ? <Explica chave="dado_velho" /> : null}
    </div>
  )
}

function LinhaDoPonto({ bloco }: { bloco: BlocoChat }) {
  const limites = useQuery(consultaLimites()).data
  const estado = bloco.estado
  const z = bloco.z_max ?? null
  const avaliado =
    estado?.codigo === 'normal' || estado?.codigo === 'atencao' || estado?.codigo === 'alarme'
  const desvio = desvioDoZ(z, limites?.alarme)
  return (
    <div
      data-testid="chat-ponto"
      data-ponto={bloco.ponto}
      className="grid grid-cols-[1.5rem_minmax(0,1fr)] items-start gap-x-3 gap-y-1 border-b border-linha py-2 last:border-b-0 @min-[30rem]:grid-cols-[1.5rem_minmax(0,11rem)_minmax(0,1fr)]"
    >
      <span className="valor text-chave font-semibold text-texto">{bloco.ponto}</span>
      <div className="flex min-w-0 flex-col gap-1">
        {estado ? <EstadoDoBloco estado={estado} /> : null}
        {bloco.rms_g !== null ? (
          <span className="text-comum text-texto">
            RMS <span className="valor">{formatarG(bloco.rms_g)}</span> g
            {avaliado && z !== null ? (
              <span className={cn('valor ml-2', classeDoDesvio(desvio))}>
                z {formatarNumero(z, 1)}
              </span>
            ) : null}
          </span>
        ) : null}
      </div>
      {avaliado && z !== null && limites ? (
        <ReguaDesvio
          valor={z}
          referencia={reguaEmZ(limites.alarme)}
          escala={{
            formatar: (v) => `z ${formatarNumero(v, 0)}`,
            rotuloCentro: 'típico',
            descricao: `z ${formatarNumero(z, 1)} em relação ao típico`,
          }}
          className="col-span-2 max-w-xl @min-[30rem]:col-span-1"
        />
      ) : null}
    </div>
  )
}

function LinhaDeAlarme({ bloco }: { bloco: BlocoChat }) {
  const selo = seloDoBloco(bloco)
  return (
    <li
      data-testid="chat-alarme"
      data-estado={bloco.estado?.codigo}
      data-nivel={bloco.nivel?.codigo}
      className="flex flex-col gap-1 px-3 py-2"
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <SeloDeEstado estado={selo} />
        <Link
          to="/alarmes/$alertaId"
          params={{ alertaId: String(bloco.id) }}
          className="text-chave font-semibold text-texto underline underline-offset-4"
        >
          <span className="valor">{bloco.maquina}</span> · ponto{' '}
          <span className="valor">{bloco.ponto}</span>
          <span className="sr-only">: abrir o alarme {bloco.id}</span>
        </Link>
        {bloco.simulado ? <SeloSim /> : null}
      </div>
      {bloco.motivo ? (
        <p className="text-comum text-texto [overflow-wrap:anywhere]">{bloco.motivo}</p>
      ) : null}
      <p className="text-comum text-apoio">
        {bloco.estado?.texto} · há <Idade idadeS={bloco.ha_segundos ?? null} />
      </p>
    </li>
  )
}

function LinhaDeOs({ bloco }: { bloco: BlocoChat }) {
  const selo = SELO_DA_OS[bloco.estado?.codigo ?? ''] ?? 'aberta'
  return (
    <li
      data-testid="chat-os"
      data-estado={bloco.estado?.codigo}
      className="flex flex-col gap-1 px-3 py-2"
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <SeloDeEstado estado={selo} />
        <Link
          to="/ordens/$osId"
          params={{ osId: String(bloco.id) }}
          className="text-chave font-semibold text-texto underline underline-offset-4"
        >
          <span className="valor">{bloco.numero}</span>
          <span className="sr-only">: abrir a ordem de serviço</span>
        </Link>
        <span className="text-comum text-texto">
          <span className="valor">{bloco.maquina}</span> · ponto{' '}
          <span className="valor">{bloco.ponto}</span>
        </span>
        {bloco.simulado ? <SeloSim /> : null}
      </div>
      {bloco.motivo ? (
        <p className="text-comum text-texto [overflow-wrap:anywhere]">{bloco.motivo}</p>
      ) : null}
      <p className="text-comum text-apoio">
        {bloco.estado?.texto} · aberta há <Idade idadeS={bloco.ha_segundos ?? null} />
      </p>
    </li>
  )
}

/** "Mostrando 10 de 14." ganha o caminho para a lista inteira. */
function Aviso({ bloco, comando }: { bloco: BlocoChat; comando: RespostaChat['comando'] }) {
  const lista = comando === 'alarmes' || comando === 'os'
  return (
    <p
      className="border border-linha bg-rebaixo px-3 py-2 text-comum text-texto"
      data-testid="chat-aviso"
    >
      {bloco.texto}
      {lista ? (
        <>
          {' '}
          <Link
            to="/alarmes"
            search={{ aba: comando === 'os' ? 'os' : 'ativos' }}
            className="underline underline-offset-4"
          >
            Ver todos na tela de alarmes
          </Link>
        </>
      ) : null}
    </p>
  )
}

/** A resposta inteira: os blocos em ordem de leitura; alarmes e OS seguidos formam uma lista. */
export function BlocosDoChat({ resposta }: { resposta: RespostaChat }) {
  const saida: ReactNode[] = []
  let grupo: BlocoChat[] = []
  const fecharGrupo = (chave: string) => {
    if (grupo.length === 0) return
    saida.push(
      <ul key={chave} className="divide-y divide-linha border border-linha">
        {grupo.map((b) =>
          b.tipo === 'alarme' ? (
            <LinhaDeAlarme key={`${b.tipo}-${b.id}`} bloco={b} />
          ) : (
            <LinhaDeOs key={`${b.tipo}-${b.id}`} bloco={b} />
          ),
        )}
      </ul>,
    )
    grupo = []
  }
  resposta.blocos.forEach((bloco, i) => {
    if (bloco.tipo === 'alarme' || bloco.tipo === 'os') {
      grupo.push(bloco)
      return
    }
    fecharGrupo(`grupo-${i}`)
    saida.push(<Bloco key={i} bloco={bloco} comando={resposta.comando} />)
  })
  fecharGrupo('grupo-final')
  const semDados = resposta.blocos.some(
    (b) => b.tipo === 'titulo_maquina' && b.estado?.codigo === 'sem_dados',
  )
  const semReferencia = resposta.blocos.some(
    (b) => b.tipo === 'ponto' && SITUACOES.includes(b.estado?.codigo ?? ''),
  )
  if (semDados) {
    saida.push(
      <p key="dica-dado-velho" className="text-comum text-apoio">
        O número de antes não vale como o de agora. Confira se o dispositivo está ligado e na rede.
      </p>,
    )
  }
  if (semReferencia) {
    saida.push(
      <p key="dica-referencia" className="text-comum text-apoio">
        Sem referência o ponto não é avaliado. Grave a referência na tela Coleta.
      </p>,
    )
  }
  return (
    <div className="flex flex-col gap-2" data-testid="chat-resposta">
      {saida}
    </div>
  )
}

function Bloco({ bloco, comando }: { bloco: BlocoChat; comando: RespostaChat['comando'] }) {
  switch (bloco.tipo) {
    case 'titulo':
      return <h3 className="text-chave font-semibold text-texto">{bloco.texto}</h3>
    case 'titulo_maquina':
      return <TituloDaMaquina bloco={bloco} />
    case 'rotacao':
      return <p className="valor text-comum text-texto">{bloco.texto}</p>
    case 'ponto':
      return <LinhaDoPonto bloco={bloco} />
    case 'idade':
      return (
        <p className="text-12 text-apoio">
          há <Idade idadeS={bloco.ha_segundos ?? null} />
          {bloco.hora_do_dado ? <> · dado de {formatarHora(bloco.hora_do_dado)}</> : null}
        </p>
      )
    case 'comando':
      return (
        <p className="text-comum text-texto">
          <span className="valor font-semibold">{bloco.rotulo}</span>: {bloco.texto}
        </p>
      )
    case 'aviso':
      return <Aviso bloco={bloco} comando={comando} />
    default:
      return <p className="text-comum text-texto [overflow-wrap:anywhere]">{bloco.texto}</p>
  }
}
