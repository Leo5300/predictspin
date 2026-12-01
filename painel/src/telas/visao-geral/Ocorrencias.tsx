import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'

import { consultaLimites } from '@/api/adaptadores/referencia'
import { GrupoDeAlarmes } from '@/componentes/alarmes/LinhaDeAlarme'
import { FormaDoSelo } from '@/componentes/alarmes/SeloDeEstado'
import { EstadoCarregando, EstadoErro, EstadoVazio } from '@/componentes/instrumento/Estados'
import { Modulo, Painel } from '@/componentes/instrumento/Modulo'
import {
  agruparAlarmes,
  haQuantoTempo,
  naOrdemDaLista,
  ultimaVoltaAoNormal,
  type Aba,
  type EstadoDoSelo,
} from '@/dominio/ocorrencia'
import { useAgora } from '@/estado/relogio'
import { useAcoesDeAlarme } from '@/hooks/useAcoesDeAlarme'
import type { ListasDeOcorrencias } from '@/hooks/useListasDeOcorrencias'
import { useOrdensDosAlarmes } from '@/hooks/useVinculos'
import { cn } from '@/lib/utils'

/** Quantos acontecimentos a visão geral mostra; o resto fica na tela de alarmes. */
const MAXIMO_NA_VISAO_GERAL = 5

type Item = {
  rotulo: string
  detalhe: string
  valor: number | null
  aba: Aba
  /** Forma e cor só quando há desvio para mostrar. */
  estado: EstadoDoSelo | null
}

const COR: Partial<Record<EstadoDoSelo, string>> = {
  alarme: 'text-alarme-texto',
  atencao: 'text-atencao-texto',
}

/**
 * Faixa de resumo: alarmes ativos, aguardando reconhecimento, OS abertas e máquinas fora do normal (com
 * alarme de máquina ativo). Cada número leva à aba certa da tela de alarmes. Os números são os totais da
 * API; a cor só aparece quando há alarme ou atenção ativos.
 */
