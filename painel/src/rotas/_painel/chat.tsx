import { createFileRoute } from '@tanstack/react-router'

import { ExigePapel } from '@/telas/apoio/TelasDeApoio'
import { TelaChat } from '@/telas/chat/TelaChat'

export const Route = createFileRoute('/_painel/chat')({
  component: () => (
    <ExigePapel area="chat">
      <TelaChat />
    </ExigePapel>
  ),
})
