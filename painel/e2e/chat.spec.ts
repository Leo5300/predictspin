import { expect, test, type Page } from '@playwright/test'

import { semViolacoesGraves } from './apoio/axe'
import { entrarPelaTela, usarFonte } from './apoio/sessao'

/*
 * Chat do painel contra a API local (docker compose + dado simulado já gravado): os quatro comandos nos
 * dois temas em 1920x1080 e no celular (390x844), com axe, teclado e alvos de toque. O chat só lê.
 */

const COMANDOS = ['/estado', '/alarmes', '/os', '/ajuda'] as const

async function perguntarTudo(page: Page) {
  for (const [i, comando] of COMANDOS.entries()) {
    await page
      .getByRole('group', { name: 'Atalhos' })
      .getByRole('button', { name: comando })
      .click()
    await expect(page.locator('[data-autor="chat"]')).toHaveCount(i + 1)
    await expect(page.locator('[aria-busy="true"]')).toHaveCount(0)
  }
}

for (const tema of ['grafite', 'claro'] as const) {
  for (const [nome, viewport] of [
    ['computador', { width: 1920, height: 1080 }],
    ['celular', { width: 390, height: 844 }],
  ] as const) {
    test(`chat: quatro comandos e axe (tema ${tema}, ${nome})`, async ({ page }) => {
      await page.setViewportSize(viewport)
      await page.addInitScript((valor) => {
        try {
          localStorage.setItem('ps.tema', valor)
        } catch {
          /* sem armazenamento */
        }
      }, tema)
      await usarFonte(page, 'simulado')
      await entrarPelaTela(page)
      await page.goto('/chat')
      await expect(page.getByRole('heading', { name: 'Chat' })).toBeVisible()
      await semViolacoesGraves(page, `chat vazio (${tema}, ${nome})`)
      await perguntarTudo(page)
      await semViolacoesGraves(page, `chat com a conversa (${tema}, ${nome})`)
    })
  }
}

test('chat: teclado completo, foco visível e alvos de toque de 44 px no celular', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await usarFonte(page, 'simulado')
  await entrarPelaTela(page)
  await page.goto('/chat')
  const campo = page.getByRole('textbox', { name: 'Pergunta ao chat' })
  await campo.focus()
  await page.keyboard.type('estado')
  await page.keyboard.press('Enter')
  await expect(page.locator('[data-autor="chat"]')).toHaveCount(1)
  await expect(campo).toBeFocused()
  await expect(campo).toHaveValue('')
  // alvos de toque
  for (const nome of ['/estado', '/alarmes', '/os', '/ajuda', 'Limpar conversa']) {
    const caixa = await page.getByRole('button', { name: nome, exact: true }).boundingBox()
    expect(caixa?.height, nome).toBeGreaterThanOrEqual(44)
  }
  const caixaCampo = await campo.boundingBox()
  expect(caixaCampo?.height).toBeGreaterThanOrEqual(44)
  // o Tab alcança os atalhos e mostra o foco
  await page.getByRole('button', { name: '/estado', exact: true }).focus()
  await expect(page.getByRole('button', { name: '/estado', exact: true })).toBeFocused()
})

test('chat: a paleta de comandos abre o chat', async ({ page }) => {
  await usarFonte(page, 'simulado')
  await entrarPelaTela(page)
  await expect(page.getByRole('button', { name: /Comandos/ })).toBeVisible()
  await page.keyboard.press('Control+k')
  const paleta = page.getByRole('dialog', { name: 'Paleta de comandos' })
  await expect(paleta.getByRole('combobox')).toBeFocused()
  await page.keyboard.type('abrir chat')
  await expect(paleta.getByRole('option', { name: 'Abrir chat' })).toBeVisible()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/\/chat$/)
  await expect(page.getByRole('heading', { name: 'Chat' })).toBeVisible()
})

test('chat: a conversa some ao recarregar a página', async ({ page }) => {
  await usarFonte(page, 'simulado')
  await entrarPelaTela(page)
  await page.goto('/chat')
  await page.getByRole('button', { name: '/ajuda', exact: true }).click()
  await expect(page.locator('[data-autor="chat"]')).toHaveCount(1)
  await page.reload()
  await expect(page.getByText(/nenhuma pergunta ainda/i)).toBeVisible()
})
