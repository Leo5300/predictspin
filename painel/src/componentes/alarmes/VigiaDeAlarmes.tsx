import { useQuery } from '@tanstack/react-query'
import { useRouter } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'

import { consultaAlarmesPorEstado, consultaOrdem, type Alarme } from '@/api/adaptadores/alarmes'
import { INTERVALO_DE_CONSULTA_MS } from '@/api/consultas'
import {
  FILA_VAZIA,
  navegar,
  processarLeva,
  vigiaInicial,
  type EstadoDoVigia,
} from '@/dominio/aviso'
import { fraseCurta, nivelDoSelo, ROTULO_DO_SELO } from '@/dominio/ocorrencia'
import { useAvisoDuracaoS, useFonte } from '@/estado/preferencias'

import { AvisoDeAlarme } from './AvisoDeAlarme'

/** O texto lido pelo leitor de tela quando chega aviso, sem tirar o foco de onde está. */
function anuncio(alarmes: readonly Alarme[], total: number): string {
  const primeiro = alarmes[0]
  if (!primeiro) return ''
  const mais = total > 1 ? ` ${total} avisos na fila.` : ''
  const palavra = primeiro.tipo === 'instrumento' ? 'Alerta de instrumento' : 'Alarme'
  return `${palavra} novo: ${primeiro.maquina}, ponto ${primeiro.ponto}. ${fraseCurta(primeiro)}.${mais} Pressione Tab para ir ao aviso ou Esc para fechar.`
}

/**
 * Vigia de alarmes novos, montado uma vez na casca do painel, para o aviso aparecer em qualquer tela.
 * Consulta os não reconhecidos a cada 5 s (as telas que assinam os eventos ao vivo refazem essa consulta
 * na hora; nas outras vale a consulta periódica, sem abrir mais conexões de eventos). Não reconhece, não
 * cria e não muda nada.
 */
export function VigiaDeAlarmes() {
  const simulado = useFonte() === 'simulado'
  const duracaoS = useAvisoDuracaoS()
  const roteador = useRouter()
  const ativos = useQuery({
    ...consultaAlarmesPorEstado(simulado, 'ativo_nao_reconhecido'),
    refetchInterval: INTERVALO_DE_CONSULTA_MS,
  })
  const normalizados = useQuery({
    ...consultaAlarmesPorEstado(simulado, 'normalizado_nao_reconhecido'),
    refetchInterval: 2 * INTERVALO_DE_CONSULTA_MS,
  })

  const [estado, setEstado] = useState<EstadoDoVigia>(() => vigiaInicial(simulado))
  const prontos = ativos.data !== undefined && normalizados.data !== undefined
  const versao = prontos
    ? `${String(simulado)}|${ativos.dataUpdatedAt}|${normalizados.dataUpdatedAt}`
    : null
  const naoReconhecidos = prontos ? [...ativos.data.conteudo, ...normalizados.data.conteudo] : []
  // dados novos: o estado é ajustado já neste desenho (sem efeito que desenha duas vezes)
  if (versao !== null && versao !== estado.processado) {
    setEstado(processarLeva(estado, simulado, versao, naoReconhecidos))
  } else if (estado.simulado !== simulado) {
    // trocou a fonte antes de os dados chegarem: nada da outra fonte fica na tela
    setEstado(vigiaInicial(simulado))
  }

  const { discretos } = estado
  // a leva só troca de objeto quando chega aviso novo, então cada aviso discreto aparece uma vez
  useEffect(() => {
    for (const a of discretos.alarmes) {
      const palavra =
        ROTULO_DO_SELO[a.tipo === 'instrumento' ? 'instrumento' : nivelDoSelo(a.nivel)]
      const simulado = a.simulado ? ' · SIM' : ''
      toast(`${palavra} · ${a.maquina} · ponto ${a.ponto}${simulado}`, {
        id: `aviso-${a.id}`,
        description: a.durante_ensaio_de_condicao
          ? `${fraseCurta(a)} · durante ensaio de condição`
          : fraseCurta(a),
        duration: 8000,
        action: {
          label: 'Ver',
          onClick: () =>
            void roteador.navigate({
              to: '/alarmes/$alertaId',
              params: { alertaId: String(a.id) },
            }),
        },
      })
    }
  }, [discretos, roteador])

  const idNaTela = estado.fila.ids[estado.fila.atual]
  const naTela = naoReconhecidos.find((a) => a.id === idNaTela)
  const ordemId = naTela?.ordem_servico_id ?? null
  const ordem = useQuery({ ...consultaOrdem(ordemId ?? 0), enabled: ordemId !== null })

  const fechar = () => setEstado((e) => ({ ...e, fila: FILA_VAZIA, anunciados: [] }))

  return (
    <>
      <div
        className="sr-only"
        aria-live="assertive"
        aria-atomic="true"
        data-testid="anuncio-alarme"
      >
        {estado.fila.ids.length > 0 ? anuncio(estado.anunciados, estado.fila.ids.length) : ''}
      </div>
      {naTela ? (
        <AvisoDeAlarme
          alarme={naTela}
          ordem={ordemId !== null ? ordem.data : undefined}
          posicao={estado.fila.atual + 1}
          total={estado.fila.ids.length}
          duracaoS={duracaoS}
          rodada={estado.rodada}
          aoVerAlarme={() => {
            fechar()
            void roteador.navigate({
              to: '/alarmes/$alertaId',
              params: { alertaId: String(naTela.id) },
            })
          }}
          aoVerOs={
            ordemId !== null
              ? () => {
                  fechar()
                  void roteador.navigate({ to: '/ordens/$osId', params: { osId: String(ordemId) } })
                }
              : undefined
          }
          aoFechar={fechar}
          aoAnterior={() => setEstado((e) => ({ ...e, fila: navegar(e.fila, -1) }))}
          aoProximo={() => setEstado((e) => ({ ...e, fila: navegar(e.fila, 1) }))}
        />
      ) : null}
    </>
  )
}
