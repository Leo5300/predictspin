import { Link } from '@tanstack/react-router'
import { ChevronRight } from 'lucide-react'
import { useState } from 'react'

import type { Alarme, OrdemServico } from '@/api/adaptadores/alarmes'
import { Idade } from '@/componentes/instrumento/Idade'
import { Button } from '@/componentes/ui/button'
import { Explica } from '@/componentes/ui/explica'
import { MenuMais, type ItemDoMenu } from '@/componentes/ui/menu-mais'
import { formatarDataHora } from '@/dominio/formato'
import { nomeDaClasse } from '@/dominio/modelos'
import { ROTULO_MOTIVO_DA_OS, ROTULO_RETORNO, segundosDesde, seloDaOs } from '@/dominio/ocorrencia'
import type { AcoesDaOs } from '@/hooks/useAcoesDeAlarme'

import { FormularioDeConclusao } from './FormularioDeConclusao'
import { FaixaDeEstado, SeloDeEstado } from './SeloDeEstado'
import { SeveridadeDaOs } from './Severidade'
import { LigacaoComAlarme } from './Vinculos'

type Props = AcoesDaOs & {
  ordem: OrdemServico
  /** O alarme de origem, quando já carregado. */
  alarme?: Alarme
  agoraMs: number
  limiteDeSeveridade?: number
}

/**
 * Linha de ordem de serviço, no mesmo padrão da linha de alarme: faixa e selo, número, máquina e ponto,
 * alarme de origem, há quanto tempo, responsável, severidade e uma ação primária (assumir quando está
 * aberta; concluir quando está assumida). A ação recomendada fica nos detalhes.
 */
export function LinhaDeOs({
  ordem,
  alarme,
  agoraMs,
  limiteDeSeveridade,
  aoAssumir,
  aoConcluir,
}: Props) {
  const [concluindo, setConcluindo] = useState(false)
  const emAberto = ordem.status === 'aberta' || ordem.status === 'em_andamento'
  const assumivel = ordem.status === 'aberta' ? aoAssumir : undefined
  const concluivel = emAberto ? aoConcluir : undefined
  const selo = seloDaOs(ordem)

  const secundarias: ItemDoMenu[] = []
  if (assumivel && concluivel && !concluindo)
    secundarias.push({ rotulo: 'Concluir OS…', aoEscolher: () => setConcluindo(true) })
  if (emAberto && ordem.alerta_id)
    secundarias.push({
      rotulo: 'Abrir o alarme de origem',
      link: <Link to="/alarmes/$alertaId" params={{ alertaId: String(ordem.alerta_id) }} />,
    })

  return (
    <li
      className="flex border-b border-linha last:border-b-0"
      data-status={ordem.status}
      data-os={ordem.id}
      data-testid="linha-os"
    >
      <FaixaDeEstado estado={selo} />
      <div className="grid min-w-0 flex-1 grid-cols-1 items-start gap-x-4 gap-y-2 px-3 py-2.5 @min-[52rem]:grid-cols-[minmax(0,1fr)_auto]">
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <SeloDeEstado estado={selo} />
            <h3 className="min-w-0 text-chave text-texto [overflow-wrap:anywhere]">
              <Link
                to="/ordens/$osId"
                params={{ osId: String(ordem.id) }}
                className="valor font-semibold underline underline-offset-4"
              >
                {ordem.numero}
              </Link>
              <span className="font-semibold">
                {' '}
                · <span className="valor">{ordem.maquina}</span> · ponto{' '}
                <span className="valor">{ordem.ponto}</span>
              </span>
              {ordem.componente ? <span> · {ordem.componente}</span> : null}
            </h3>
          </div>
          {ordem.alerta_id ? (
            <p className="flex flex-wrap items-center gap-2 text-comum text-apoio">
              veio do <LigacaoComAlarme alarmeId={ordem.alerta_id} alarme={alarme} />
            </p>
          ) : null}
          <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-comum text-texto">
            <span className="text-chave">
              aberta há <Idade idadeS={segundosDesde(ordem.aberta_em, agoraMs)} />
            </span>
            <span className={ordem.responsavel ? '' : 'font-semibold'}>
              {ordem.responsavel ? `responsável: ${ordem.responsavel}` : 'sem responsável'}
            </span>
            <SeveridadeDaOs severidade={ordem.severidade_acumulada} limite={limiteDeSeveridade} />
          </p>
          {ordem.retorno_tecnico ? (
            <p className="text-comum text-texto">
              retorno {ROTULO_RETORNO[ordem.retorno_tecnico]}
              {ordem.concluida_em ? (
                <span className="text-apoio">
                  {' '}
                  · concluída há <Idade idadeS={segundosDesde(ordem.concluida_em, agoraMs)} />
                </span>
              ) : null}
            </p>
          ) : null}
          <DetalhesDaOs ordem={ordem} />
        </div>
        <div className="flex flex-wrap items-start gap-2 @min-[52rem]:justify-end">
          {assumivel ? (
            <Button
              size="acao"
              variant="default"
              aria-label={`Assumir OS ${ordem.numero}`}
              onClick={() => assumivel(ordem.id)}
            >
              Assumir OS
            </Button>
          ) : concluivel && !concluindo ? (
            <Button
              size="acao"
              variant="default"
              aria-label={`Concluir OS… ${ordem.numero}`}
              onClick={() => setConcluindo(true)}
            >
              Concluir OS…
            </Button>
          ) : null}
          <MenuMais itens={secundarias} descricao={`da ${ordem.numero}`} />
        </div>
        {concluivel && concluindo ? (
          <div className="border border-linha-forte bg-rebaixo p-3 @min-[52rem]:col-span-2">
            <FormularioDeConclusao
              primaria={ordem.status === 'em_andamento'}
              aoConcluir={(retorno, comentario, condicao) =>
                concluivel(ordem.id, retorno, comentario, condicao)
              }
            />
            <Button
              size="acao"
              variant="ghost"
              className="mt-2"
              onClick={() => setConcluindo(false)}
            >
              Fechar sem concluir
            </Button>
          </div>
        ) : null}
      </div>
    </li>
  )
}

