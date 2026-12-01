import { describe, expect, it } from 'vitest'

import { alarmeDeTeste } from '@/testes/ocorrencias'

import {
  agruparAlarmes,
  fraseCurta,
  haQuantoTempo,
  inicioDoPeriodo,
  naOrdemDaLista,
  resumoDasMedidas,
  temFiltro,
  textoDoReconhecimento,
  ultimaVoltaAoNormal,
  SEM_FILTROS,
} from './ocorrencia'

const aberto = (id: number, hora: string, parte = {}) =>
  alarmeDeTeste({ id, criado_em: `2026-12-01T${hora}Z`, ...parte })

const ids = (grupos: ReturnType<typeof agruparAlarmes>) =>
  grupos.map((g) => g.membros.map((m) => m.id))

describe('agrupamento só visual por máquina e ponto no mesmo intervalo (rajada_min da API)', () => {
  it('junta o mesmo ponto dentro do intervalo e separa o que passa dele', () => {
    const lista = [
      aberto(1, '10:09:00', { metrica: 'o3x' }),
      aberto(2, '10:05:00', { metrica: 'o2x' }),
      aberto(3, '09:59:00', { metrica: 'rms_g' }),
      aberto(4, '09:40:00'),
    ]
    // 10:09 puxa até 9:59 (10 min); o de 9:40 fica sozinho
    expect(ids(agruparAlarmes(lista, 10))).toEqual([[1, 2, 3], [4]])
    expect(ids(agruparAlarmes(lista, 3))).toEqual([[1], [2], [3], [4]])
  })

  it('o intervalo conta do mais novo do grupo: não se estica em corrente', () => {
    const lista = [aberto(1, '10:20:00'), aberto(2, '10:12:00'), aberto(3, '10:04:00')]
    expect(ids(agruparAlarmes(lista, 10))).toEqual([[1, 2], [3]])
  })

  it('não junta pontos, máquinas, ensaio de condição nem alerta de instrumento', () => {
    const lista = [
      aberto(1, '10:00:00'),
      aberto(2, '10:00:00', { ponto: 'C' }),
      aberto(3, '10:00:00', { maquina_id: 2 }),
      aberto(4, '10:00:00', { durante_ensaio_de_condicao: true }),
      aberto(5, '10:00:00', { tipo: 'instrumento', metrica: 'instrumento' }),
      aberto(6, '10:00:00', { tipo: 'instrumento', metrica: 'instrumento' }),
    ]
    expect(ids(agruparAlarmes(lista, 10))).toEqual([[1], [2], [3], [4], [5], [6]])
  })

  it('sem o intervalo da API (ainda carregando), nada é agrupado', () => {
    const lista = [aberto(1, '10:00:00'), aberto(2, '10:00:30')]
    expect(ids(agruparAlarmes(lista, undefined))).toEqual([[1], [2]])
  })

  it('não muda dado nem ordem: o principal é o ativo mais grave e o grupo fica no lugar', () => {
    const lista = [
      aberto(7, '10:08:00', { ponto: 'C', estado: 'ativo_nao_reconhecido' }),
      aberto(1, '10:06:00', { estado: 'normalizado_nao_reconhecido' }),
      aberto(2, '10:05:00', { estado: 'ativo_reconhecido', nivel: 'atencao' }),
    ]
    const copia = structuredClone(lista)
    const grupos = agruparAlarmes(lista, 10)
    expect(grupos.map((g) => g.principal.id)).toEqual([7, 2])
    expect(ids(grupos)).toEqual([[7], [1, 2]])
    expect(lista).toEqual(copia)
  })

  it('"N medidas" só quando são N medidas diferentes', () => {
    const base = [
      aberto(1, '10:00:00', { metrica: 'o3x' }),
      aberto(2, '10:00:00', { metrica: 'o2x' }),
    ]
    expect(resumoDasMedidas(base)).toEqual({ titulo: '2 medidas', medidas: '3X, 2X' })
    const repetida = [...base, aberto(3, '10:00:00', { metrica: 'o2x' })]
    expect(resumoDasMedidas(repetida).titulo).toBe('3 alarmes, 2 medidas')
    expect(resumoDasMedidas(repetida.slice(1)).titulo).toBe('2 alarmes da mesma medida')
  })
})

describe('textos curtos da lista', () => {
  it('a medida e o pior z, sem atribuir o pior z à medida (pode ter sido de outra)', () => {
    expect(fraseCurta(alarmeDeTeste())).toBe('2X fora do normal · pior z do alarme 590,1')
    expect(
      fraseCurta(
        alarmeDeTeste({
          estado: 'normalizado_nao_reconhecido',
          normalizado_em: '2026-12-01T05:00Z',
        }),
      ),
    ).toBe('2X saiu do normal · pior z do alarme 590,1')
    expect(fraseCurta(alarmeDeTeste({ pior_z: null }))).toBe('2X fora do normal')
    expect(
      fraseCurta(alarmeDeTeste({ tipo: 'instrumento', explicacao: 'Sensor B: sumiu do envio.' })),
    ).toBe('Sensor B: sumiu do envio.')
  })

  it('estado de reconhecimento em palavras', () => {
    expect(textoDoReconhecimento(alarmeDeTeste())).toBe('não reconhecido')
    expect(
      textoDoReconhecimento(
        alarmeDeTeste({
          estado: 'ativo_reconhecido',
          reconhecido_em: '2026-12-01T05:00Z',
          reconhecido_por: 'Ana',
        }),
      ),
    ).toBe('reconhecido por Ana')
    expect(textoDoReconhecimento(alarmeDeTeste({ estado: 'encerrado' }))).toBe('sem reconhecimento')
    expect(textoDoReconhecimento(alarmeDeTeste({ estado: 'suprimido' }))).toBe('não reconhecido')
  })

  it('a ordem da lista é a da API: o que espera reconhecimento primeiro', () => {
    const lista = [
      aberto(1, '10:00:00', { estado: 'ativo_reconhecido' }),
      aberto(2, '09:00:00', { estado: 'ativo_nao_reconhecido' }),
      aberto(3, '11:00:00', { estado: 'normalizado_nao_reconhecido' }),
      aberto(4, '09:30:00', { estado: 'ativo_nao_reconhecido' }),
    ]
    expect([...lista].sort(naOrdemDaLista).map((a) => a.id)).toEqual([4, 2, 3, 1])
  })

  it('última volta ao normal e idade', () => {
    expect(
      ultimaVoltaAoNormal([
        { normalizado_em: '2026-12-01T05:00:00Z' },
        { normalizado_em: null },
        { normalizado_em: '2026-12-01T06:00:00Z' },
      ]),
    ).toBe('2026-12-01T06:00:00Z')
    expect(ultimaVoltaAoNormal([])).toBeNull()
    expect(haQuantoTempo('2026-12-01T06:00:00Z', Date.parse('2026-12-01T08:30:00Z'))).toBe('2 h')
    expect(haQuantoTempo(null, 0)).toBeNull()
  })

  it('o início do período anda em passos de 5 min, para a consulta não mudar a cada segundo', () => {
    const agora = Date.parse('2026-12-01T10:07:31Z')
    expect(inicioDoPeriodo('1h', agora)).toBe('2026-12-01T09:05:00.000Z')
    expect(inicioDoPeriodo('1h', agora + 60_000)).toBe('2026-12-01T09:05:00.000Z')
    expect(inicioDoPeriodo('tudo', agora)).toBeUndefined()
    expect(temFiltro(SEM_FILTROS)).toBe(false)
    expect(temFiltro({ ...SEM_FILTROS, periodo: '24h' })).toBe(true)
  })
})
