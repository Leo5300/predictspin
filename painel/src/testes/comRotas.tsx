/**
 * Monta um componente dentro de um roteador em memória com as rotas das ocorrências, para os testes
 * conferirem para onde cada link leva (os links do painel são os do roteador de verdade).
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from '@tanstack/react-router'
import { render } from '@testing-library/react'
import type { ReactNode } from 'react'

const CAMINHOS = [
  '/alarmes',
  '/alarmes/$alertaId',
  '/ordens/$osId',
  '/maquinas/$maquinaId',
  '/maquinas/$maquinaId/pontos/$codigo',
] as const

export function montarComRotas(
  elemento: () => ReactNode,
  { caminho = '/', cliente }: { caminho?: string; cliente?: QueryClient } = {},
) {
  const consultas =
    cliente ?? new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } })
  const raiz = createRootRoute({ component: () => <Outlet /> })
  const inicio = createRoute({ getParentRoute: () => raiz, path: '/', component: elemento })
  const outras = CAMINHOS.map((path) =>
    createRoute({ getParentRoute: () => raiz, path, component: elemento }),
  )
  const roteador = createRouter({
    routeTree: raiz.addChildren([inicio, ...outras]),
    history: createMemoryHistory({ initialEntries: [caminho] }),
  })
  const resultado = render(
    <QueryClientProvider client={consultas}>
      {/* o roteador de teste tem as próprias rotas, e não o registro de tipos do painel */}
      <RouterProvider router={roteador as never} />
    </QueryClientProvider>,
  )
  return { ...resultado, roteador, cliente: consultas }
}
