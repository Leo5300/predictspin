import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { useMemo } from 'react'

import type { Alarme } from '@/api/adaptadores/alarmes'
import { consultaJanelasDoPeriodo, consultaSeriePeriodo } from '@/api/consultas'
import { EstadoCarregando, EstadoErro } from '@/componentes/instrumento/Estados'
import { GraficoTendencia } from '@/componentes/instrumento/GraficoTendencia'
import { formatarDataHora, formatarIntervalo } from '@/dominio/formato'
import { graficoDaMedida, periodoDoAlarme } from '@/dominio/ocorrencia'
import { planoDoPeriodo } from '@/dominio/periodos'
import { tendenciaDeJanelas, tendenciaDeSerie } from '@/dominio/tendencia'
import { useAgora } from '@/estado/relogio'

/**
 * A medida do alarme no período dele, com o mesmo gráfico de tendência da tela do ponto: 5 min antes de
 * abrir até 5 min depois de voltar (ou até agora). A faixa no topo marca o tempo do alarme aberto. Não há
 * faixa de referência: o painel não calcula limites.
 */
export function GraficoDoAlarme({ alarme }: { alarme: Alarme }) {
  const agoraMs = useAgora(30)
  const { deMs, ateMs, fimDoAlarmeMs, cortado } = periodoDoAlarme(alarme, agoraMs)
  const plano = planoDoPeriodo((ateMs - deMs) / 1000)
  const brutos = useQuery({
    ...consultaJanelasDoPeriodo(alarme.maquina_id, alarme.simulado, deMs, ateMs),
    enabled: plano.fonte === 'brutos',
    placeholderData: (anterior) => anterior,
  })
  const agregado = useQuery({
    ...consultaSeriePeriodo(alarme.maquina_id, alarme.simulado, deMs, ateMs, plano.baldes),
    enabled: plano.fonte === 'agregado',
    placeholderData: (anterior) => anterior,
  })
  const consulta = plano.fonte === 'brutos' ? brutos : agregado
  const grafico = graficoDaMedida(alarme.metrica)
  const dados = useMemo(() => {
    if (plano.fonte === 'brutos')
      return brutos.data ? tendenciaDeJanelas(brutos.data, alarme.ponto) : null
    return agregado.data ? tendenciaDeSerie(agregado.data, alarme.ponto) : null
  }, [plano.fonte, brutos.data, agregado.data, alarme.ponto])
  const series = useMemo(
    () =>
      dados
        ? [{ rotulo: grafico.rotulo, valores: dados[grafico.serie], tom: 0 as const, espessura: 2 }]
        : [],
    [dados, grafico],
  )
  const faixas = useMemo(
    () => [
      {
        inicioS: Date.parse(alarme.criado_em) / 1000,
        fimS: fimDoAlarmeMs / 1000,
        rotulo: 'alarme aberto',
      },
    ],
    [alarme.criado_em, fimDoAlarmeMs],
  )

  return (
    <div className="flex flex-col gap-1">
      {consulta.isError ? (
        <EstadoErro erro={consulta.error} />
      ) : !dados ? (
        <EstadoCarregando rotulo="Carregando a medida…" className="min-h-60" />
      ) : (
        <GraficoTendencia
          temposS={dados.temposS}
          series={series}
          altura={230}
          unidade={grafico.unidade}
          casas={grafico.casas}
          inicioS={deMs / 1000}
          fimS={ateMs / 1000}
          faixas={faixas}
          saturadas={dados.saturadasS}
          referencia={null}
          descricao={`${grafico.rotulo} do ponto ${alarme.ponto} no período do alarme`}
        />
      )}
      <p className="flex flex-wrap items-center gap-x-4 gap-y-1 px-3 pb-2 text-detalhe text-apoio">
        <span>
          de <span className="valor">{formatarDataHora(deMs)}</span> a{' '}
          <span className="valor">{formatarDataHora(ateMs)}</span>
        </span>
        <span>
          faixa no topo = alarme aberto · linha interrompida = sem janela
          {dados?.fonte === 'agregado'
            ? ` · média de cada intervalo de ${formatarIntervalo(dados.passoS)} (pico: máximo)`
            : ''}
        </span>
        {cortado ? <span>só as últimas 24 h do alarme</span> : null}
        {alarme.tipo === 'instrumento' ? (
          <span>alerta de instrumento não tem medida: o gráfico é do RMS do ponto</span>
        ) : null}
        <Link
          to="/maquinas/$maquinaId/pontos/$codigo"
          params={{ maquinaId: alarme.maquina_id, codigo: alarme.ponto }}
          search={{
            periodo: 'personalizado',
            de: new Date(deMs).toISOString(),
            ate: new Date(ateMs).toISOString(),
            quadro: 'ordens',
            pagina: 0,
          }}
          className="text-comum text-texto underline underline-offset-4"
        >
          Abrir o ponto {alarme.ponto} neste período
        </Link>
      </p>
    </div>
  )
}
