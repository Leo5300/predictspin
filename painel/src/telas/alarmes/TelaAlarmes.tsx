import { Tabs } from '@base-ui/react/tabs'
import { useQuery } from '@tanstack/react-query'
import { useEffect, useState, type ReactNode } from 'react'

import type { Alarme, FiltrosDaApi, OrdemServico } from '@/api/adaptadores/alarmes'
import { consultaLimites } from '@/api/adaptadores/referencia'
import { consultaMaquinas, consultaPontos } from '@/api/consultas'
import { BarraDeFiltros } from '@/componentes/alarmes/BarraDeFiltros'
import { GrupoDeAlarmes } from '@/componentes/alarmes/LinhaDeAlarme'
import { LinhaDeOs } from '@/componentes/alarmes/LinhaDeOs'
import { EstadoCarregando, EstadoErro, EstadoVazio } from '@/componentes/instrumento/Estados'
import { Painel } from '@/componentes/instrumento/Modulo'
import { SeloSim } from '@/componentes/instrumento/SeloSim'
import { Button } from '@/componentes/ui/button'
import { Explica } from '@/componentes/ui/explica'
import {
  ABAS,
  agruparAlarmes,
  haQuantoTempo,
  inicioDoPeriodo,
  naOrdemDaLista,
  ROTULO_DA_ABA,
  SEM_FILTROS,
  temFiltro,
  ultimaVoltaAoNormal,
  type Aba,
  type Filtros,
} from '@/dominio/ocorrencia'
import {
  definirAvisoDuracaoS,
  OPCOES_DO_AVISO_S,
  useAvisoDuracaoS,
  useFonte,
} from '@/estado/preferencias'
import { useAgora } from '@/estado/relogio'
import { useAcoesDeAlarme } from '@/hooks/useAcoesDeAlarme'
import { useAlarmesAoVivo } from '@/hooks/useAlarmesAoVivo'
import { useListasDeOcorrencias } from '@/hooks/useListasDeOcorrencias'
import { useAlarmesDasOrdens, useOrdensDosAlarmes } from '@/hooks/useVinculos'
import { cn } from '@/lib/utils'

/**
 * Alarmes (ISA-18.2) e ordens de serviço numa lista só, em quatro abas com contador: ativos, aguardando
 * reconhecimento, OS abertas e histórico. Real e simulado nunca se misturam: a fonte é a da barra
 * superior. A tela não cria, não apaga e não muda prioridade de nada; reconhecer é segurar o botão.
 */
