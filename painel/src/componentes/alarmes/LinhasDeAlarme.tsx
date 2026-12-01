import { useQuery } from '@tanstack/react-query'
import { Check, X } from 'lucide-react'
import { Link } from '@tanstack/react-router'
import { useState } from 'react'

import type { Alarme, EstadoAlarme, OrdemServico, RetornoTecnico } from '@/api/adaptadores/alarmes'
import { consultaLimites } from '@/api/adaptadores/referencia'
import { SeloDeEstado } from '@/componentes/alarmes/SeloDeEstado'
import { LigacaoComAlarme, LigacaoComOs } from '@/componentes/alarmes/Vinculos'
import { SegurarParaConfirmar } from '@/componentes/instrumento/SegurarParaConfirmar'
import { Button } from '@/componentes/ui/button'
import { Explica } from '@/componentes/ui/explica'
import { MenuMais, type ItemDoMenu } from '@/componentes/ui/menu-mais'
import { formatarDataHora, formatarMinutos, formatarNumero } from '@/dominio/formato'
import {
  CONDICOES_ENCONTRADAS,
  nomeDaClasse,
  ROTULO_MEDIDA,
  type CondicaoEncontrada,
} from '@/dominio/modelos'
import { seloDaOs, seloDoAlarme } from '@/dominio/ocorrencia'
import { cn } from '@/lib/utils'

const ROTULO_ESTADO: Record<EstadoAlarme, string> = {
  ativo_nao_reconhecido: 'ativo, não reconhecido',
  ativo_reconhecido: 'ativo, reconhecido',
  normalizado_nao_reconhecido: 'voltou ao normal sem reconhecimento',
  encerrado: 'encerrado',
  suprimido: 'suprimido',
}

/**
 * Supressão inline (sem modal): motivo e prazo obrigatórios. Os prazos vêm da API
 * (ps.alarme.supressao-opcoes-min na rota de limites); enquanto ela não responde, o seletor fica vazio
 * e o botão desabilitado.
 */
function FormularioDeSupressao({
  aoSuprimir,
  aoCancelar,
}: {
  aoSuprimir: (motivo: string, minutos: number) => void
  aoCancelar: () => void
}) {
  const limites = useQuery(consultaLimites())
  const prazos = limites.data?.alarme.supressao_opcoes_min ?? []
  const [motivo, setMotivo] = useState('')
  const [escolhido, setMinutos] = useState<number | null>(null)
  // padrão: 1 h se estiver entre as opções, senão a primeira
  const minutos = escolhido ?? (prazos.includes(60) ? 60 : (prazos[0] ?? null))
  return (
    <form
      className="col-span-2 flex flex-wrap items-end gap-2 border border-linha-forte bg-rebaixo p-2 sm:col-span-3"
      onSubmit={(e) => {
        e.preventDefault()
        if (motivo.trim() && minutos !== null) aoSuprimir(motivo.trim(), minutos)
      }}
    >
      <label className="flex min-w-48 flex-1 flex-col gap-1 text-13">
        <span className="rotulo">Motivo</span>
        <input
          required
          maxLength={500}
          value={motivo}
          onChange={(e) => setMotivo(e.target.value)}
          className="h-8 border border-linha-forte bg-modulo px-2 text-13 text-texto"
          placeholder="por que silenciar"
        />
      </label>
      <label className="flex flex-col gap-1 text-13">
        <span className="rotulo">Prazo</span>
        <select
          value={minutos ?? ''}
          onChange={(e) => setMinutos(Number(e.target.value))}
          className="h-8 border border-linha-forte bg-modulo px-2 text-13 text-texto"
        >
          {prazos.map((p) => (
            <option key={p} value={p}>
              {formatarMinutos(p)}
            </option>
          ))}
        </select>
      </label>
      <Button type="submit" size="sm" disabled={!motivo.trim() || minutos === null}>
        Suprimir
      </Button>
      <Button type="button" size="sm" variant="outline" onClick={aoCancelar}>
        Cancelar
      </Button>
    </form>
  )
}

export type AcoesDoAlarme = {
  aoReconhecer?: (id: number) => void
  /** Só ADMIN. */
  aoSuprimir?: (id: number, motivo: string, minutos: number) => void
  aoCancelarSupressao?: (id: number) => void
}

/**
 * Linha de alarme (ISA-18.2): nível e estado em forma, cor e texto; ação recomendada em destaque,
 * explicação, ponto e componente; "durante ensaio de {condição}" quando nasceu numa gravação de falha.
 */