export function FaixaDeResumo({ listas }: { listas: ListasDeOcorrencias }) {
  const { alarmes, ordens, alarmesProntos, ordensProntas } = listas
  const ativos = [...alarmes.ativo_nao_reconhecido.itens, ...alarmes.ativo_reconhecido.itens]
  const pior: EstadoDoSelo | null = ativos.some((a) => a.nivel === 'alarme' && a.tipo === 'maquina')
    ? 'alarme'
    : ativos.length > 0
      ? 'atencao'
      : null
  const foraDoNormal = new Set(
    [...ativos, ...alarmes.suprimido.itens.filter((a) => !a.normalizado_em)]
      .filter((a) => a.tipo === 'maquina')
      .map((a) => a.maquina_id),
  ).size
  const itens: Item[] = [
    {
      rotulo: 'Alarmes ativos',
      detalhe: 'fora do normal agora',
      valor: alarmesProntos
        ? alarmes.ativo_nao_reconhecido.total + alarmes.ativo_reconhecido.total
        : null,
      aba: 'ativos',
      estado: pior,
    },
    {
      rotulo: 'Aguardando reconhecimento',
      detalhe: 'ninguém disse "eu vi"',
      valor: alarmesProntos
        ? alarmes.ativo_nao_reconhecido.total + alarmes.normalizado_nao_reconhecido.total
        : null,
      aba: 'reconhecer',
      estado: null,
    },
    {
      rotulo: 'OS abertas',
      detalhe: 'abertas ou assumidas',
      valor: ordensProntas ? ordens.aberta.total + ordens.em_andamento.total : null,
      aba: 'os',
      estado: null,
    },
    {
      rotulo: 'Máquinas fora do normal',
      detalhe: 'com alarme de máquina ativo',
      valor: alarmesProntos ? foraDoNormal : null,
      aba: 'ativos',
      estado: foraDoNormal > 0 ? pior : null,
    },
  ]
  return (
    <nav aria-label="Resumo das ocorrências">
      <ul className="grid gap-px border border-linha bg-linha sm:grid-cols-2 xl:grid-cols-4">
        {itens.map((item) => (
          <li key={item.rotulo} className="flex bg-modulo">
            <Link
              to="/alarmes"
              search={{ aba: item.aba }}
              data-testid={`resumo-${item.rotulo}`}
              aria-label={`${item.valor ?? 'carregando'} ${item.rotulo.toLowerCase()}: abrir na tela de alarmes`}
              className="flex min-h-24 flex-1 flex-col justify-between gap-1 px-4 py-3 [@media(hover:hover)_and_(pointer:fine)]:hover:bg-rebaixo"
            >
              <span className="rotulo">{item.rotulo}</span>
              <span className="flex items-center gap-2">
                {item.estado && item.valor ? (
                  <FormaDoSelo estado={item.estado} className={cn('size-5', COR[item.estado])} />
                ) : null}
                <span
                  className={cn(
                    'valor text-32 font-semibold',
                    item.estado && item.valor ? COR[item.estado] : 'text-texto',
                  )}
                >
                  {item.valor ?? '—'}
                </span>
              </span>
              <span className="text-detalhe text-apoio">{item.detalhe}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}

/**
 * Lista curta das ocorrências ativas logo abaixo das máquinas, com as mesmas linhas da tela de alarmes
 * (reconhecer segurando, ficha da OS). Até cinco acontecimentos; o resto fica a um clique.
 */
export function OcorrenciasAtivas({ listas }: { listas: ListasDeOcorrencias }) {
  const acoes = useAcoesDeAlarme()
  const agoraMs = useAgora(5)
  const limites = useQuery(consultaLimites()).data
  const { alarmes } = listas
  const ativos = [...alarmes.ativo_nao_reconhecido.itens, ...alarmes.ativo_reconhecido.itens].sort(
    naOrdemDaLista,
  )
  const ordens = useOrdensDosAlarmes(
    ativos,
    listas.todasAsOrdens,
    listas.alarmesProntos && listas.ordensProntas,
  )
  const grupos = agruparAlarmes(ativos, limites?.alarme.rajada_min)
  const mostrados = grupos.slice(0, MAXIMO_NA_VISAO_GERAL)
  const ultima = ultimaVoltaAoNormal([
    ...alarmes.normalizado_nao_reconhecido.itens,
    ...alarmes.encerrado.itens,
  ])

  return (
    <Painel>
      <Modulo
        rotulo="Ocorrências ativas"
        semRecuo
        acoes={
          <Link
            to="/alarmes"
            search={{ aba: 'ativos' }}
            className="text-comum text-texto underline underline-offset-4"
          >
            Ver todas na tela de alarmes
          </Link>
        }
      >
        {listas.erro ? (
          <EstadoErro erro={listas.erro} />
        ) : !listas.alarmesProntos ? (
          <EstadoCarregando />
        ) : grupos.length === 0 ? (
          <EstadoVazio titulo="Nenhum alarme ativo.">
            {ultima
              ? `O último voltou ao normal há ${haQuantoTempo(ultima, agoraMs) ?? ''}.`
              : 'Quando um ponto sair do normal por tempo suficiente, ele aparece aqui.'}
          </EstadoVazio>
        ) : (
          <>
            <ul aria-label="Ocorrências ativas">
              {mostrados.map((grupo) => (
                <GrupoDeAlarmes
                  key={grupo.chave}
                  grupo={grupo}
                  ordens={ordens}
                  agoraMs={agoraMs}
                  aoReconhecer={acoes.aoReconhecer}
                  aoSuprimir={acoes.aoSuprimir}
                  aoCancelarSupressao={acoes.aoCancelarSupressao}
                />
              ))}
            </ul>
            {grupos.length > mostrados.length ? (
              <p className="border-t border-linha px-3 py-2 text-comum text-apoio">
                Mais <span className="valor">{grupos.length - mostrados.length}</span> na tela de
                alarmes.
              </p>
            ) : null}
          </>
        )}
      </Modulo>
    </Painel>
  )
}
