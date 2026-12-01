import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { ChevronRight } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'

import {
  consultaAlarme,
  consultaOrdem,
  type Alarme,
  type OrdemServico,
} from '@/api/adaptadores/alarmes'
import { AcaoRecomendada, CabecalhoDaOcorrencia } from '@/componentes/alarmes/Cabecalho'
import { FormularioDeSupressao } from '@/componentes/alarmes/FormularioDeSupressao'
import { GraficoDoAlarme } from '@/componentes/alarmes/GraficoDoAlarme'
import { LinhaDoTempo } from '@/componentes/alarmes/LinhaDoTempo'
import { BlocoSegundaOpiniao } from '@/componentes/alarmes/SegundaOpiniao'
import { LigacaoComOs } from '@/componentes/alarmes/Vinculos'
import { EstadoCarregando, EstadoErro } from '@/componentes/instrumento/Estados'
import { Idade } from '@/componentes/instrumento/Idade'
import { Modulo, Painel } from '@/componentes/instrumento/Modulo'
import { SegurarParaConfirmar } from '@/componentes/instrumento/SegurarParaConfirmar'
import { MenuMais, type ItemDoMenu } from '@/componentes/ui/menu-mais'
import { formatarDataHora, formatarNumero } from '@/dominio/formato'
import {
  aguardaReconhecimento,
  comHorasLocais,
  estaAtivo,
  linhaDoTempo,
  nomeDaMedida,
  porQueDisparou,
  segundosDesde,
  seloDoAlarme,
  textoDoReconhecimento,
  type Mudanca,
} from '@/dominio/ocorrencia'
import { useAgora } from '@/estado/relogio'
import { useAcoesDeAlarme } from '@/hooks/useAcoesDeAlarme'
import { useAlarmesAoVivo } from '@/hooks/useAlarmesAoVivo'

const ROTULO_NIVEL: Record<string, string> = {
  normal: 'normal',
  atencao: 'atenção',
  alarme: 'alarme',
}

const ROTULO_ESTADO: Record<string, string> = {
  ativo_nao_reconhecido: 'ativo, não reconhecido',
  ativo_reconhecido: 'ativo, reconhecido',
  normalizado_nao_reconhecido: 'normalizado, não reconhecido',
  encerrado: 'encerrado',
  suprimido: 'suprimido',
}

/**
 * Detalhe do alarme: o que é, onde, quão grave e o que fazer no topo; por que disparou em linguagem de
 * oficina; a história da ocorrência e a medida no período; versões, histórico completo e segunda opinião
 * recolhidos em "Detalhes técnicos".
 */
export function TelaDetalheAlerta({ id }: { id: number }) {
  const consulta = useQuery(consultaAlarme(id))
  const alerta = consulta.data?.alerta
  useAlarmesAoVivo(alerta?.maquina_id, alerta?.simulado ?? false)
  const ordemId = alerta?.ordem_servico_id ?? null
  const ordem = useQuery({ ...consultaOrdem(ordemId ?? 0), enabled: ordemId !== null })

  useEffect(() => {
    document.title = `Alarme ${id} · PredictSpin`
  }, [id])

  if (consulta.isPending) return <EstadoCarregando />
  if (consulta.isError) return <EstadoErro erro={consulta.error} />
  return (
    <Detalhe
      alarme={consulta.data.alerta}
      historico={consulta.data.historico}
      ordem={ordem.data}
      carregandoOrdem={ordemId !== null && ordem.isPending}
    />
  )
}

