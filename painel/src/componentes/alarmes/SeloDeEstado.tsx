import { ROTULO_DO_SELO, type EstadoDoSelo } from '@/dominio/ocorrencia'
import { cn } from '@/lib/utils'

import { CAMINHOS_DO_SELO } from './formasDoSelo'

/**
 * Cor só no que está em desvio (ISA-101): alarme em vermelho, atenção e instrumento em âmbar. O resto é
 * cinza; os estados de ordem de serviço não são desvio da máquina e ficam neutros.
 */
const CLASSE: Record<EstadoDoSelo, string> = {
  alarme: 'border-alarme bg-alarme text-alarme-sobre',
  atencao: 'border-atencao bg-atencao text-atencao-sobre',
  instrumento: 'border-atencao bg-atencao text-atencao-sobre',
  normalizado: 'border-linha-forte text-apoio',
  suprimido: 'border-dashed border-linha-forte text-apoio',
  encerrado: 'border-linha-forte text-apoio',
  aberta: 'border-texto text-texto',
  assumida: 'border-linha-forte bg-rebaixo text-texto',
  concluida: 'border-linha-forte text-apoio',
  cancelada: 'border-dashed border-linha-forte text-apoio',
}

/** A forma de um estado, no tom do texto em volta (o desenho acompanha sempre um texto). */
export function FormaDoSelo({ estado, className }: { estado: EstadoDoSelo; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      data-forma={estado}
      className={cn('size-3.5 shrink-0 fill-current', className)}
    >
      {CAMINHOS_DO_SELO[estado].map((d) => (
        <path key={d} d={d} fillRule="evenodd" />
      ))}
    </svg>
  )
}

/**
 * Selo de estado único do painel para alarme e ordem de serviço: forma, texto e, só no desvio, cor.
 * Dois tamanhos: na linha (14 px) e no topo do detalhe e do aviso (16 px).
 */
export function SeloDeEstado({
  estado,
  tamanho = 'linha',
  className,
}: {
  estado: EstadoDoSelo
  tamanho?: 'linha' | 'topo'
  className?: string
}) {
  return (
    <span
      data-selo={estado}
      className={cn(
        'inline-flex shrink-0 items-center border font-semibold tracking-[0.04em] whitespace-nowrap',
        tamanho === 'linha' ? 'h-7 gap-1.5 px-2 text-comum' : 'h-10 gap-2 px-3 text-chave',
        CLASSE[estado],
        className,
      )}
    >
      <FormaDoSelo estado={estado} className={tamanho === 'linha' ? 'size-3.5' : 'size-4.5'} />
      {ROTULO_DO_SELO[estado]}
    </span>
  )
}

const FAIXA: Record<EstadoDoSelo, string> = {
  alarme: 'bg-alarme text-alarme-sobre',
  atencao: 'bg-atencao text-atencao-sobre',
  instrumento: 'bg-atencao text-atencao-sobre',
  normalizado: 'bg-rebaixo text-apoio',
  suprimido: 'bg-rebaixo text-apoio',
  encerrado: 'bg-rebaixo text-apoio',
  aberta: 'bg-realce text-texto',
  assumida: 'bg-rebaixo text-texto',
  concluida: 'bg-rebaixo text-apoio',
  cancelada: 'bg-rebaixo text-apoio',
}

/**
 * Faixa de estado à esquerda da ocorrência: coluna com a forma sobre a cor do estado (cinza quando não
 * há desvio). Não é enfeite: é o mesmo código do selo, para varrer a lista com os olhos. Alarme ainda
 * não reconhecido pisca devagar só a forma (ISA-18.2); com movimento reduzido, um anel parado no lugar.
 * É decorativa para leitor de tela: o selo ao lado diz o estado em texto.
 */
export function FaixaDeEstado({
  estado,
  piscando = false,
  className,
}: {
  estado: EstadoDoSelo
  piscando?: boolean
  className?: string
}) {
  return (
    <span
      aria-hidden="true"
      data-faixa={estado}
      data-piscando={piscando || undefined}
      className={cn(
        'flex w-11 shrink-0 justify-center self-stretch pt-3.5',
        FAIXA[estado],
        className,
      )}
    >
      <span className="relative inline-flex size-7 items-center justify-center">
        {piscando ? (
          <span className="absolute inset-0 hidden rounded-full border-2 border-current motion-reduce:block" />
        ) : null}
        <FormaDoSelo
          estado={estado}
          className={cn(
            'size-4.5',
            piscando && 'motion-safe:animate-[piscar-lento_2s_linear_infinite]',
          )}
        />
      </span>
    </span>
  )
}
