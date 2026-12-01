import { Link } from '@tanstack/react-router'
import { ChevronRight } from 'lucide-react'
import { useId, useState, type ReactNode } from 'react'

import type { Alarme, OrdemServico } from '@/api/adaptadores/alarmes'
import { Idade } from '@/componentes/instrumento/Idade'
import { SegurarParaConfirmar } from '@/componentes/instrumento/SegurarParaConfirmar'
import { Explica } from '@/componentes/ui/explica'
import { MenuMais, type ItemDoMenu } from '@/componentes/ui/menu-mais'
import { formatarDataHora, formatarNumero } from '@/dominio/formato'
import {
  aguardaReconhecimento,
  estaAtivo,
  fraseCurta,
  nomeDaMedida,
  resumoDasMedidas,
  segundosDesde,
  seloDoAlarme,
  textoDoReconhecimento,
  type GrupoDeAlarmes,
} from '@/dominio/ocorrencia'
import type { AcoesDoAlarme } from '@/hooks/useAcoesDeAlarme'
import { cn } from '@/lib/utils'

import { FormularioDeSupressao } from './FormularioDeSupressao'
import { FaixaDeEstado, SeloDeEstado } from './SeloDeEstado'
import { LigacaoComOs } from './Vinculos'

type PropsDaLinha = AcoesDoAlarme & {
  alarme: Alarme
  /** A OS do alarme, quando já carregada (o número e o estado dela vão na ficha). */
  ordem?: OrdemServico
  /** Relógio de parede, para o "há quanto tempo". */
  agoraMs: number
  /** Dentro de um grupo, o botão de reconhecer diz a medida: cada um reconhece só o seu alarme. */
  emGrupo?: boolean
  /** Membro de um grupo aberto: recuado sob a linha principal. */
  recuada?: boolean
  complemento?: ReactNode
}

/**
 * Linha de alarme (ISA-18.2): faixa e selo de estado (forma, cor e texto), onde (máquina, ponto e
 * componente), o que aconteceu em uma frase, há quanto tempo, prioridade, reconhecimento, a OS ligada e uma
 * ação primária. O texto técnico completo e a ação recomendada (quando não há OS) ficam nos detalhes.
 */
