import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { ChevronRight } from 'lucide-react'
import { useEffect, type ReactNode } from 'react'

import {
  consultaAlarme,
  consultaOrdem,
  type AlarmeDetalhe,
  type OrdemServico,
} from '@/api/adaptadores/alarmes'
import { consultaLimites } from '@/api/adaptadores/referencia'
import { useSessao } from '@/api/sessao'
import { AcaoRecomendada, CabecalhoDaOcorrencia } from '@/componentes/alarmes/Cabecalho'
import { FormularioDeConclusao } from '@/componentes/alarmes/FormularioDeConclusao'
import { LinhaDoTempo } from '@/componentes/alarmes/LinhaDoTempo'
import { BlocoSegundaOpiniao } from '@/componentes/alarmes/SegundaOpiniao'
import { SeveridadeDaOs } from '@/componentes/alarmes/Severidade'
import { LigacaoComAlarme } from '@/componentes/alarmes/Vinculos'
import { EstadoCarregando, EstadoErro } from '@/componentes/instrumento/Estados'
import { Idade } from '@/componentes/instrumento/Idade'
import { Modulo, Painel } from '@/componentes/instrumento/Modulo'
import { Button } from '@/componentes/ui/button'
import { formatarDataHora, formatarNumero } from '@/dominio/formato'
import { nomeDaClasse } from '@/dominio/modelos'
import {
  linhaDoTempo,
  ROTULO_MOTIVO_DA_OS,
  ROTULO_RETORNO,
  segundosDesde,
  seloDaOs,
} from '@/dominio/ocorrencia'
import { useAgora } from '@/estado/relogio'
import { useAcoesDeAlarme } from '@/hooks/useAcoesDeAlarme'
import { useAlarmesAoVivo } from '@/hooks/useAlarmesAoVivo'

/**
 * Detalhe da OS: o mesmo topo do alarme (estado, máquina e ponto, dados-chave, ligação com o alarme de
 * origem e a ação primária), a ação recomendada, a história da ocorrência e o retorno do técnico em
 * controles grandes. Motivo, versões e segunda opinião ficam em "Detalhes técnicos".
 */
export function TelaDetalheOs({ id }: { id: number }) {
  const consulta = useQuery(consultaOrdem(id))
  const ordem = consulta.data
  useAlarmesAoVivo(ordem?.maquina_id, ordem?.simulado ?? false)
  const origemId = ordem?.alerta_id ?? null
  const origem = useQuery({ ...consultaAlarme(origemId ?? 0), enabled: origemId !== null })

  useEffect(() => {
    document.title = `${ordem?.numero ?? `OS ${id}`} · PredictSpin`
  }, [id, ordem?.numero])

  if (consulta.isPending) return <EstadoCarregando />
  if (consulta.isError) return <EstadoErro erro={consulta.error} />
  return <Detalhe ordem={consulta.data} origem={origem.data} />
}

