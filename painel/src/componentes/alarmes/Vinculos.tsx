import { Link } from '@tanstack/react-router'

import type { Alarme, OrdemServico } from '@/api/adaptadores/alarmes'
import { ROTULO_MEDIDA } from '@/dominio/modelos'
import { ROTULO_DO_SELO, seloDaOs, seloDoAlarme, type EstadoDoSelo } from '@/dominio/ocorrencia'
import { cn } from '@/lib/utils'

import { FormaDoSelo } from './SeloDeEstado'

/** Ficha clicável que liga as duas metades da ocorrência. */
const CLASSE_DA_FICHA = cn(
  'relative z-[1] inline-flex min-h-8 max-w-full flex-wrap items-center gap-x-2 border border-linha-forte px-2',
  'text-comum text-texto underline-offset-4 pointer-coarse:min-h-11 max-md:min-h-11',
  '[@media(hover:hover)_and_(pointer:fine)]:hover:bg-realce',
)

/** Cor na forma só quando o estado é desvio de agora; a ficha em si é neutra. */
function corDaForma(estado: EstadoDoSelo): string {
  if (estado === 'alarme') return 'text-alarme'
  if (estado === 'atencao' || estado === 'instrumento') return 'text-atencao-texto'
  return 'text-apoio'
}

/** Do alarme para a OS: número e estado dela. Sem os dados ainda, só o caminho até ela. */
export function LigacaoComOs({
  ordemId,
  ordem,
  className,
}: {
  ordemId: number
  ordem?: OrdemServico
  className?: string
}) {
  const estado = ordem ? seloDaOs(ordem) : null
  return (
    <Link
      to="/ordens/$osId"
      params={{ osId: String(ordemId) }}
      data-ligacao="os"
      data-os={ordemId}
      aria-label={
        ordem && estado
          ? `Ordem de serviço ${ordem.numero}, ${ROTULO_DO_SELO[estado].toLowerCase()}`
          : 'Ordem de serviço deste alarme'
      }
      className={cn(CLASSE_DA_FICHA, className)}
    >
      <FormaDoSelo estado={estado ?? 'aberta'} className="text-apoio" />
      {ordem && estado ? (
        <>
          <span className="valor text-chave font-semibold">{ordem.numero}</span>
          <span className="font-semibold tracking-[0.04em]">{ROTULO_DO_SELO[estado]}</span>
        </>
      ) : (
        <span className="font-semibold">ordem de serviço</span>
      )}
    </Link>
  )
}

/** Da OS para o alarme de origem: ponto, medida e o estado do alarme agora. */
export function LigacaoComAlarme({
  alarmeId,
  alarme,
  className,
}: {
  alarmeId: number
  alarme?: Alarme
  className?: string
}) {
  const estado = alarme ? seloDoAlarme(alarme) : null
  const medida = alarme
    ? alarme.tipo === 'instrumento'
      ? 'sensor'
      : (ROTULO_MEDIDA[alarme.metrica] ?? alarme.metrica)
    : null
  return (
    <Link
      to="/alarmes/$alertaId"
      params={{ alertaId: String(alarmeId) }}
      data-ligacao="alarme"
      data-alarme={alarmeId}
      aria-label={
        alarme && estado
          ? `Alarme ${alarmeId} de origem: ponto ${alarme.ponto}, ${medida}, ${ROTULO_DO_SELO[estado].toLowerCase()}`
          : `Alarme ${alarmeId} de origem`
      }
      className={cn(CLASSE_DA_FICHA, className)}
    >
      <FormaDoSelo estado={estado ?? 'encerrado'} className={corDaForma(estado ?? 'encerrado')} />
      <span className="font-semibold">
        alarme <span className="valor">{alarmeId}</span>
      </span>
      {alarme && estado ? (
        <>
          <span>
            ponto <span className="valor font-semibold">{alarme.ponto}</span> · {medida}
          </span>
          <span className="font-semibold tracking-[0.04em]">{ROTULO_DO_SELO[estado]}</span>
        </>
      ) : null}
    </Link>
  )
}