export function LinhaDeAlarme({
  alarme,
  ordem,
  agoraMs,
  emGrupo = false,
  recuada = false,
  complemento,
  aoReconhecer,
  aoSuprimir,
  aoCancelarSupressao,
}: PropsDaLinha) {
  const [suprimindo, setSuprimindo] = useState(false)
  const selo = seloDoAlarme(alarme)
  const ativo = estaAtivo(alarme)
  const voltou = segundosDesde(alarme.normalizado_em, agoraMs)
  const medida = nomeDaMedida(alarme)

  const secundarias: ItemDoMenu[] = []
  if (ativo && aoSuprimir && !suprimindo)
    secundarias.push({ rotulo: 'Suprimir…', aoEscolher: () => setSuprimindo(true) })
  if (alarme.estado === 'suprimido' && aoCancelarSupressao)
    secundarias.push({
      rotulo: 'Cancelar supressão',
      aoEscolher: () => aoCancelarSupressao(alarme.id),
    })
  const reconhecivel = aguardaReconhecimento(alarme) && aoReconhecer
  const rotuloDeReconhecer = emGrupo ? `Segure para reconhecer ${medida}` : 'Segure para reconhecer'

  return (
    <li
      className={cn('flex border-b border-linha last:border-b-0', recuada && 'pl-6')}
      data-estado={alarme.estado}
      data-nivel={alarme.nivel}
      data-alarme={alarme.id}
      data-ponto={alarme.ponto}
      data-testid="linha-alarme"
    >
      <FaixaDeEstado estado={selo} piscando={alarme.estado === 'ativo_nao_reconhecido'} />
      <div className="grid min-w-0 flex-1 grid-cols-1 items-start gap-x-4 gap-y-2 px-3 py-2.5 @min-[52rem]:grid-cols-[minmax(0,1fr)_auto]">
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <SeloDeEstado estado={selo} />
            <h3 className="min-w-0 text-chave font-semibold text-texto [overflow-wrap:anywhere]">
              <Link
                to="/alarmes/$alertaId"
                params={{ alertaId: String(alarme.id) }}
                className="underline-offset-4 [@media(hover:hover)_and_(pointer:fine)]:hover:underline"
              >
                <span className="valor">{alarme.maquina}</span> · ponto{' '}
                <span className="valor">{alarme.ponto}</span>
                {alarme.componente ? (
                  <span className="font-normal"> · {alarme.componente}</span>
                ) : null}
                <span className="sr-only">: abrir o alarme {alarme.id}</span>
              </Link>
            </h3>
          </div>
          <p className="text-comum text-texto [overflow-wrap:anywhere]">{fraseCurta(alarme)}</p>
          <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-comum text-texto">
            <span className="text-chave">
              há <Idade idadeS={segundosDesde(alarme.criado_em, agoraMs)} />
              {voltou !== null ? (
                <span className="text-comum text-apoio">
                  {' '}
                  · voltou ao normal há <Idade idadeS={voltou} />
                </span>
              ) : null}
            </span>
            <span>
              prioridade <strong className="font-semibold">{alarme.prioridade}</strong>
            </span>
            <span
              className={cn(
                aguardaReconhecimento(alarme) ? 'font-semibold text-texto' : 'text-apoio',
              )}
            >
              {textoDoReconhecimento(alarme)}
            </span>
            {alarme.ordem_servico_id ? (
              <LigacaoComOs ordemId={alarme.ordem_servico_id} ordem={ordem} />
            ) : null}
            {alarme.durante_ensaio_de_condicao ? (
              <span className="border border-dashed border-linha-forte px-1.5">
                durante ensaio de {alarme.condicao_ensaio?.replaceAll('_', ' ')}
              </span>
            ) : null}
          </p>
          {alarme.estado === 'suprimido' && alarme.suprimido_ate ? (
            <p className="text-comum text-apoio">
              suprimido até <span className="valor">{formatarDataHora(alarme.suprimido_ate)}</span>
              {alarme.motivo_supressao ? <>: {alarme.motivo_supressao}</> : null}
            </p>
          ) : null}
          {complemento}
          <DetalhesDaLinha alarme={alarme} ordem={ordem} />
        </div>
        <div className="flex flex-wrap items-start gap-2 @min-[52rem]:justify-end">
          {reconhecivel ? (
            <SegurarParaConfirmar
              variante="principal"
              rotuloAcessivel={`${rotuloDeReconhecer}: alarme ${alarme.id}, ponto ${alarme.ponto}`}
              aoConfirmar={() => reconhecivel(alarme.id)}
            >
              {rotuloDeReconhecer}
            </SegurarParaConfirmar>
          ) : null}
          <MenuMais itens={secundarias} descricao={`do alarme ${alarme.id}`} />
        </div>
        {suprimindo && aoSuprimir ? (
          <FormularioDeSupressao
            className="@min-[52rem]:col-span-2"
            aoSuprimir={(motivo, minutos) => {
              aoSuprimir(alarme.id, motivo, minutos)
              setSuprimindo(false)
            }}
            aoCancelar={() => setSuprimindo(false)}
          />
        ) : null}
      </div>
    </li>
  )
}

