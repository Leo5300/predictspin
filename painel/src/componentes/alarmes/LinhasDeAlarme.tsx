import { Check, X } from 'lucide-react'
import { Link } from '@tanstack/react-router'
import { useState } from 'react'

import type { Alarme, OrdemServico, RetornoTecnico } from '@/api/adaptadores/alarmes'
import { SeloDeEstado } from '@/componentes/alarmes/SeloDeEstado'
import { LigacaoComAlarme } from '@/componentes/alarmes/Vinculos'
import { Button } from '@/componentes/ui/button'
import { Explica } from '@/componentes/ui/explica'
import { formatarDataHora, formatarNumero } from '@/dominio/formato'
import { CONDICOES_ENCONTRADAS, nomeDaClasse, type CondicaoEncontrada } from '@/dominio/modelos'
import { seloDaOs } from '@/dominio/ocorrencia'
import { cn } from '@/lib/utils'

const ROTULO_MOTIVO: Record<string, string> = {
  alarme_continuo: 'alarme contínuo',
  severidade: 'severidade acumulada',
}

/**
 * Conclusão: retorno obrigatório (confirmada ou rejeitada), comentário e condição encontrada opcionais. A condição
 * vira rótulo do próximo treino (confirmada com uma das 5 classes; rejeitada entra como normal).
 */
export function FormularioDeConclusao({
  aoConcluir,
  embutido = false,
}: {
  aoConcluir: (retorno: RetornoTecnico, comentario: string, condicao?: CondicaoEncontrada) => void
  /** Já dentro de um módulo (tela de detalhe): sem borda nem fundo próprios, para não virar cartão no cartão. */
  embutido?: boolean
}) {
  const [retorno, setRetorno] = useState<RetornoTecnico | null>(null)
  const [comentario, setComentario] = useState('')
  const [condicao, setCondicao] = useState<CondicaoEncontrada | ''>('')
  return (
    <form
      className={cn(
        'flex flex-col gap-2',
        embutido ? 'border-t border-linha pt-3' : 'border border-linha-forte bg-rebaixo p-2',
      )}
      onSubmit={(e) => {
        e.preventDefault()
        if (retorno) aoConcluir(retorno, comentario, condicao || undefined)
      }}
    >
      <fieldset className="flex flex-wrap gap-x-4 gap-y-1 text-13 text-texto">
        <legend className="rotulo mb-1">Retorno do técnico</legend>
        <label className="flex items-center gap-1.5">
          <input
            type="radio"
            name="retorno"
            checked={retorno === 'confirmada'}
            onChange={() => setRetorno('confirmada')}
          />
          confirmada: havia problema
        </label>
        <label className="flex items-center gap-1.5">
          <input
            type="radio"
            name="retorno"
            checked={retorno === 'rejeitada'}
            onChange={() => setRetorno('rejeitada')}
          />
          rejeitada: falso positivo
        </label>
      </fieldset>
      <label className="flex flex-col gap-1 text-13">
        <span className="rotulo">Comentário</span>
        <textarea
          value={comentario}
          maxLength={2000}
          rows={2}
          onChange={(e) => setComentario(e.target.value)}
          className="border border-linha-forte bg-modulo px-2 py-1 text-13 text-texto"
          placeholder="o que foi encontrado"
        />
      </label>
      <label className="flex flex-col gap-1 text-13">
        <span className="rotulo">Condição encontrada (opcional)</span>
        <select
          value={condicao}
          onChange={(e) => setCondicao(e.target.value as CondicaoEncontrada | '')}
          className="h-8 border border-linha-forte bg-modulo px-2 text-13 text-texto"
        >
          <option value="">não informar</option>
          {CONDICOES_ENCONTRADAS.map((c) => (
            <option key={c} value={c}>
              {nomeDaClasse(c)}
            </option>
          ))}
        </select>
      </label>
      <Button type="submit" size="sm" className="self-start" disabled={!retorno}>
        Concluir OS
      </Button>
    </form>
  )
}

