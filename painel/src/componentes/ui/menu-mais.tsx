import { Menu } from '@base-ui/react/menu'
import { ChevronDown } from 'lucide-react'
import type { ReactElement, ReactNode } from 'react'

import { Button } from '@/componentes/ui/button'
import { cn } from '@/lib/utils'

const CLASSE_DO_ITEM =
  'flex min-h-11 cursor-default items-center gap-2 px-3 text-comum text-texto outline-none select-none data-highlighted:bg-realce'

/** Uma ação do menu: um botão ({@code aoEscolher}) ou um link do roteador ({@code link}). */
export type ItemDoMenu =
  | { rotulo: ReactNode; aoEscolher: () => void; link?: never }
  | { rotulo: ReactNode; link: ReactElement<Record<string, unknown>>; aoEscolher?: never }

/**
 * "Mais": as ações secundárias de um item, para que só a ação primária fique em destaque. Menu do Base UI
 * (setas, Esc e retorno do foco ao botão). Sem itens, não desenha nada.
 */
export function MenuMais({
  itens,
  descricao,
  className,
}: {
  itens: readonly ItemDoMenu[]
  /** Completa o nome acessível do botão: "Mais ações do alarme 63". */
  descricao: string
  className?: string
}) {
  if (itens.length === 0) return null
  return (
    <Menu.Root>
      <Menu.Trigger
        render={<Button size="acao" variant="outline" className={cn('font-medium', className)} />}
        aria-label={`Mais ações ${descricao}`}
      >
        Mais
        <ChevronDown aria-hidden="true" strokeWidth={1.75} />
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner sideOffset={4} align="end" collisionPadding={12} className="z-50">
          <Menu.Popup
            className={cn(
              'min-w-56 origin-[var(--transform-origin)] border border-linha-forte bg-modulo py-1',
              'transition-[transform,opacity] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)]',
              'data-[starting-style]:scale-[0.97] data-[starting-style]:opacity-0',
              'data-[ending-style]:opacity-0 data-[ending-style]:duration-100',
            )}
          >
            {itens.map((item, i) =>
              item.link ? (
                <Menu.LinkItem key={i} render={item.link} closeOnClick className={CLASSE_DO_ITEM}>
                  {item.rotulo}
                </Menu.LinkItem>
              ) : (
                <Menu.Item key={i} onClick={item.aoEscolher} className={CLASSE_DO_ITEM}>
                  {item.rotulo}
                </Menu.Item>
              ),
            )}
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  )
}