function DetalhesDaLinha({ alarme, ordem }: { alarme: Alarme; ordem?: OrdemServico }) {
  return (
    <details className="group">
      <summary className="flex min-h-8 w-fit cursor-default list-none items-center gap-1 text-comum text-apoio select-none pointer-coarse:min-h-11 [&::-webkit-details-marker]:hidden [@media(hover:hover)_and_(pointer:fine)]:hover:text-texto">
        <ChevronRight
          aria-hidden="true"
          className="size-4 group-open:rotate-90"
          strokeWidth={1.75}
        />
        Detalhes
        <span className="sr-only"> do alarme {alarme.id}</span>
      </summary>
      <div className="flex flex-col gap-1.5 border-t border-linha pt-2 pb-1">
        {alarme.ordem_servico_id ? (
          // uma vez por ocorrência: com OS, a ação recomendada é a dela
          <p className="text-comum text-apoio">
            A ação recomendada está na {ordem?.numero ?? 'ordem de serviço'} ligada a este alarme.
          </p>
        ) : (
          <p className="text-comum text-texto">
            <span className="rotulo mr-1">Ação recomendada</span>
            <Explica chave="acao_recomendada" className="mr-2" />
            {alarme.acao_recomendada}
          </p>
        )}
        {alarme.explicacao ? (
          <p className="text-detalhe text-apoio [overflow-wrap:anywhere]">{alarme.explicacao}</p>
        ) : null}
        <p className="text-detalhe text-apoio">
          Alarme <span className="valor">{alarme.id}</span>, aberto em{' '}
          <span className="valor">{formatarDataHora(alarme.criado_em)}</span>
          {alarme.tipo === 'maquina' && alarme.z !== null ? (
            <>
              {' '}
              · medida dominante na última atualização: {nomeDaMedida(alarme)}, z{' '}
              <span className="valor">{formatarNumero(alarme.z, 1)}</span>
            </>
          ) : null}
        </p>
      </div>
    </details>
  )
}

/**
 * Alarmes do mesmo ponto abertos no mesmo intervalo: uma linha com o principal e "N medidas", que abre as
 * outras. É só agrupamento de tela: cada alarme continua com o próprio reconhecimento.
 */
export function GrupoDeAlarmes({
  grupo,
  ordens,
  agoraMs,
  ...acoes
}: AcoesDoAlarme & {
  grupo: GrupoDeAlarmes
  ordens: ReadonlyMap<number, OrdemServico>
  agoraMs: number
}) {
  const [aberto, setAberto] = useState(false)
  const lista = useId()
  const ordemDe = (a: Alarme) => (a.ordem_servico_id ? ordens.get(a.ordem_servico_id) : undefined)
  if (grupo.membros.length === 1) {
    return (
      <LinhaDeAlarme
        alarme={grupo.principal}
        ordem={ordemDe(grupo.principal)}
        agoraMs={agoraMs}
        {...acoes}
      />
    )
  }
  const { titulo, medidas } = resumoDasMedidas(grupo.membros)
  const outros = grupo.membros.filter((m) => m.id !== grupo.principal.id)
  const aguardando = grupo.membros.filter(aguardaReconhecimento).length
  return (
    <li className="border-b border-linha last:border-b-0" data-testid="grupo-alarmes">
      <ul id={lista} aria-label={`${titulo} no ponto ${grupo.principal.ponto}`}>
        <LinhaDeAlarme
          alarme={grupo.principal}
          ordem={ordemDe(grupo.principal)}
          agoraMs={agoraMs}
          emGrupo
          {...acoes}
          complemento={
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <button
                type="button"
                aria-expanded={aberto}
                aria-controls={lista}
                onClick={() => setAberto((v) => !v)}
                className="relevo inline-flex min-h-8 items-center gap-1.5 rounded-2 border border-linha-forte bg-rebaixo px-2.5 text-comum font-semibold text-texto pointer-coarse:min-h-11 max-md:min-h-11"
              >
                <ChevronRight
                  aria-hidden="true"
                  className={cn('size-4', aberto && 'rotate-90')}
                  strokeWidth={1.75}
                />
                {titulo}
                <span className="font-normal text-apoio">{medidas}</span>
              </button>
              {aguardando > 1 ? (
                <span className="text-comum text-texto">
                  <span className="valor">{aguardando}</span> aguardando reconhecimento no grupo
                </span>
              ) : null}
            </p>
          }
        />
        {aberto
          ? outros.map((m) => (
              <LinhaDeAlarme
                key={m.id}
                alarme={m}
                ordem={ordemDe(m)}
                agoraMs={agoraMs}
                emGrupo
                recuada
                {...acoes}
              />
            ))
          : null}
      </ul>
    </li>
  )
}