/** Linha de ordem de serviço: ação recomendada em destaque, explicação e o retorno do técnico. */
export function LinhaOrdemServico({
  ordem,
  alarme,
  aoAssumir,
  aoConcluir,
}: {
  ordem: OrdemServico
  alarme?: Alarme
  /** Só ADMIN e TECNICO. */
  aoAssumir?: (id: number) => void
  aoConcluir?: (
    id: number,
    retorno: RetornoTecnico,
    comentario: string,
    condicao?: CondicaoEncontrada,
  ) => void
}) {
  const emAberto = ordem.status === 'aberta' || ordem.status === 'em_andamento'
  const [concluindo, setConcluindo] = useState(false)
  return (
    <li
      className="flex flex-col gap-1.5 border-b border-linha px-3 py-2 last:border-b-0"
      data-status={ordem.status}
      data-testid="linha-os"
    >
      <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-comum text-apoio">
        <SeloDeEstado estado={seloDaOs(ordem)} />
        <Link
          to="/ordens/$osId"
          params={{ osId: String(ordem.id) }}
          className="valor text-chave font-semibold text-texto underline underline-offset-4"
        >
          {ordem.numero}
        </Link>
        <span className="valor">{ordem.maquina}</span>
        <span>
          ponto <span className="valor text-texto">{ordem.ponto}</span>
          {ordem.componente ? <> · {ordem.componente}</> : null}
        </span>
        <span>
          aberta em <span className="valor">{formatarDataHora(ordem.aberta_em)}</span> por{' '}
          {ROTULO_MOTIVO[ordem.motivo_abertura] ?? ordem.motivo_abertura}
        </span>
        <span className="flex items-center gap-1">
          severidade <span className="valor">{formatarNumero(ordem.severidade_acumulada, 0)}</span>{' '}
          z·s
          <Explica chave="severidade" />
        </span>
      </span>
      {ordem.alerta_id ? (
        <LigacaoComAlarme alarmeId={ordem.alerta_id} alarme={alarme} className="self-start" />
      ) : null}
      <p className="border-t border-linha-forte py-1.5 text-chave font-semibold text-texto">
        <span className="mb-0.5 flex items-center gap-1">
          <span className="rotulo">Ação recomendada</span>
          <Explica chave="acao_recomendada" />
        </span>
        {ordem.acao_recomendada}
      </p>
      {ordem.explicacao ? <p className="text-detalhe text-apoio">{ordem.explicacao}</p> : null}
      {ordem.responsavel ? (
        <span className="text-comum text-apoio">responsável: {ordem.responsavel}</span>
      ) : null}
      <span className="flex flex-wrap items-center gap-1.5 text-comum text-texto">
        <span className="rotulo">Retorno do técnico</span>
        {ordem.retorno_tecnico === 'confirmada' ? (
          <>
            <Check aria-hidden="true" className="size-4" strokeWidth={2} /> confirmada: havia
            problema
          </>
        ) : ordem.retorno_tecnico === 'rejeitada' ? (
          <>
            <X aria-hidden="true" className="size-4" strokeWidth={2} /> rejeitada: falso positivo
          </>
        ) : (
          <span className="text-apoio">ainda sem retorno</span>
        )}
        {ordem.comentario_tecnico ? (
          <span className="text-apoio">· {ordem.comentario_tecnico}</span>
        ) : null}
        {ordem.condicao_encontrada ? (
          <span className="text-apoio">
            · encontrado: {nomeDaClasse(ordem.condicao_encontrada)}
          </span>
        ) : null}
      </span>
      {emAberto && (aoAssumir || aoConcluir) && !concluindo ? (
        <span className="flex flex-wrap gap-2">
          {ordem.status === 'aberta' && aoAssumir ? (
            <Button size="acao" variant="default" onClick={() => aoAssumir(ordem.id)}>
              Assumir OS
            </Button>
          ) : null}
          {aoConcluir ? (
            // uma ação primária por item: com a OS por assumir, concluir é a secundária
            <Button
              size="acao"
              variant={ordem.status === 'aberta' && aoAssumir ? 'outline' : 'default'}
              onClick={() => setConcluindo(true)}
            >
              Concluir OS…
            </Button>
          ) : null}
        </span>
      ) : null}
      {emAberto && aoConcluir && concluindo ? (
        <FormularioDeConclusao
          aoConcluir={(retorno, comentario, condicao) =>
            aoConcluir(ordem.id, retorno, comentario, condicao)
          }
        />
      ) : null}
    </li>
  )
}