export function TelaAlarmes({ aba, aoTrocarAba }: { aba: Aba; aoTrocarAba: (aba: Aba) => void }) {
  const simulado = useFonte() === 'simulado'
  const [filtros, setFiltros] = useState<Filtros>(SEM_FILTROS)
  const agoraMs = useAgora(5)
  const de = inicioDoPeriodo(filtros.periodo, useAgora(300))
  const limites = useQuery(consultaLimites()).data
  const maquinas = useQuery(consultaMaquinas())
  const listaDeMaquinas = maquinas.data?.conteudo ?? []
  const maquinaDosPontos = filtros.maquinaId ?? listaDeMaquinas[0]?.id
  const pontos = useQuery({
    ...consultaPontos(maquinaDosPontos ?? 0),
    enabled: maquinaDosPontos !== undefined,
  })
  useAlarmesAoVivo(maquinaDosPontos, simulado)
  const acoes = useAcoesDeAlarme()

  const filtrosDaApi: FiltrosDaApi = {
    maquina_id: filtros.maquinaId ?? undefined,
    ponto: filtros.ponto === 'todos' ? undefined : filtros.ponto,
    prioridade: filtros.prioridade === 'todas' ? undefined : filtros.prioridade,
    de,
  }
  const listas = useListasDeOcorrencias(simulado, filtrosDaApi)
  // os vínculos usam as listas sem filtro (sem filtro ativo, são as mesmas consultas)
  const base = useListasDeOcorrencias(simulado)
  const prontos = base.alarmesProntos && base.ordensProntas
  const ordensPorId = useOrdensDosAlarmes(listas.todosOsAlarmes, base.todasAsOrdens, prontos)
  const alarmesPorId = useAlarmesDasOrdens(listas.todasAsOrdens, base.todosOsAlarmes, prontos)

  useEffect(() => {
    document.title = 'Alarmes · PredictSpin'
  }, [])

  // a rota de OS não filtra prioridade nem período: a prioridade é a do alarme de origem
  const filtrarOrdens = (lista: readonly OrdemServico[]) =>
    lista
      .filter(
        (o) =>
          (filtros.prioridade === 'todas' ||
            alarmesPorId.get(o.alerta_id ?? -1)?.prioridade === filtros.prioridade) &&
          (!de || Date.parse(o.aberta_em) >= Date.parse(de)),
      )
      .sort((a, b) => Date.parse(b.aberta_em) - Date.parse(a.aberta_em))

  const { alarmes, ordens } = listas
  const ativos = [...alarmes.ativo_nao_reconhecido.itens, ...alarmes.ativo_reconhecido.itens].sort(
    naOrdemDaLista,
  )
  const aguardando = [
    ...alarmes.ativo_nao_reconhecido.itens,
    ...alarmes.normalizado_nao_reconhecido.itens,
  ].sort(naOrdemDaLista)
  const ordensEmAberto = filtrarOrdens([...ordens.aberta.itens, ...ordens.em_andamento.itens])
  const ordensEncerradas = filtrarOrdens([...ordens.concluida.itens, ...ordens.cancelada.itens])
  const filtroNaTela = filtros.prioridade !== 'todas' || Boolean(de)
  const totalDeOs = (lista: readonly OrdemServico[], total: number) =>
    filtroNaTela ? lista.length : total

  const contadores: Record<Aba, number | null> = {
    ativos: listas.alarmesProntos
      ? alarmes.ativo_nao_reconhecido.total + alarmes.ativo_reconhecido.total
      : null,
    reconhecer: listas.alarmesProntos
      ? alarmes.ativo_nao_reconhecido.total + alarmes.normalizado_nao_reconhecido.total
      : null,
    os: listas.ordensProntas
      ? totalDeOs(ordensEmAberto, ordens.aberta.total + ordens.em_andamento.total)
      : null,
    historico:
      listas.alarmesProntos && listas.ordensProntas
        ? alarmes.encerrado.total +
          totalDeOs(ordensEncerradas, ordens.concluida.total + ordens.cancelada.total)
        : null,
  }

  const linhasDeAlarme = (lista: readonly Alarme[], rotulo: string) => (
    <ul aria-label={rotulo}>
      {agruparAlarmes(lista, limites?.alarme.rajada_min).map((grupo) => (
        <GrupoDeAlarmes
          key={grupo.chave}
          grupo={grupo}
          ordens={ordensPorId}
          agoraMs={agoraMs}
          aoReconhecer={acoes.aoReconhecer}
          aoSuprimir={acoes.aoSuprimir}
          aoCancelarSupressao={acoes.aoCancelarSupressao}
        />
      ))}
    </ul>
  )

  const linhasDeOs = (lista: readonly OrdemServico[], rotulo: string) => (
    <ul aria-label={rotulo}>
      {lista.map((o) => (
        <LinhaDeOs
          key={o.id}
          ordem={o}
          alarme={o.alerta_id ? alarmesPorId.get(o.alerta_id) : undefined}
          agoraMs={agoraMs}
          limiteDeSeveridade={limites?.os.severidade_limite}
          aoAssumir={acoes.aoAssumir}
          aoConcluir={acoes.aoConcluir}
        />
      ))}
    </ul>
  )

  const limpar = temFiltro(filtros) ? (
    <Button size="acao" onClick={() => setFiltros(SEM_FILTROS)}>
      Limpar filtros
    </Button>
  ) : undefined

  const ultimaNormal = ultimaVoltaAoNormal([
    ...alarmes.normalizado_nao_reconhecido.itens,
    ...alarmes.encerrado.itens,
  ])
  const ultimaConclusao = ordensEncerradas
    .map((o) => o.concluida_em)
    .filter((c): c is string => Boolean(c))
    .sort()
    .at(-1)

  const conteudo: Record<Aba, () => ReactNode> = {
    ativos: () => (
      <>
        {ativos.length === 0 ? (
          <EstadoVazio
            titulo={
              temFiltro(filtros) ? 'Nenhum alarme ativo com estes filtros.' : 'Nenhum alarme ativo.'
            }
            acao={limpar}
          >
            {ultimaNormal
              ? `Último voltou ao normal há ${haQuantoTempo(ultimaNormal, agoraMs) ?? ''}.`
              : 'Sem referência calculada, a API não chama nada de atenção ou alarme. Com referência, cada ponto que sair do normal por tempo suficiente aparece aqui.'}
          </EstadoVazio>
        ) : (
          linhasDeAlarme(ativos, 'Lista de alarmes')
        )}
        <Truncada lista={alarmes.ativo_nao_reconhecido} />
        <Truncada lista={alarmes.ativo_reconhecido} />
        {alarmes.suprimido.total > 0 ? (
          <Secao titulo="Suprimidos" total={alarmes.suprimido.total}>
            {linhasDeAlarme(alarmes.suprimido.itens, 'Lista de alarmes suprimidos')}
          </Secao>
        ) : null}
      </>
    ),
    reconhecer: () => (
      <>
        {aguardando.length === 0 ? (
          <EstadoVazio titulo="Nada esperando reconhecimento." acao={limpar}>
            Reconhecer é dizer que o alarme foi visto; não conserta nem apaga nada.
          </EstadoVazio>
        ) : (
          linhasDeAlarme(aguardando, 'Lista de alarmes')
        )}
        <Truncada lista={alarmes.ativo_nao_reconhecido} />
        <Truncada lista={alarmes.normalizado_nao_reconhecido} />
      </>
    ),
    os: () => (
      <>
        {ordensEmAberto.length === 0 ? (
          <EstadoVazio titulo="Nenhuma OS aberta." acao={limpar}>
            {ultimaConclusao
              ? `A última foi concluída há ${haQuantoTempo(ultimaConclusao, agoraMs) ?? ''}. `
              : ''}
            A OS abre sozinha quando um alarme de máquina fica ligado por tempo seguido ou quando a
            severidade acumulada do ponto passa do limite.
          </EstadoVazio>
        ) : (
          linhasDeOs(ordensEmAberto, 'Lista de ordens de serviço')
        )}
        <Truncada lista={ordens.aberta} nome="OS abertas" />
        <Truncada lista={ordens.em_andamento} nome="OS assumidas" />
      </>
    ),
    historico: () =>
      alarmes.encerrado.itens.length === 0 && ordensEncerradas.length === 0 ? (
        <EstadoVazio titulo="Nada no histórico." acao={limpar}>
          Alarmes encerrados e ordens de serviço concluídas aparecem aqui.
        </EstadoVazio>
      ) : (
        <>
          <Secao titulo="Alarmes encerrados" total={alarmes.encerrado.total} primeira>
            {linhasDeAlarme(alarmes.encerrado.itens, 'Lista de alarmes')}
            <Truncada lista={alarmes.encerrado} />
          </Secao>
          <Secao
            titulo="Ordens de serviço concluídas"
            total={totalDeOs(ordensEncerradas, ordens.concluida.total + ordens.cancelada.total)}
          >
            {linhasDeOs(ordensEncerradas, 'Lista de ordens de serviço concluídas')}
            <Truncada lista={ordens.concluida} nome="OS concluídas" />
          </Secao>
        </>
      ),
  }

  const carregando =
    aba === 'os'
      ? !listas.ordensProntas
      : aba === 'historico'
        ? !listas.alarmesProntos || !listas.ordensProntas
        : !listas.alarmesProntos

  return (
    <div className="flex flex-col gap-3">
      <header className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <h1 className="text-24 font-semibold">Alarmes e ordens de serviço</h1>
        {simulado ? <SeloSim /> : null}
        <DuracaoDoAviso />
      </header>
      <Painel>
        <Tabs.Root
          value={aba}
          onValueChange={(valor) => aoTrocarAba(valor as Aba)}
          className="@container min-w-0 bg-modulo"
        >
          <div className="flex flex-wrap items-center justify-between gap-x-3 border-b border-linha-forte">
            <Tabs.List aria-label="Ocorrências" className="flex flex-wrap">
              {ABAS.map((a) => (
                <Tabs.Tab
                  key={a}
                  value={a}
                  className={cn(
                    'flex min-h-12 cursor-default items-center gap-2 border-r border-b-2 border-linha border-b-transparent px-4 text-chave text-apoio select-none',
                    'data-active:border-b-texto data-active:bg-rebaixo data-active:font-semibold data-active:text-texto',
                    '[@media(hover:hover)_and_(pointer:fine)]:hover:text-texto',
                  )}
                >
                  {ROTULO_DA_ABA[a]}
                  <span
                    data-testid={`contador-${a}`}
                    className="valor min-w-7 border border-linha-forte px-1 text-center text-comum font-semibold text-texto"
                  >
                    {contadores[a] ?? '—'}
                  </span>
                </Tabs.Tab>
              ))}
            </Tabs.List>
            <span className="flex items-center gap-2 px-3 py-2">
              <Explica chave="atencao_alarme" />
              <Explica chave="reconhecer" />
              <Explica chave="suprimido" />
            </span>
          </div>
          <BarraDeFiltros
            filtros={filtros}
            aoMudar={setFiltros}
            maquinas={listaDeMaquinas}
            pontos={(pontos.data ?? []).filter((p) => p.ativo).map((p) => p.codigo)}
          />
          <Tabs.Panel value={aba}>
            {listas.erro ? (
              <EstadoErro erro={listas.erro} />
            ) : carregando ? (
              <EstadoCarregando />
            ) : (
              conteudo[aba]()
            )}
          </Tabs.Panel>
        </Tabs.Root>
      </Painel>
    </div>
  )
}

