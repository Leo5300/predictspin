import type { Locator, Page } from '@playwright/test'

/**
 * Apoio das telas de alarmes e OS: o aviso de alarme novo fica por cima do topo de qualquer tela, as abas
 * da lista e os "Detalhes técnicos" recolhidos do detalhe.
 */

/** Fecha o aviso de alarme novo, se estiver na tela (ele cobre o topo da página enquanto está aberto). */
export async function fecharAviso(page: Page) {
  const fechar = page.getByTestId('aviso-alarme').getByRole('button', { name: 'Fechar' })
  if (await fechar.isVisible().catch(() => false)) await fechar.click()
}

/** Abre os "Detalhes técnicos" do detalhe do alarme ou da OS (versões, histórico, segunda opinião). */
export async function abrirDetalhesTecnicos(page: Page) {
  await page.locator('summary', { hasText: 'Detalhes técnicos' }).click()
}

/** Troca de aba na tela de alarmes. */
export async function abrirAba(
  page: Page,
  aba: 'Ativos' | 'Aguardando reconhecimento' | 'OS abertas' | 'Histórico',
) {
  await fecharAviso(page)
  await page.getByRole('tab', { name: new RegExp(`^${aba}`) }).click()
}

/** A aba "Ativos" carregou: a lista ou o vazio. */
export function alarmesCarregados(page: Page): Locator {
  return page
    .getByRole('list', { name: 'Lista de alarmes' })
    .or(page.getByText(/^Nenhum alarme ativo/).first())
}
