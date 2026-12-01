import { describe, expect, it } from 'vitest'

import { alarmeDeTeste } from '@/testes/ocorrencias'

import {
  enfileirar,
  FILA_VAZIA,
  navegar,
  observar,
  processarLeva,
  retirar,
  tipoDeAviso,
  vigiaInicial,
} from './aviso'

const ids = (lista: { id: number }[]) => lista.map((a) => a.id)

describe('o que abre o aviso (mesmo critério do push da API)', () => {
  it('alarme e instrumento abrem; atenção é discreto; o resto não avisa', () => {
    expect(tipoDeAviso(alarmeDeTeste())).toBe('modal')
    expect(tipoDeAviso(alarmeDeTeste({ tipo: 'instrumento', nivel: 'atencao' }))).toBe('modal')
    expect(tipoDeAviso(alarmeDeTeste({ nivel: 'atencao' }))).toBe('discreto')
    // alarme que já voltou ao normal sem ninguém ver continua pedindo atenção
    expect(tipoDeAviso(alarmeDeTeste({ estado: 'normalizado_nao_reconhecido' }))).toBe('modal')
    for (const estado of ['ativo_reconhecido', 'suprimido', 'encerrado'] as const)
      expect(tipoDeAviso(alarmeDeTeste({ estado }))).toBe('nenhum')
    expect(tipoDeAviso(alarmeDeTeste({ durante_ensaio_de_condicao: true }))).toBe('discreto')
  })

  it('o que já existia ao abrir o painel não vira aviso', () => {
    const primeira = observar(null, [alarmeDeTeste({ id: 5 }), alarmeDeTeste({ id: 9 })])
    expect(primeira.modais).toEqual([])
    expect(primeira.memoria.marco).toBe(9)
    const segunda = observar(primeira.memoria, [
      alarmeDeTeste({ id: 5 }),
      alarmeDeTeste({ id: 9 }),
      // antigo que só agora coube na página: não é novidade
      alarmeDeTeste({ id: 3 }),
      alarmeDeTeste({ id: 10 }),
      alarmeDeTeste({ id: 11, nivel: 'atencao' }),
    ])
    expect(ids(segunda.modais)).toEqual([10])
    expect(ids(segunda.discretos)).toEqual([11])
  })

  it('atenção que piora para alarme abre o aviso uma vez; oscilar de novo não avisa', () => {
    const base = observar(null, [alarmeDeTeste({ id: 1, nivel: 'atencao' })])
    const piorou = observar(base.memoria, [alarmeDeTeste({ id: 1 })])
    expect(ids(piorou.modais)).toEqual([1])
    const melhorou = observar(piorou.memoria, [alarmeDeTeste({ id: 1, nivel: 'atencao' })])
    const piorouDeNovo = observar(melhorou.memoria, [alarmeDeTeste({ id: 1 })])
    expect([...melhorou.modais, ...piorouDeNovo.modais]).toEqual([])
  })

  it('suprimido que volta não avisa (o push também não)', () => {
    const base = observar(null, [alarmeDeTeste({ id: 2, estado: 'suprimido' })])
    expect(observar(base.memoria, [alarmeDeTeste({ id: 2 })]).modais).toEqual([])
  })
})

describe('fila: um aviso por vez', () => {
  it('os novos entram no fim e o que está na tela não troca sozinho', () => {
    let fila = enfileirar(FILA_VAZIA, [10])
    fila = enfileirar(fila, [11, 12, 10])
    expect(fila).toEqual({ ids: [10, 11, 12], atual: 0 })
    fila = navegar(fila, 1)
    expect(fila.atual).toBe(1)
    fila = enfileirar(fila, [13])
    expect(fila.ids[fila.atual]).toBe(11)
    expect(navegar(navegar(fila, -1), -1).atual).toBe(0)
  })

  it('reconhecido sai da fila sem trocar o da tela, se der', () => {
    const fila = { ids: [10, 11, 12], atual: 1 }
    expect(retirar(fila, new Set([10]))).toEqual({ ids: [11, 12], atual: 0 })
    expect(retirar(fila, new Set([11]))).toEqual({ ids: [10, 12], atual: 1 })
    expect(retirar(fila, new Set([10, 11, 12])).ids).toEqual([])
  })

  it('trocar a fonte recomeça do zero, sem avisar o que já estava lá', () => {
    let estado = processarLeva(vigiaInicial(true), true, 'v1', [])
    estado = processarLeva(estado, true, 'v2', [alarmeDeTeste({ id: 20 })])
    expect(estado.fila.ids).toEqual([20])
    expect(estado.rodada).toBe(1)
    const real = processarLeva(estado, false, 'v3', [alarmeDeTeste({ id: 30, simulado: false })])
    expect(real.fila.ids).toEqual([])
    // reconhecido em outro lugar: sai da fila na leva seguinte
    expect(processarLeva(estado, true, 'v4', []).fila.ids).toEqual([])
  })
})
