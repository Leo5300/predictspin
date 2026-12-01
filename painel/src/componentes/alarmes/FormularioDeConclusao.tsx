import { Check, X } from 'lucide-react'
import { useId, useState } from 'react'

import type { RetornoTecnico } from '@/api/adaptadores/alarmes'
import { Button } from '@/componentes/ui/button'
import { CONDICOES_ENCONTRADAS, nomeDaClasse, type CondicaoEncontrada } from '@/dominio/modelos'
import { oQueFaltaParaConcluir } from '@/dominio/ocorrencia'
import { cn } from '@/lib/utils'

const OPCOES: { valor: RetornoTecnico; titulo: string; detalhe: string }[] = [
  { valor: 'confirmada', titulo: 'confirmada', detalhe: 'havia problema' },
  { valor: 'rejeitada', titulo: 'rejeitada', detalhe: 'falso positivo' },
]

/**
 * Conclusão da OS: retorno obrigatório (confirmada ou rejeitada) em dois botões grandes de escolha,
 * comentário e condição encontrada opcionais. A condição vira rótulo do próximo treino (confirmada com uma
 * das 5 classes; rejeitada entra como normal). Enquanto falta algo, a tela diz o que falta ao lado do botão.
 */
export function FormularioDeConclusao({
  aoConcluir,
  primaria = true,
  className,
}: {
  aoConcluir: (retorno: RetornoTecnico, comentario: string, condicao?: CondicaoEncontrada) => void
  /** Falso quando a OS ainda não foi assumida: aí a ação primária é "Assumir OS". */
  primaria?: boolean
  className?: string
}) {
  const [retorno, setRetorno] = useState<RetornoTecnico | null>(null)
  const [comentario, setComentario] = useState('')
  const [condicao, setCondicao] = useState<CondicaoEncontrada | ''>('')
  // cada formulário aberto tem o próprio grupo de escolha
  const grupo = useId()
  const aviso = useId()
  const falta = oQueFaltaParaConcluir(retorno)
  return (
    <form
      className={cn('flex flex-col gap-4', className)}
      onSubmit={(e) => {
        e.preventDefault()
        if (retorno) aoConcluir(retorno, comentario, condicao || undefined)
      }}
    >
      <fieldset>
        <legend className="mb-2 text-chave font-semibold text-texto">Retorno do técnico</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {OPCOES.map((o) => (
            <label
              key={o.valor}
              className={cn(
                'relative flex min-h-14 cursor-default items-center gap-3 border border-linha-forte bg-modulo px-4 py-2',
                // marcado = afundado (fundo rebaixado, borda forte, negrito), nunca o preenchimento da ação
                'has-checked:border-2 has-checked:border-texto has-checked:bg-rebaixo',
                'has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-foco',
              )}
            >
              <input
                type="radio"
                name={grupo}
                value={o.valor}
                checked={retorno === o.valor}
                onChange={() => setRetorno(o.valor)}
                className="absolute inset-0 cursor-default appearance-none opacity-0"
              />
              <span
                aria-hidden="true"
                className="flex size-7 shrink-0 items-center justify-center border border-linha-forte"
              >
                {retorno === o.valor ? (
                  o.valor === 'confirmada' ? (
                    <Check className="size-5" strokeWidth={2.5} />
                  ) : (
                    <X className="size-5" strokeWidth={2.5} />
                  )
                ) : null}
              </span>
              <span className="flex flex-col">
                <span className={cn('text-chave', retorno === o.valor && 'font-semibold')}>
                  {o.titulo}
                  <span className="sr-only">: </span>
                </span>
                <span className="text-comum text-apoio">{o.detalhe}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <label className="flex flex-col gap-1">
        <span className="text-comum font-medium text-texto">Comentário (opcional)</span>
        <textarea
          value={comentario}
          maxLength={2000}
          rows={3}
          onChange={(e) => setComentario(e.target.value)}
          className="border border-linha-forte bg-modulo px-3 py-2 text-comum text-texto"
          placeholder="o que foi encontrado"
        />
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-comum font-medium text-texto">Condição encontrada (opcional)</span>
        <select
          value={condicao}
          onChange={(e) => setCondicao(e.target.value as CondicaoEncontrada | '')}
          className="h-12 border border-linha-forte bg-modulo px-3 text-comum text-texto"
        >
          <option value="">não informar</option>
          {CONDICOES_ENCONTRADAS.map((c) => (
            <option key={c} value={c}>
              {nomeDaClasse(c)}
            </option>
          ))}
        </select>
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="submit"
          size="toque"
          variant={primaria ? 'default' : 'outline'}
          disabled={falta !== null}
          aria-describedby={falta ? aviso : undefined}
        >
          Concluir OS
        </Button>
        {falta ? (
          <p id={aviso} className="text-comum text-texto">
            Para concluir, falta: {falta}.
          </p>
        ) : null}
      </div>
    </form>
  )
}
