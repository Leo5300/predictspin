import type { ReactNode } from 'react'

import type { Maquina } from '@/api/tipos'
import { Button } from '@/componentes/ui/button'
import { ToggleGroup, ToggleGroupItem } from '@/componentes/ui/toggle-group'
import {
  PERIODOS_DE_FILTRO,
  SEM_FILTROS,
  temFiltro,
  type Filtros,
  type PeriodoDeFiltro,
} from '@/dominio/ocorrencia'

const SELECAO = 'h-10 min-w-36 border border-linha-forte bg-modulo px-2 text-comum text-texto'

function Campo({ rotulo, children }: { rotulo: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1">
      <span className="rotulo">{rotulo}</span>
      {children}
    </label>
  )
}

/** Filtros numa barra só: prioridade, ponto, máquina e período, com "limpar filtros". */
export function BarraDeFiltros({
  filtros,
  aoMudar,
  maquinas,
  pontos,
}: {
  filtros: Filtros
  aoMudar: (filtros: Filtros) => void
  maquinas: readonly Maquina[]
  pontos: readonly string[]
}) {
  return (
    <div
      role="group"
      aria-label="Filtros"
      className="flex flex-wrap items-end gap-x-4 gap-y-2 border-b border-linha px-3 py-2.5"
    >
      <div className="flex flex-col gap-1">
        <span className="rotulo" aria-hidden="true">
          Prioridade
        </span>
        <ToggleGroup
          aria-label="Prioridade"
          value={[filtros.prioridade]}
          onValueChange={(v) =>
            v[0] && aoMudar({ ...filtros, prioridade: v[0] as Filtros['prioridade'] })
          }
        >
          <ToggleGroupItem value="todas" size="acao">
            Todas
          </ToggleGroupItem>
          <ToggleGroupItem value="alta" size="acao">
            Alta
          </ToggleGroupItem>
          <ToggleGroupItem value="baixa" size="acao">
            Baixa
          </ToggleGroupItem>
        </ToggleGroup>
      </div>
      <Campo rotulo="Ponto">
        <select
          value={filtros.ponto}
          onChange={(e) => aoMudar({ ...filtros, ponto: e.target.value })}
          className={SELECAO}
        >
          <option value="todos">todos</option>
          {pontos.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>
      </Campo>
      <Campo rotulo="Máquina">
        <select
          value={filtros.maquinaId ?? ''}
          onChange={(e) =>
            aoMudar({
              ...filtros,
              maquinaId: e.target.value ? Number(e.target.value) : null,
              ponto: 'todos',
            })
          }
          className={SELECAO}
        >
          <option value="">todas</option>
          {maquinas.map((m) => (
            <option key={m.id} value={m.id}>
              {m.codigo}
            </option>
          ))}
        </select>
      </Campo>
      <Campo rotulo="Período">
        <select
          value={filtros.periodo}
          onChange={(e) => aoMudar({ ...filtros, periodo: e.target.value as PeriodoDeFiltro })}
          className={SELECAO}
        >
          {PERIODOS_DE_FILTRO.map((p) => (
            <option key={p.chave} value={p.chave}>
              {p.rotulo}
            </option>
          ))}
        </select>
      </Campo>
      {temFiltro(filtros) ? (
        <Button size="acao" variant="ghost" onClick={() => aoMudar(SEM_FILTROS)}>
          Limpar filtros
        </Button>
      ) : null}
    </div>
  )
}
