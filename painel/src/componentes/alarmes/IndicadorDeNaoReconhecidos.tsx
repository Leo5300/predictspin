import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'

import { consultaAlarmesPorEstado } from '@/api/adaptadores/alarmes'
import type { EstadoDoSelo } from '@/dominio/ocorrencia'
import { useFonte } from '@/estado/preferencias'
import { cn } from '@/lib/utils'

import { FormaDoSelo } from './SeloDeEstado'

const CLASSE: Partial<Record<EstadoDoSelo, string>> = {
  alarme: 'border-alarme bg-alarme text-alarme-sobre',
  atencao: 'border-atencao bg-atencao text-atencao-sobre',
  normalizado: 'border-linha-forte text-texto',
}

/**
 * Indicador fixo na barra do topo enquanto houver alarme esperando reconhecimento (ISA-18.2: o aviso pode
 * fechar, a pendência continua anunciada). A cor é a do pior que ainda está ativo; se tudo já voltou ao
 * normal, fica cinza. Usa as mesmas consultas do vigia: não pede nada a mais à API.
 */
export function IndicadorDeNaoReconhecidos({ className }: { className?: string }) {
  const simulado = useFonte() === 'simulado'
  const ativos = useQuery(consultaAlarmesPorEstado(simulado, 'ativo_nao_reconhecido'))
  const normalizados = useQuery(consultaAlarmesPorEstado(simulado, 'normalizado_nao_reconhecido'))
  const total = (ativos.data?.total_elementos ?? 0) + (normalizados.data?.total_elementos ?? 0)
  if (total === 0) return null
  const lista = ativos.data?.conteudo ?? []
  const pior: EstadoDoSelo = lista.some((a) => a.nivel === 'alarme' && a.tipo === 'maquina')
    ? 'alarme'
    : lista.length > 0
      ? 'atencao'
      : 'normalizado'
  return (
    <Link
      to="/alarmes"
      search={{ aba: 'reconhecer' }}
      data-testid="indicador-nao-reconhecidos"
      data-pior={pior}
      className={cn(
        'inline-flex min-h-8 w-fit items-center gap-2 border px-2.5 text-comum font-semibold whitespace-nowrap pointer-coarse:min-h-11 max-md:min-h-11',
        CLASSE[pior],
        className,
      )}
    >
      <FormaDoSelo estado={pior} />
      <span>
        <span className="valor">{total}</span>{' '}
        {total === 1 ? 'alarme não reconhecido' : 'alarmes não reconhecidos'}
      </span>
    </Link>
  )
}
