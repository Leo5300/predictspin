import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { alarmeDeTeste, ordemDeTeste } from '@/testes/ocorrencias'
import { montarComRotas } from '@/testes/comRotas'

import { LigacaoComAlarme, LigacaoComOs } from './Vinculos'

describe('vínculo entre alarme e ordem de serviço', () => {
  it('no alarme: número e estado da OS, levando à OS', async () => {
    montarComRotas(() => (
      <LigacaoComOs ordemId={25} ordem={ordemDeTeste({ status: 'em_andamento' })} />
    ))
    const link = await screen.findByRole('link', {
      name: 'Ordem de serviço OS-2026-0025, assumida',
    })
    expect(link).toHaveAttribute('href', '/ordens/25')
    expect(link).toHaveTextContent('OS-2026-0025')
    expect(link).toHaveTextContent('ASSUMIDA')
    expect(link.querySelector('svg')).toHaveAttribute('data-forma', 'assumida')
  })

  it('enquanto a OS não carrega, o caminho já existe (sem número inventado)', async () => {
    montarComRotas(() => <LigacaoComOs ordemId={25} />)
    const link = await screen.findByRole('link', { name: 'Ordem de serviço deste alarme' })
    expect(link).toHaveAttribute('href', '/ordens/25')
    expect(link).not.toHaveTextContent('OS-')
  })

  it('na OS: ponto, medida e estado de agora do alarme de origem, levando ao alarme', async () => {
    montarComRotas(() => (
      <LigacaoComAlarme
        alarmeId={63}
        alarme={alarmeDeTeste({ estado: 'normalizado_nao_reconhecido' })}
      />
    ))
    const link = await screen.findByRole('link', {
      name: 'Alarme 63 de origem: ponto B, 2X, normalizado',
    })
    expect(link).toHaveAttribute('href', '/alarmes/63')
    expect(link).toHaveTextContent('ponto B · 2X')
    expect(link).toHaveTextContent('NORMALIZADO')
    // voltou ao normal: a forma não fica colorida
    expect(link.querySelector('svg')?.getAttribute('class')).not.toContain('text-alarme')
  })

  it('alarme de origem ainda ativo tem a forma na cor do nível', async () => {
    montarComRotas(() => <LigacaoComAlarme alarmeId={63} alarme={alarmeDeTeste()} />)
    const link = await screen.findByRole('link', { name: /Alarme 63 de origem/ })
    expect(link.querySelector('svg')?.getAttribute('class')).toContain('text-alarme')
    expect(link).toHaveTextContent('ALARME')
  })
})