function DetalhesDaOs({ ordem }: { ordem: OrdemServico }) {
  return (
    <details className="group">
      <summary className="flex min-h-8 w-fit cursor-default list-none items-center gap-1 text-comum text-apoio select-none pointer-coarse:min-h-11 [&::-webkit-details-marker]:hidden [@media(hover:hover)_and_(pointer:fine)]:hover:text-texto">
        <ChevronRight
          aria-hidden="true"
          className="size-4 group-open:rotate-90"
          strokeWidth={1.75}
        />
        Detalhes
        <span className="sr-only"> da {ordem.numero}</span>
      </summary>
      <div className="flex flex-col gap-1.5 border-t border-linha pt-2 pb-1">
        <p className="text-comum text-texto">
          <span className="rotulo mr-1">Ação recomendada</span>
          <Explica chave="acao_recomendada" className="mr-2" />
          {ordem.acao_recomendada}
        </p>
        {ordem.comentario_tecnico || ordem.condicao_encontrada ? (
          <p className="text-comum text-texto">
            {ordem.condicao_encontrada
              ? `encontrado: ${nomeDaClasse(ordem.condicao_encontrada)}`
              : ''}
            {ordem.condicao_encontrada && ordem.comentario_tecnico ? ' · ' : ''}
            {ordem.comentario_tecnico}
          </p>
        ) : null}
        {ordem.explicacao ? (
          <p className="text-detalhe text-apoio [overflow-wrap:anywhere]">{ordem.explicacao}</p>
        ) : null}
        <p className="text-detalhe text-apoio">
          Aberta em <span className="valor">{formatarDataHora(ordem.aberta_em)}</span> por{' '}
          {ROTULO_MOTIVO_DA_OS[ordem.motivo_abertura] ?? ordem.motivo_abertura}
        </p>
      </div>
    </details>
  )
}
