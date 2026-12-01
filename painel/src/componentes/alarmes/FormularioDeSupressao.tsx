import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'

import { consultaLimites } from '@/api/adaptadores/referencia'
import { Button } from '@/componentes/ui/button'
import { formatarMinutos } from '@/dominio/formato'
import { cn } from '@/lib/utils'

/**
 * Supressão inline (sem modal): motivo e prazo obrigatórios. Os prazos vêm da API
 * (ps.alarme.supressao-opcoes-min na rota de limites); enquanto ela não responde, o seletor fica vazio
 * e o botão desabilitado.
 */
export function FormularioDeSupressao({
  aoSuprimir,
  aoCancelar,
  className,
}: {
  aoSuprimir: (motivo: string, minutos: number) => void
  aoCancelar: () => void
  className?: string
}) {
  const limites = useQuery(consultaLimites())
  const prazos = limites.data?.alarme.supressao_opcoes_min ?? []
  const [motivo, setMotivo] = useState('')
  const [escolhido, setMinutos] = useState<number | null>(null)
  // padrão: 1 h se estiver entre as opções, senão a primeira
  const minutos = escolhido ?? (prazos.includes(60) ? 60 : (prazos[0] ?? null))
  return (
    <form
      className={cn(
        'flex flex-wrap items-end gap-2 border border-linha-forte bg-rebaixo p-3',
        className,
      )}
      onSubmit={(e) => {
        e.preventDefault()
        if (motivo.trim() && minutos !== null) aoSuprimir(motivo.trim(), minutos)
      }}
    >
      <label className="flex min-w-48 flex-1 flex-col gap-1 text-comum">
        <span className="rotulo">Motivo</span>
        <input
          required
          maxLength={500}
          value={motivo}
          onChange={(e) => setMotivo(e.target.value)}
          className="h-10 border border-linha-forte bg-modulo px-2 text-comum text-texto"
          placeholder="por que silenciar"
        />
      </label>
      <label className="flex flex-col gap-1 text-comum">
        <span className="rotulo">Prazo</span>
        <select
          value={minutos ?? ''}
          onChange={(e) => setMinutos(Number(e.target.value))}
          className="h-10 border border-linha-forte bg-modulo px-2 text-comum text-texto"
        >
          {prazos.map((p) => (
            <option key={p} value={p}>
              {formatarMinutos(p)}
            </option>
          ))}
        </select>
      </label>
      <Button type="submit" size="acao" disabled={!motivo.trim() || minutos === null}>
        Suprimir
      </Button>
      <Button type="button" size="acao" variant="outline" onClick={aoCancelar}>
        Cancelar
      </Button>
    </form>
  )
}