function Detalhe({
  alarme: a,
  historico,
  ordem,
  carregandoOrdem,
}: {
  alarme: Alarme
  historico: readonly Mudanca[]
  ordem: OrdemServico | undefined
  carregandoOrdem: boolean
}) {
  const acoes = useAcoesDeAlarme()
  const agoraMs = useAgora(5)
  const [suprimindo, setSuprimindo] = useState(false)
  const historia = linhaDoTempo(historico, a.tipo, ordem)
  const porque = porQueDisparou(a)

  const fatos: { rotulo: string; valor: ReactNode }[] = [
    {
      rotulo: 'Desde',
      valor: (
        <>
          <span className="valor">{formatarDataHora(a.criado_em)}</span> · há{' '}
          <Idade idadeS={segundosDesde(a.criado_em, agoraMs)} />
        </>
      ),
    },
    { rotulo: 'Prioridade', valor: <strong className="font-semibold">{a.prioridade}</strong> },
    { rotulo: 'Reconhecimento', valor: textoDoReconhecimento(a) },
  ]
  if (a.normalizado_em)
    fatos.push({
      rotulo: 'Voltou ao normal',
      valor: <span className="valor">{formatarDataHora(a.normalizado_em)}</span>,
    })
  if (a.estado === 'suprimido' && a.suprimido_ate)
    fatos.push({
      rotulo: 'Suprimido até',
      valor: (
        <>
          <span className="valor">{formatarDataHora(a.suprimido_ate)}</span>
          {a.motivo_supressao ? `: ${a.motivo_supressao}` : ''}
        </>
      ),
    })
  if (a.durante_ensaio_de_condicao)
    fatos.push({
      rotulo: 'Ensaio',
      valor: `durante ensaio de ${a.condicao_ensaio?.replaceAll('_', ' ') ?? 'condição'}`,
    })

  const secundarias: ItemDoMenu[] = []
  if (estaAtivo(a) && acoes.aoSuprimir && !suprimindo)
    secundarias.push({ rotulo: 'Suprimir…', aoEscolher: () => setSuprimindo(true) })
  if (a.estado === 'suprimido' && acoes.aoCancelarSupressao) {
    const cancelar = acoes.aoCancelarSupressao
    secundarias.push({ rotulo: 'Cancelar supressão', aoEscolher: () => cancelar(a.id) })
  }
  const reconhecer = aguardaReconhecimento(a) ? acoes.aoReconhecer : undefined

  // uma vez por ocorrência: a ação é a da OS quando há OS
  const acaoDaOs = ordem?.acao_recomendada
  const acao = carregandoOrdem ? null : (acaoDaOs ?? a.acao_recomendada)

  return (
    <div className="flex flex-col gap-3">
      <nav aria-label="Caminho" className="text-comum text-apoio">
        <Link to="/alarmes" className="underline underline-offset-4">
          Alarmes
        </Link>{' '}
        / <span aria-current="page">alarme {a.id}</span>
      </nav>

      <CabecalhoDaOcorrencia
        estado={seloDoAlarme(a)}
        piscando={a.estado === 'ativo_nao_reconhecido'}
        simulado={a.simulado}
        titulo={
          <>
            <span className="valor">{a.maquina}</span> · ponto{' '}
            <span className="valor">{a.ponto}</span>
            <span className="sr-only">, alarme {a.id}</span>
          </>
        }
        subtitulo={a.componente}
        fatos={fatos}
        ligacao={
          a.ordem_servico_id ? (
            <LigacaoComOs ordemId={a.ordem_servico_id} ordem={ordem} />
          ) : (
            <span className="text-comum text-apoio">
              Sem ordem de serviço ligada a este alarme.
            </span>
          )
        }
        acoes={
          reconhecer || secundarias.length > 0 ? (
            <>
              {reconhecer ? (
                <SegurarParaConfirmar
                  variante="principal"
                  className="min-h-12 px-5 text-chave"
                  aoConfirmar={() => reconhecer(a.id)}
                >
                  Segure para reconhecer
                </SegurarParaConfirmar>
              ) : null}
              <MenuMais itens={secundarias} descricao={`do alarme ${a.id}`} className="min-h-12" />
            </>
          ) : undefined
        }
      >
        {suprimindo && acoes.aoSuprimir ? (
          <FormularioDeSupressao
            aoSuprimir={(motivo, minutos) => {
              acoes.aoSuprimir?.(a.id, motivo, minutos)
              setSuprimindo(false)
            }}
            aoCancelar={() => setSuprimindo(false)}
          />
        ) : null}
      </CabecalhoDaOcorrencia>

      {acao === null ? (
        <EstadoCarregando rotulo="Carregando a ação da ordem de serviço…" />
      ) : (
        <AcaoRecomendada
          texto={acao}
          origem={
            ordem ? (
              <span className="text-detalhe font-medium tracking-normal text-apoio normal-case">
                da{' '}
                <Link
                  to="/ordens/$osId"
                  params={{ osId: String(ordem.id) }}
                  className="valor text-texto underline underline-offset-4"
                >
                  {ordem.numero}
                </Link>
              </span>
            ) : undefined
          }
        />
      )}

      <Painel className="lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div className="flex min-w-0 flex-col gap-px bg-linha">
          <Modulo rotulo="Por que disparou" explica="desvio">
            <p className="text-chave text-texto">{porque.frase}</p>
            {/* o "está" vale na última atualização do alarme: sem dado novo, ela fica para trás */}
            {estaAtivo(a) && a.tipo === 'maquina' && a.atualizado_em ? (
              <p className="mt-1 text-comum text-apoio">
                Última atualização do alarme:{' '}
                <span className="valor">{formatarDataHora(a.atualizado_em)}</span>.
              </p>
            ) : null}
            {porque.sobreOPior ? (
              <p className="mt-1 text-detalhe text-apoio">{porque.sobreOPior}</p>
            ) : null}
            {a.explicacao && a.tipo === 'maquina' ? (
              <p className="mt-2 border-t border-linha pt-2 text-detalhe text-apoio [overflow-wrap:anywhere]">
                Texto da regra: {a.explicacao}
              </p>
            ) : null}
          </Modulo>
          <Modulo rotulo="Linha do tempo da ocorrência" className="flex-1">
            <LinhaDoTempo passos={historia.passos} mudancasDeNivel={historia.mudancasDeNivel} />
          </Modulo>
        </div>
        <Modulo
          rotulo="Medida no período do alarme"
          detalhe={`${nomeDaMedida(a)} do ponto ${a.ponto}`}
          simulado={a.simulado}
          semRecuo
        >
          <GraficoDoAlarme alarme={a} />
        </Modulo>
      </Painel>

      <DetalhesTecnicos alarme={a} historico={historico} acaoDaOs={acaoDaOs} />
    </div>
  )
}

