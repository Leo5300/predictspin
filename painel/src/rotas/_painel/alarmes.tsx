import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'

import { ABAS } from '@/dominio/ocorrencia'
import { TelaAlarmes } from '@/telas/alarmes/TelaAlarmes'
import { ExigePapel } from '@/telas/apoio/TelasDeApoio'

const busca = z.object({
  /** A aba aberta: a visão geral e o aviso de alarme levam direto à aba certa. */
  aba: z.enum(ABAS).default('ativos').catch('ativos'),
})

export const Route = createFileRoute('/_painel/alarmes')({
  validateSearch: busca,
  component: RotaAlarmes,
})

function RotaAlarmes() {
  const { aba } = Route.useSearch()
  const navegar = Route.useNavigate()
  return (
    <ExigePapel area="alarmes">
      <TelaAlarmes
        aba={aba}
        aoTrocarAba={(nova) => void navegar({ search: { aba: nova }, replace: true })}
      />
    </ExigePapel>
  )
}