/** Quanto tempo o aviso de alarme novo fica na tela (WCAG 2.2.1: o tempo é ajustável). */
function DuracaoDoAviso() {
  const duracao = useAvisoDuracaoS()
  return (
    <label className="ml-auto flex items-center gap-2 text-comum text-apoio">
      Aviso de alarme novo fecha em
      <select
        value={duracao}
        onChange={(e) => definirAvisoDuracaoS(Number(e.target.value))}
        className="h-10 border border-linha-forte bg-modulo px-2 text-comum text-texto"
      >
        {OPCOES_DO_AVISO_S.map((s) => (
          <option key={s} value={s}>
            {s === 0 ? 'só quando eu fechar' : `${s} s`}
          </option>
        ))}
      </select>
    </label>
  )
}

function Secao({
  titulo,
  total,
  primeira = false,
  children,
}: {
  titulo: string
  total: number
  primeira?: boolean
  children: ReactNode
}) {
  return (
    <section aria-label={titulo}>
      <h2
        className={cn(
          'rotulo flex items-center gap-2 border-b border-linha bg-rebaixo px-3 py-2',
          !primeira && 'border-t border-t-linha-forte',
        )}
      >
        {titulo}
        <span className="valor text-texto">{total}</span>
      </h2>
      {children}
    </section>
  )
}

/** Avisa quando a lista da API passa do que a tela carrega. */
function Truncada({
  lista,
  nome = 'alarmes',
}: {
  lista: { itens: readonly unknown[]; total: number }
  nome?: string
}) {
  if (lista.total <= lista.itens.length) return null
  return (
    <p className="border-t border-linha px-3 py-2 text-comum text-apoio">
      Mostrando os <span className="valor">{lista.itens.length}</span> mais recentes de{' '}
      <span className="valor">{lista.total}</span> ({nome}).
    </p>
  )
}