function DetalhesTecnicos({
  alarme: a,
  historico,
  acaoDaOs,
}: {
  alarme: Alarme
  historico: readonly Mudanca[]
  acaoDaOs: string | undefined
}) {
  const dados: [string, ReactNode][] = [
    ['Alarme', <span className="valor">{a.id}</span>],
    ['Tipo', a.tipo === 'instrumento' ? 'instrumento (sensor)' : 'máquina'],
    [
      'Nível agora / pior',
      `${ROTULO_NIVEL[a.nivel] ?? a.nivel} / ${ROTULO_NIVEL[a.pior_nivel] ?? a.pior_nivel}`,
    ],
    [
      'Medida dominante e z',
      <span className="valor">
        {nomeDaMedida(a)} · z {formatarNumero(a.z, 1)} (pior z do alarme{' '}
        {formatarNumero(a.pior_z, 1)})
      </span>,
    ],
    ['Última atualização', <span className="valor">{formatarDataHora(a.atualizado_em)}</span>],
    [
      'Versões',
      `referência v${a.referencia_versao ?? '—'} · firmware ${a.firmware_versao ?? '—'} · calibração ${a.calibracao ?? '—'}`,
    ],
    [
      'Ensaio',
      a.ensaio_id ? `${a.ensaio_id} (${a.condicao_ensaio ?? 'normal'})` : 'uso, fora de ensaio',
    ],
    ['Janela de origem', <span className="valor">{a.janela_id}</span>],
  ]
  // o alarme continua sendo atualizado depois que a OS abre; se a ação dele mudou, aparece aqui
  if (acaoDaOs && acaoDaOs !== a.acao_recomendada)
    dados.push(['Ação que o alarme indica agora', a.acao_recomendada])

  return (
    <details className="group border border-linha bg-modulo">
      <summary className="flex min-h-12 cursor-default list-none items-center gap-2 px-3 text-chave font-medium text-texto select-none [&::-webkit-details-marker]:hidden">
        <ChevronRight
          aria-hidden="true"
          className="size-4 group-open:rotate-90"
          strokeWidth={1.75}
        />
        Detalhes técnicos
        <span className="text-detalhe font-normal text-apoio">
          versões, histórico completo e segunda opinião do modelo
        </span>
      </summary>
      <Painel className="border-0 border-t lg:grid-cols-2">
        <Modulo rotulo="Dados do alarme">
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-detalhe">
            {dados.map(([rotulo, valor]) => (
              <div key={rotulo} className="contents">
                <dt className="text-apoio">{rotulo}</dt>
                <dd className="text-texto [overflow-wrap:anywhere]">{valor}</dd>
              </div>
            ))}
          </dl>
        </Modulo>
        <Modulo rotulo="Segunda opinião" explica="modelo">
          <div className="flex flex-col gap-4">
            <BlocoSegundaOpiniao titulo="Na abertura" opiniao={a.opiniao_abertura} />
            <BlocoSegundaOpiniao titulo="Mais recente" opiniao={a.opiniao_recente} />
            <p className="text-detalhe text-apoio">
              Estimativa do modelo. Não muda estado, prioridade nem abertura do alerta: isso é da
              regra.
            </p>
          </div>
        </Modulo>
        <Modulo rotulo="Histórico completo" semRecuo className="lg:col-span-2">
          <ol aria-label="Histórico do alerta">
            {historico.map((h, i) => (
              <li
                key={i}
                className="flex flex-wrap gap-x-3 border-b border-linha px-3 py-1.5 text-detalhe last:border-b-0"
              >
                <span className="valor text-apoio">{formatarDataHora(h.ocorrido_em)}</span>
                <span className="font-medium">{h.acao.replaceAll('_', ' ')}</span>
                <span className="text-apoio">
                  {ROTULO_ESTADO[h.estado] ?? h.estado} · {ROTULO_NIVEL[h.nivel] ?? h.nivel}
                </span>
                {h.usuario ? <span className="text-apoio">por {h.usuario}</span> : null}
                {h.detalhe ? (
                  <span className="text-apoio [overflow-wrap:anywhere]">
                    {comHorasLocais(h.detalhe)}
                  </span>
                ) : null}
              </li>
            ))}
          </ol>
        </Modulo>
      </Painel>
    </details>
  )
}
