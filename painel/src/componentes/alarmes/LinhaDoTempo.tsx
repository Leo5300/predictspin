import { Check, MessageSquareText } from 'lucide-react'

import { formatarDataHora } from '@/dominio/formato'
import type { MarcaDoPasso, PassoDaOcorrencia } from '@/dominio/ocorrencia'
import { cn } from '@/lib/utils'

import { FormaDoSelo } from './SeloDeEstado'

function Marca({ marca }: { marca: MarcaDoPasso }) {
  if (marca === 'reconhecido')
    return (
      <Check aria-hidden="true" data-forma="reconhecido" className="size-4" strokeWidth={2.5} />
    )
  if (marca === 'retorno')
    return (
      <MessageSquareText
        aria-hidden="true"
        data-forma="retorno"
        className="size-4"
        strokeWidth={1.75}
      />
    )
  return <FormaDoSelo estado={marca} />
}

/**
 * Linha do tempo da ocorrência, a mesma no detalhe do alarme e no da OS. Só passos que aconteceram, com a
 * hora de cada um. Tudo em cinza: a história é passado, e a cor fica para o que está em desvio agora.
 */
export function LinhaDoTempo({
  passos,
  mudancasDeNivel = 0,
  className,
}: {
  passos: readonly PassoDaOcorrencia[]
  mudancasDeNivel?: number
  className?: string
}) {
  return (
    <div className={cn('flex flex-col gap-2', className)}>
      <ol aria-label="Linha do tempo da ocorrência" className="flex flex-col">
        {passos.map((passo, i) => (
          <li
            key={passo.id}
            data-passo={passo.id}
            className="relative grid grid-cols-[1.75rem_minmax(0,1fr)] gap-x-3 pb-3 last:pb-0"
          >
            {/* o fio liga um passo ao seguinte: 1 px, como o resto da estrutura */}
            {i < passos.length - 1 ? (
              <span
                aria-hidden="true"
                className="absolute top-7 bottom-0 left-[calc(0.875rem-0.5px)] w-px bg-linha-forte"
              />
            ) : null}
            <span className="flex size-7 items-center justify-center border border-linha-forte bg-rebaixo text-texto">
              <Marca marca={passo.marca} />
            </span>
            <div className="min-w-0">
              <p className="flex flex-wrap items-baseline gap-x-3">
                <span className="text-chave font-medium text-texto [overflow-wrap:anywhere]">
                  {passo.titulo}
                </span>
                {passo.quando ? (
                  <time dateTime={passo.quando} className="valor text-comum text-apoio">
                    {formatarDataHora(passo.quando)}
                  </time>
                ) : null}
              </p>
              {passo.detalhe ? (
                <p className="text-detalhe text-apoio [overflow-wrap:anywhere]">{passo.detalhe}</p>
              ) : null}
            </div>
          </li>
        ))}
      </ol>
      {mudancasDeNivel > 0 ? (
        <p className="text-detalhe text-apoio">
          Mais <span className="valor">{mudancasDeNivel}</span>{' '}
          {mudancasDeNivel === 1 ? 'mudança' : 'mudanças'} de nível no meio do caminho: veja o
          histórico completo em Detalhes técnicos.
        </p>
      ) : null}
    </div>
  )
}
