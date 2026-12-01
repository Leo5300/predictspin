import type { ReactNode } from 'react'

import { SeloSim } from '@/componentes/instrumento/SeloSim'
import { Explica } from '@/componentes/ui/explica'
import type { EstadoDoSelo } from '@/dominio/ocorrencia'
import { cn } from '@/lib/utils'

import { FaixaDeEstado, SeloDeEstado } from './SeloDeEstado'

/**
 * Topo do detalhe, o mesmo no alarme e na OS: faixa e selo grandes, máquina e ponto como título, os
 * dados-chave logo abaixo, a ficha da outra metade da ocorrência e a ação primária à direita.
 */
export function CabecalhoDaOcorrencia({
  estado,
  piscando = false,
  titulo,
  subtitulo,
  simulado,
  fatos,
  ligacao,
  acoes,
  children,
}: {
  estado: EstadoDoSelo
  piscando?: boolean
  titulo: ReactNode
  subtitulo?: ReactNode
  simulado: boolean
  /** Dados-chave: rótulo pequeno e valor de 16 px. */
  fatos: readonly { rotulo: string; valor: ReactNode }[]
  ligacao?: ReactNode
  acoes?: ReactNode
  /** Formulário aberto pelas ações (supressão), em linha própria. */
  children?: ReactNode
}) {
  return (
    <section
      aria-label="Resumo da ocorrência"
      className="@container flex border border-linha bg-modulo"
    >
      <FaixaDeEstado estado={estado} piscando={piscando} className="w-14 pt-5" />
      <div className="grid min-w-0 flex-1 grid-cols-1 gap-x-6 gap-y-3 p-4 @min-[56rem]:grid-cols-[minmax(0,1fr)_auto]">
        <div className="flex min-w-0 flex-col gap-2">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <SeloDeEstado estado={estado} tamanho="topo" />
            <h1 className="text-ocorrencia font-semibold [overflow-wrap:anywhere]">{titulo}</h1>
            {simulado ? <SeloSim /> : null}
          </div>
          {subtitulo ? <p className="text-chave text-texto">{subtitulo}</p> : null}
          <dl className="flex flex-wrap gap-x-8 gap-y-2">
            {fatos.map((f) => (
              <div key={f.rotulo} className="flex min-w-0 flex-col">
                <dt className="rotulo">{f.rotulo}</dt>
                <dd className="text-chave text-texto [overflow-wrap:anywhere]">{f.valor}</dd>
              </div>
            ))}
          </dl>
          {ligacao ? <div className="flex flex-wrap items-center gap-2">{ligacao}</div> : null}
        </div>
        {acoes ? (
          <div className="flex flex-wrap items-start gap-2 @min-[56rem]:justify-end">{acoes}</div>
        ) : null}
        {children ? <div className="@min-[56rem]:col-span-2">{children}</div> : null}
      </div>
    </section>
  )
}

/** A ação recomendada em destaque, uma vez por ocorrência, dizendo de onde vem. */
export function AcaoRecomendada({
  texto,
  origem,
  className,
}: {
  texto: string
  /** Quando a ação vem da OS: a ficha ou o número dela. */
  origem?: ReactNode
  className?: string
}) {
  return (
    <section
      aria-label="Ação recomendada"
      className={cn('border border-linha-forte bg-rebaixo px-4 py-3', className)}
    >
      <h2 className="rotulo flex flex-wrap items-center gap-2">
        Ação recomendada
        <Explica chave="acao_recomendada" />
        {origem}
      </h2>
      <p className="mt-1 max-w-[75ch] text-chave font-semibold text-texto">{texto}</p>
    </section>
  )
}
