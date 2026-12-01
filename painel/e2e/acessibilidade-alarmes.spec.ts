import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

import { URL_API } from './apoio/ambiente'
import { abrirDetalhesTecnicos, alarmesCarregados } from './apoio/ocorrencias'
import { entrarPelaTela, usarFonte } from './apoio/sessao'

/*
 * axe (WCAG 2.1 AA, inclui contraste) nas telas novas e alteradas pela regra de alarme, nos dois
 * temas, uma tela por teste. Zero violações sérias ou críticas. Com dado simulado já gravado (não liga
 * simulador: o estado de atenção/alarme, se houver, é o que estiver no banco local).
 */

async function semViolacoesGraves(page: Page, tela: string) {
  await page
    .waitForFunction(
      () =>
        document
          .getAnimations()
          .every(
            (a) =>
              a.playState !== 'running' || a.effect?.getComputedTiming().iterations === Infinity,
          ),
      undefined,
      { timeout: 5_000 },
    )
    .catch(() => undefined)
  const resultado = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze()
  const graves = resultado.violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map(
      (v) =>
        `${tela}: ${v.id} (${v.nodes.length}) ${v.nodes
          .map((n) => n.target.join(' '))
          .slice(0, 3)
          .join(' | ')}`,
    )
  expect(graves).toEqual([])
}

const TELAS: { nome: string; rota: string; pronta: (page: Page) => Promise<void> }[] = [
  {
    nome: 'visão geral',
    rota: '/',
    pronta: (page) => expect(page.getByRole('table', { name: 'Máquinas' })).toBeVisible(),
  },
  {
    nome: 'máquina',
    rota: '/maquinas/1',
    pronta: (page) => expect(page.getByText('Desvio do RMS').first()).toBeVisible(),
  },
  {
    nome: 'alarmes',
    rota: '/alarmes',
    pronta: (page) => expect(alarmesCarregados(page)).toBeVisible(),
  },
  {
    nome: 'alarmes, aguardando reconhecimento',
    rota: '/alarmes?aba=reconhecer',
    pronta: (page) =>
      expect(
        page
          .getByRole('list', { name: 'Lista de alarmes' })
          .or(page.getByText('Nada esperando reconhecimento.')),
      ).toBeVisible(),
  },
  {
    nome: 'alarmes, OS abertas',
    rota: '/alarmes?aba=os',
    pronta: (page) =>
      expect(
        page
          .getByRole('list', { name: 'Lista de ordens de serviço' })
          .or(page.getByText('Nenhuma OS aberta.')),
      ).toBeVisible(),
  },
  {
    nome: 'alarmes, histórico',
    rota: '/alarmes?aba=historico',
    pronta: (page) =>
      expect(
        page
          .getByRole('region', { name: 'Alarmes encerrados' })
          .or(page.getByText('Nada no histórico.')),
      ).toBeVisible(),
  },
  {
    nome: 'diagnóstico',
    rota: '/diagnostico',
    pronta: (page) => expect(page.getByRole('region', { name: 'Limites em uso' })).toBeVisible(),
  },
  {
    nome: 'coleta',
    rota: '/coleta',
    pronta: (page) =>
      expect(
        page.getByRole('table', { name: 'Cobertura da referência por marcha e etapa' }),
      ).toBeVisible(),
  },
]

type Pagina = { conteudo: Record<string, unknown>[] }

/**
 * O aviso de alarme novo, aberto: a lista de não reconhecidos passa a trazer um alarme a mais (cópia de
 * um alarme simulado do banco local, com outro id) a partir da segunda consulta. Só a resposta é trocada
 * no caminho; nada é gravado.
 */
async function abrirAvisoDeAlarme(page: Page) {
  let consultas = 0
  await page.route(
    (url) =>
      url.href.startsWith(`${URL_API}/api/v1/alertas?`) &&
      url.searchParams.get('estado') === 'ativo_nao_reconhecido' &&
      url.searchParams.get('simulado') === 'true',
    async (rota) => {
      const resposta = await rota.fetch()
      const pagina = (await resposta.json()) as Pagina
      consultas += 1
      const base = pagina.conteudo[0]
      if (consultas > 1 && base) {
        pagina.conteudo.unshift({
          ...base,
          id: Number(base.id) + 100_000,
          nivel: 'alarme',
          tipo: 'maquina',
          durante_ensaio_de_condicao: false,
        })
      }
      await rota.fulfill({ response: resposta, json: pagina })
    },
  )
}

for (const tema of ['grafite', 'claro'] as const) {
  test(`axe: aviso de alarme novo aberto (tema ${tema})`, async ({ page }) => {
    await page.addInitScript((valor) => {
      try {
        localStorage.setItem('ps.tema', valor)
      } catch {
        /* sem armazenamento */
      }
    }, tema)
    await usarFonte(page, 'simulado')
    await entrarPelaTela(page)
    await abrirAvisoDeAlarme(page)
    await page.goto('/diagnostico')
    const aviso = page.getByRole('alertdialog')
    test.skip(
      !(await aviso
        .waitFor({ timeout: 20_000 })
        .then(() => true)
        .catch(() => false)),
      'sem alarme simulado ativo e não reconhecido no banco local para copiar',
    )
    await semViolacoesGraves(page, 'aviso de alarme novo')
  })

  test(`axe: detalhe do alarme com os detalhes técnicos abertos (tema ${tema})`, async ({
    page,
  }) => {
    await page.addInitScript((valor) => {
      try {
        localStorage.setItem('ps.tema', valor)
      } catch {
        /* sem armazenamento */
      }
    }, tema)
    await usarFonte(page, 'simulado')
    await entrarPelaTela(page)
    await page.goto('/alarmes')
    await expect(alarmesCarregados(page)).toBeVisible()
    const primeiro = page.getByTestId('linha-alarme').first()
    test.skip((await primeiro.count()) === 0, 'sem alarme ativo simulado no banco local')
    await page.goto(`/alarmes/${(await primeiro.getAttribute('data-alarme')) ?? ''}`)
    await expect(page.getByRole('region', { name: 'Resumo da ocorrência' })).toBeVisible()
    await abrirDetalhesTecnicos(page)
    await expect(page.getByRole('region', { name: 'Segunda opinião' })).toBeVisible()
    await semViolacoesGraves(page, 'detalhe do alarme')
  })

  for (const tela of TELAS) {
    test(`axe: ${tela.nome} (tema ${tema})`, async ({ page }) => {
      await page.addInitScript((valor) => {
        try {
          localStorage.setItem('ps.tema', valor)
        } catch {
          /* sem armazenamento */
        }
      }, tema)
      await usarFonte(page, 'simulado')
      await entrarPelaTela(page)
      await page.goto(tela.rota)
      await tela.pronta(page)
      await semViolacoesGraves(page, tela.nome)
    })
  }
}