function Detalhe({ ordem: o, origem }: { ordem: OrdemServico; origem: AlarmeDetalhe | undefined }) {
  const sessao = useSessao()
  const papel = sessao.fase === 'autenticada' ? sessao.usuario.papel : null
  const podeAgir = papel === 'ADMIN' || papel === 'TECNICO'
  const acoes = useAcoesDeAlarme()
  const agoraMs = useAgora(5)
  const limite = useQuery(consultaLimites()).data?.os.severidade_limite
  const emAberto = o.status === 'aberta' || o.status === 'em_andamento'
  const historia = linhaDoTempo(origem?.historico ?? [], origem?.alerta.tipo ?? 'maquina', o)
  const motivo = ROTULO_MOTIVO_DA_OS[o.motivo_abertura] ?? o.motivo_abertura

  const fatos: { rotulo: string; valor: ReactNode }[] = [
    { rotulo: 'Número', valor: <strong className="valor font-semibold">{o.numero}</strong> },
    {
      rotulo: 'Aberta',
      valor: (
        <>
          <span className="valor">{formatarDataHora(o.aberta_em)}</span> · há{' '}
          <Idade idadeS={segundosDesde(o.aberta_em, agoraMs)} />
        </>
      ),
    },
    { rotulo: 'Responsável', valor: o.responsavel ?? 'sem responsável' },
    {
      rotulo: 'Severidade na abertura',
      valor: <SeveridadeDaOs severidade={o.severidade_acumulada} limite={limite} />,
    },
  ]
  if (o.concluida_em)
    fatos.push({
      rotulo: 'Concluída',
      valor: <span className="valor">{formatarDataHora(o.concluida_em)}</span>,
    })

  const assumir = o.status === 'aberta' ? acoes.aoAssumir : undefined

  return (
    <div className="flex flex-col gap-3">
      <nav aria-label="Caminho" className="text-comum text-apoio">
        <Link to="/alarmes" search={{ aba: 'os' }} className="underline underline-offset-4">
          Ordens de serviço
        </Link>{' '}
        / <span aria-current="page">{o.numero}</span>
      </nav>

      <CabecalhoDaOcorrencia
        estado={seloDaOs(o)}
        simulado={o.simulado}
        titulo={
          <>
            <span className="valor">{o.maquina}</span> · ponto{' '}
            <span className="valor">{o.ponto}</span>
            <span className="sr-only">, {o.numero}</span>
          </>
        }
        subtitulo={o.componente}
        fatos={fatos}
        ligacao={
          o.alerta_id ? (
            <>
              <span className="text-comum text-apoio">veio do</span>
              <LigacaoComAlarme alarmeId={o.alerta_id} alarme={origem?.alerta} />
            </>
          ) : undefined
        }
        acoes={
          assumir ? (
            <Button size="toque" variant="default" onClick={() => assumir(o.id)}>
              Assumir OS
            </Button>
          ) : undefined
        }
      />

      <AcaoRecomendada texto={o.acao_recomendada} />

      <Painel className="lg:grid-cols-2">
        <Modulo rotulo="Linha do tempo da ocorrência">
          <LinhaDoTempo passos={historia.passos} mudancasDeNivel={historia.mudancasDeNivel} />
        </Modulo>
        <Modulo rotulo={emAberto ? 'Concluir a OS' : 'Resultado'}>
          {emAberto ? (
            podeAgir && acoes.aoConcluir ? (
              <FormularioDeConclusao
                primaria={o.status === 'em_andamento'}
                aoConcluir={(retorno, comentario, condicao) =>
                  acoes.aoConcluir?.(o.id, retorno, comentario, condicao)
                }
              />
            ) : (
              <p className="text-comum text-apoio">
                Só técnico ou administrador assume e conclui a ordem de serviço.
              </p>
            )
          ) : (
            <Resultado ordem={o} />
          )}
        </Modulo>
      </Painel>

      <details className="group border border-linha bg-modulo">
        <summary className="flex min-h-12 cursor-default list-none items-center gap-2 px-3 text-chave font-medium text-texto select-none [&::-webkit-details-marker]:hidden">
          <ChevronRight
            aria-hidden="true"
            className="size-4 group-open:rotate-90"
            strokeWidth={1.75}
          />
          Detalhes técnicos
          <span className="text-detalhe font-normal text-apoio">
            motivo da abertura, versões e segunda opinião do modelo
          </span>
        </summary>
        <Painel className="border-0 border-t lg:grid-cols-2">
          <Modulo rotulo="Dados da OS">
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-detalhe">
              <dt className="text-apoio">Motivo da abertura</dt>
              <dd>{motivo}</dd>
              <dt className="text-apoio">Severidade na abertura</dt>
              <dd className="valor">{formatarNumero(o.severidade_acumulada, 0)} z·s</dd>
              <dt className="text-apoio">Texto da regra</dt>
              <dd className="[overflow-wrap:anywhere]">{o.explicacao ?? '—'}</dd>
              <dt className="text-apoio">Versões</dt>
              <dd className="[overflow-wrap:anywhere]">
                referência v{o.referencia_versao ?? '—'} · firmware {o.firmware_versao ?? '—'} ·
                calibração {o.calibracao ?? '—'}
              </dd>
            </dl>
          </Modulo>
          <Modulo rotulo="Segunda opinião" explica="modelo">
            <div className="flex flex-col gap-4">
              <BlocoSegundaOpiniao titulo="Na abertura" opiniao={o.opiniao_abertura} />
              <BlocoSegundaOpiniao titulo="Mais recente" opiniao={o.opiniao_recente} />
              <p className="text-detalhe text-apoio">
                Estimativa do modelo. Não abre nem fecha a OS e não muda a ação recomendada: isso é
                da regra.
              </p>
            </div>
          </Modulo>
        </Painel>
      </details>
    </div>
  )
}

function Resultado({ ordem: o }: { ordem: OrdemServico }) {
  if (!o.retorno_tecnico)
    return <p className="text-comum text-apoio">Sem retorno do técnico nesta ordem de serviço.</p>
  return (
    <dl className="flex flex-col gap-2">
      <div>
        <dt className="rotulo">Retorno do técnico</dt>
        <dd className="text-chave font-semibold text-texto">{ROTULO_RETORNO[o.retorno_tecnico]}</dd>
      </div>
      <div>
        <dt className="rotulo">Condição encontrada</dt>
        <dd className="text-comum text-texto">
          {o.condicao_encontrada ? nomeDaClasse(o.condicao_encontrada) : 'não informada'}
        </dd>
      </div>
      <div>
        <dt className="rotulo">Comentário</dt>
        <dd className="text-comum text-texto [overflow-wrap:anywhere]">
          {o.comentario_tecnico ?? 'sem comentário'}
        </dd>
      </div>
    </dl>
  )
}