export function LinhaAlarme({
  alarme,
  ordem,
  aoReconhecer,
  aoSuprimir,
  aoCancelarSupressao,
}: { alarme: Alarme; ordem?: OrdemServico } & AcoesDoAlarme) {
  const [suprimindo, setSuprimindo] = useState(false)
  const instrumento = alarme.tipo === 'instrumento'
  const reconhecivel =
    alarme.estado === 'ativo_nao_reconhecido' || alarme.estado === 'normalizado_nao_reconhecido'
  const ativo = alarme.estado === 'ativo_nao_reconhecido' || alarme.estado === 'ativo_reconhecido'
  const secundarias: ItemDoMenu[] = []
  if (ativo && aoSuprimir && !suprimindo)
    secundarias.push({ rotulo: 'Suprimir…', aoEscolher: () => setSuprimindo(true) })
  if (alarme.estado === 'suprimido' && aoCancelarSupressao)
    secundarias.push({
      rotulo: 'Cancelar supressão',
      aoEscolher: () => aoCancelarSupressao(alarme.id),
    })
  return (
    <li
      className="grid grid-cols-1 gap-x-3 gap-y-2 border-b border-linha px-3 py-3 last:border-b-0 sm:grid-cols-[minmax(0,1fr)_auto]"
      data-estado={alarme.estado}
      data-nivel={alarme.nivel}
      data-testid="linha-alarme"
    >
      <div className="flex min-w-0 flex-col gap-1">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-chave text-texto">
          <SeloDeEstado estado={seloDoAlarme(alarme)} />
          <Link
            to="/alarmes/$alertaId"
            params={{ alertaId: String(alarme.id) }}
            className="valor font-semibold underline underline-offset-4"
            aria-label={`${alarme.maquina}: detalhe do alerta ${alarme.id}`}
          >
            {alarme.maquina}
          </Link>
          <span>
            ponto <span className="valor font-semibold">{alarme.ponto}</span>
            {instrumento ? null : (
              <>
                {' '}
                · {ROTULO_MEDIDA[alarme.metrica] ?? alarme.metrica}{' '}
                {alarme.z !== null ? (
                  <span className="valor">z {formatarNumero(alarme.z, 1)}</span>
                ) : null}
              </>
            )}
          </span>
          <span className="text-comum text-apoio">prioridade {alarme.prioridade}</span>
        </span>
        <span className="text-comum text-apoio">
          {ROTULO_ESTADO[alarme.estado]} · desde{' '}
          <span className="valor">{formatarDataHora(alarme.criado_em)}</span>
          {alarme.componente ? <> · {alarme.componente}</> : null}
          {alarme.durante_ensaio_de_condicao ? (
            <span className="ml-1 border border-dashed border-linha-forte px-1 text-texto">
              durante ensaio de {alarme.condicao_ensaio?.replaceAll('_', ' ')}
            </span>
          ) : null}
        </span>
        {alarme.estado === 'suprimido' && alarme.suprimido_ate ? (
          <span className="text-comum text-apoio">
            suprimido até <span className="valor">{formatarDataHora(alarme.suprimido_ate)}</span>
            {alarme.motivo_supressao ? <>: {alarme.motivo_supressao}</> : null}
          </span>
        ) : null}
        {alarme.ordem_servico_id ? (
          // a ação recomendada aparece uma vez por ocorrência: com OS, é na OS
          <LigacaoComOs ordemId={alarme.ordem_servico_id} ordem={ordem} className="self-start" />
        ) : (
          <p className="mt-1 bg-rebaixo px-2 py-1.5 text-comum text-texto">
            <span className="rotulo mr-1">Ação recomendada</span>
            <Explica chave="acao_recomendada" className="mr-2" />
            {alarme.acao_recomendada}
          </p>
        )}
        {alarme.explicacao ? <p className="text-detalhe text-apoio">{alarme.explicacao}</p> : null}
      </div>
      <div className="flex flex-wrap items-start gap-2">
        {reconhecivel && aoReconhecer ? (
          <SegurarParaConfirmar variante="principal" aoConfirmar={() => aoReconhecer(alarme.id)}>
            Segure para reconhecer
          </SegurarParaConfirmar>
        ) : null}
        <MenuMais itens={secundarias} descricao={`do alarme ${alarme.id}`} />
      </div>
      {suprimindo && aoSuprimir ? (
        <FormularioDeSupressao
          aoSuprimir={(motivo, minutos) => {
            aoSuprimir(alarme.id, motivo, minutos)
            setSuprimindo(false)
          }}
          aoCancelar={() => setSuprimindo(false)}
        />
      ) : null}
    </li>
  )
}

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
