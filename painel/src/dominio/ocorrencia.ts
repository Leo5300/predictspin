/**
 * Uma ocorrência é a história de um ponto fora do normal: o alarme (ISA-18.2) e, quando houver, a ordem de
 * serviço que nasceu dele. Aqui só se escolhe como mostrar o que a API já decidiu: estado, prioridade,
 * motivo e ação vêm prontos. Nenhuma regra de alarme é recalculada.
 */
import type { Alarme, AlarmeDetalhe, OrdemServico } from '@/api/adaptadores/alarmes'

import { formatarDataHora, formatarIdade, formatarNumero } from './formato'
import { nomeDaClasse, ROTULO_MEDIDA } from './modelos'

/** Os estados que o selo único sabe desenhar (alarme e ordem de serviço). */
export type EstadoDoSelo =
  | 'alarme'
  | 'atencao'
  | 'instrumento'
  | 'normalizado'
  | 'suprimido'
  | 'encerrado'
  | 'aberta'
  | 'assumida'
  | 'concluida'
  | 'cancelada'

export const ROTULO_DO_SELO: Record<EstadoDoSelo, string> = {
  alarme: 'ALARME',
  atencao: 'ATENÇÃO',
  instrumento: 'INSTRUMENTO',
  normalizado: 'NORMALIZADO',
  suprimido: 'SUPRIMIDO',
  encerrado: 'ENCERRADO',
  aberta: 'ABERTA',
  assumida: 'ASSUMIDA',
  concluida: 'CONCLUÍDA',
  cancelada: 'CANCELADA',
}

/**
 * O selo de um alarme diz o estado de agora: enquanto está ativo, o nível (ou "instrumento"); depois que
 * voltou ao normal, foi suprimido ou encerrado, isso. Assim a cor só aparece no que ainda está em desvio.
 */
export function seloDoAlarme(alarme: Pick<Alarme, 'estado' | 'nivel' | 'tipo'>): EstadoDoSelo {
  if (alarme.estado === 'suprimido') return 'suprimido'
  if (alarme.estado === 'encerrado') return 'encerrado'
  if (alarme.estado === 'normalizado_nao_reconhecido') return 'normalizado'
  if (alarme.tipo === 'instrumento') return 'instrumento'
  return nivelDoSelo(alarme.nivel)
}

/** Nível da API como selo: alarme, atenção ou (voltou ao normal) normalizado. */
export function nivelDoSelo(nivel: string): EstadoDoSelo {
  return nivel === 'alarme' ? 'alarme' : nivel === 'atencao' ? 'atencao' : 'normalizado'
}

const SELO_DA_OS: Record<OrdemServico['status'], EstadoDoSelo> = {
  aberta: 'aberta',
  em_andamento: 'assumida',
  concluida: 'concluida',
  cancelada: 'cancelada',
}

export function seloDaOs(ordem: Pick<OrdemServico, 'status'>): EstadoDoSelo {
  return SELO_DA_OS[ordem.status]
}

/** Aguarda reconhecimento: ativo sem "eu vi", ou voltou ao normal sem ninguém ver. */
export function aguardaReconhecimento(alarme: Pick<Alarme, 'estado'>): boolean {
  return (
    alarme.estado === 'ativo_nao_reconhecido' || alarme.estado === 'normalizado_nao_reconhecido'
  )
}

export function estaAtivo(alarme: Pick<Alarme, 'estado'>): boolean {
  return alarme.estado === 'ativo_nao_reconhecido' || alarme.estado === 'ativo_reconhecido'
}

/* ------------------------------------------------------------------ linha do tempo da ocorrência */

export type Mudanca = AlarmeDetalhe['historico'][number]

/** A marca de um passo: a forma de um estado ou o "eu vi" e o retorno do técnico. */
export type MarcaDoPasso = EstadoDoSelo | 'reconhecido' | 'retorno'

export type PassoDaOcorrencia = {
  id: string
  marca: MarcaDoPasso
  titulo: string
  /** Instante ISO da API; nulo quando a API não guarda a hora do passo. */
  quando: string | null
  detalhe?: string
}

export type LinhaDoTempoDaOcorrencia = {
  passos: PassoDaOcorrencia[]
  /** Idas e voltas de nível que não viraram passo (o histórico completo mostra uma a uma). */
  mudancasDeNivel: number
}

export const ROTULO_MOTIVO_DA_OS: Record<string, string> = {
  alarme_continuo: 'alarme contínuo',
  severidade: 'severidade acumulada',
}

export const ROTULO_RETORNO: Record<'confirmada' | 'rejeitada', string> = {
  confirmada: 'confirmada: havia problema',
  rejeitada: 'rejeitada: falso positivo',
}

/** A API escreve o fim da supressão em ISO dentro do texto; aqui vira a hora local. */
export function comHorasLocais(texto: string): string {
  return texto.replace(/\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?Z/g, (iso) => formatarDataHora(iso))
}

function por(usuario: string | null | undefined): string {
  return usuario ? ` por ${usuario}` : ''
}

function passosDoAlarme(
  historico: readonly Mudanca[],
  instrumento: boolean,
): LinhaDoTempoDaOcorrencia {
  const passos: PassoDaOcorrencia[] = []
  let mudancasDeNivel = 0
  let jaEmAlarme = false
  historico.forEach((h, i) => {
    const base = { id: `alarme-${i}`, quando: h.ocorrido_em }
    const detalhe = h.detalhe ? comHorasLocais(h.detalhe) : undefined
    switch (h.acao) {
      case 'abriu':
        jaEmAlarme = h.nivel === 'alarme'
        passos.push({
          ...base,
          marca: instrumento ? 'instrumento' : nivelDoSelo(h.nivel),
          titulo: instrumento
            ? 'Alerta de instrumento aberto'
            : h.nivel === 'alarme'
              ? 'Alarme aberto'
              : 'Aberto em atenção',
          detalhe,
        })
        break
      case 'piorou':
      case 'melhorou':
        // só a primeira chegada ao nível de alarme muda a história; o resto fica contado
        if (h.acao === 'piorou' && h.nivel === 'alarme' && !jaEmAlarme) {
          jaEmAlarme = true
          passos.push({ ...base, marca: 'alarme', titulo: 'Piorou para alarme' })
        } else mudancasDeNivel += 1
        break
      case 'reconhecido':
        passos.push({ ...base, marca: 'reconhecido', titulo: `Reconhecido${por(h.usuario)}` })
        break
      case 'normalizou':
        passos.push({ ...base, marca: 'normalizado', titulo: 'Voltou ao normal' })
        break
      case 'suprimido':
        passos.push({ ...base, marca: 'suprimido', titulo: `Suprimido${por(h.usuario)}`, detalhe })
        break
      case 'supressao_encerrada':
        passos.push({
          ...base,
          marca: 'suprimido',
          titulo: `Supressão encerrada${por(h.usuario)}`,
          detalhe,
        })
        break
      case 'encerrado':
        passos.push({ ...base, marca: 'encerrado', titulo: 'Alarme encerrado', detalhe })
        break
      default:
        // uma ação que a API venha a criar aparece com o nome dela, em vez de sumir
        passos.push({
          ...base,
          marca: 'encerrado',
          titulo: String(h.acao).replaceAll('_', ' '),
          detalhe,
        })
    }
  })
  return { passos, mudancasDeNivel }
}

function passosDaOs(ordem: OrdemServico): PassoDaOcorrencia[] {
  const passos: PassoDaOcorrencia[] = [
    {
      id: 'os-aberta',
      marca: 'aberta',
      titulo: `${ordem.numero} aberta`,
      quando: ordem.aberta_em,
      detalhe: `por ${ROTULO_MOTIVO_DA_OS[ordem.motivo_abertura] ?? ordem.motivo_abertura}`,
    },
  ]
  // quem conclui sem assumir vira o responsável, com a mesma hora: não houve passo "assumida"
  if (ordem.assumida_em && ordem.assumida_em !== ordem.concluida_em) {
    passos.push({
      id: 'os-assumida',
      marca: 'assumida',
      titulo: `Assumida${por(ordem.responsavel)}`,
      quando: ordem.assumida_em,
    })
  }
  if (ordem.retorno_tecnico) {
    const partes = [
      ordem.condicao_encontrada ? `encontrado: ${nomeDaClasse(ordem.condicao_encontrada)}` : '',
      ordem.comentario_tecnico ?? '',
    ].filter(Boolean)
    passos.push({
      id: 'os-retorno',
      marca: 'retorno',
      titulo: `Retorno do técnico: ${ROTULO_RETORNO[ordem.retorno_tecnico]}`,
      quando: ordem.concluida_em ?? null,
      detalhe: partes.join(' · ') || undefined,
    })
  }
  if (ordem.concluida_em) {
    passos.push({
      id: 'os-concluida',
      marca: 'concluida',
      titulo: 'OS concluída',
      quando: ordem.concluida_em,
    })
  }
  if (ordem.status === 'cancelada') {
    passos.push({ id: 'os-cancelada', marca: 'cancelada', titulo: 'OS cancelada', quando: null })
  }
  return passos
}

/**
 * A história da ocorrência, a mesma no detalhe do alarme e no da OS: alarme aberto, reconhecido, volta ao
 * normal, OS aberta, assumida, retorno do técnico e conclusão. Só entram os passos que aconteceram, na
 * ordem do relógio (no empate vale a ordem em que a API os registrou).
 */
export function linhaDoTempo(
  historico: readonly Mudanca[],
  tipo: Alarme['tipo'],
  ordem: OrdemServico | null | undefined,
): LinhaDoTempoDaOcorrencia {
  const alarme = passosDoAlarme(historico, tipo === 'instrumento')
  const passos = [...alarme.passos, ...(ordem ? passosDaOs(ordem) : [])]
  const instante = (p: PassoDaOcorrencia) =>
    p.quando ? Date.parse(p.quando) : Number.POSITIVE_INFINITY
  return {
    passos: passos
      .map((p, i) => [p, i] as const)
      .sort(([a, i], [b, j]) => instante(a) - instante(b) || i - j)
      .map(([p]) => p),
    mudancasDeNivel: alarme.mudancasDeNivel,
  }
}

/* ------------------------------------------------------------------ lista: textos e ordem */

export function nomeDaMedida(alarme: Pick<Alarme, 'tipo' | 'metrica'>): string {
  return alarme.tipo === 'instrumento'
    ? 'sensor'
    : (ROTULO_MEDIDA[alarme.metrica] ?? alarme.metrica)
}

/**
 * O que aconteceu, em uma frase curta: a medida dominante e o pior z. O pior z é do alarme inteiro (a API
 * guarda o maior z de todas as atualizações, que pode ter sido de outra medida), por isso o texto não o
 * atribui à medida.
 */
export function fraseCurta(
  alarme: Pick<Alarme, 'tipo' | 'metrica' | 'pior_z' | 'estado' | 'normalizado_em' | 'explicacao'>,
): string {
  if (alarme.tipo === 'instrumento') return alarme.explicacao ?? 'Problema no sensor'
  const voltou = Boolean(alarme.normalizado_em) || alarme.estado === 'encerrado'
  const medida = `${nomeDaMedida(alarme)} ${voltou ? 'saiu do normal' : 'fora do normal'}`
  return typeof alarme.pior_z !== 'number'
    ? medida
    : `${medida} · pior z do alarme ${formatarNumero(alarme.pior_z, 1)}`
}

/** O estado de reconhecimento em palavras (ISA-18.2: reconhecer é "eu vi", não conserta nada). */
export function textoDoReconhecimento(
  alarme: Pick<Alarme, 'estado' | 'reconhecido_em' | 'reconhecido_por'>,
): string {
  if (aguardaReconhecimento(alarme)) return 'não reconhecido'
  if (alarme.reconhecido_em)
    return alarme.reconhecido_por ? `reconhecido por ${alarme.reconhecido_por}` : 'reconhecido'
  return alarme.estado === 'suprimido' ? 'não reconhecido' : 'sem reconhecimento'
}

/** Segundos desde um instante da API; nulo se o instante não existe. */
export function segundosDesde(instante: string | null | undefined, agoraMs: number): number | null {
  if (!instante) return null
  const ms = Date.parse(instante)
  return Number.isNaN(ms) ? null : Math.max(0, (agoraMs - ms) / 1000)
}

/** Há quanto tempo em palavras curtas ("2 h"); nulo se o instante não existe. */
export function haQuantoTempo(instante: string | null | undefined, agoraMs: number): string | null {
  const segundos = segundosDesde(instante, agoraMs)
  return segundos === null ? null : formatarIdade(segundos)
}

const PESO_NA_ABA: Record<Alarme['estado'], number> = {
  ativo_nao_reconhecido: 0,
  normalizado_nao_reconhecido: 1,
  ativo_reconhecido: 2,
  suprimido: 3,
  encerrado: 4,
}

/** A ordem da lista, como a da API: o que espera reconhecimento primeiro; depois o mais novo. */
export function naOrdemDaLista(a: Alarme, b: Alarme): number {
  return (
    PESO_NA_ABA[a.estado] - PESO_NA_ABA[b.estado] ||
    Date.parse(b.criado_em) - Date.parse(a.criado_em) ||
    b.id - a.id
  )
}

/** O instante mais recente em que um alarme voltou ao normal, entre os carregados. */
export function ultimaVoltaAoNormal(
  alarmes: readonly Pick<Alarme, 'normalizado_em'>[],
): string | null {
  let ultima: string | null = null
  for (const a of alarmes) {
    if (a.normalizado_em && (!ultima || Date.parse(a.normalizado_em) > Date.parse(ultima)))
      ultima = a.normalizado_em
  }
  return ultima
}

/* ------------------------------------------------------------------ agrupamento (só na tela) */

export type GrupoDeAlarmes = {
  chave: string
  /** O que aparece na linha do grupo: o de maior peso (e, no empate, o mais novo). */
  principal: Alarme
  /** Todos os alarmes do grupo, incluindo o principal, na ordem da lista. */
  membros: Alarme[]
}

/** Importância para escolher quem representa o grupo: o que está ativo e mais grave primeiro. */
function importancia(a: Alarme): number {
  const nivel = a.nivel === 'alarme' && a.tipo === 'maquina' ? 0 : 1
  if (a.estado === 'ativo_nao_reconhecido') return nivel
  if (a.estado === 'ativo_reconhecido') return 2 + nivel
  if (a.estado === 'normalizado_nao_reconhecido') return 4 + nivel
  return a.estado === 'suprimido' ? 6 : 7
}

/**
 * Junta, só na tela, os alarmes de máquina do mesmo ponto abertos dentro do mesmo intervalo: são o mesmo
 * acontecimento visto por medidas diferentes. O intervalo é o rajada_min publicado pela API (sem ele, nada
 * é agrupado) e conta a partir do alarme mais novo do grupo. Alerta de instrumento é problema no sensor e
 * nunca se junta; ensaio de condição não se mistura com uso normal. Nenhum dado muda: os grupos saem na
 * ordem em que o primeiro membro aparece na lista.
 */
export function agruparAlarmes(
  alarmes: readonly Alarme[],
  intervaloMin: number | null | undefined,
): GrupoDeAlarmes[] {
  const porNovidade = [...alarmes].sort(
    (a, b) => Date.parse(b.criado_em) - Date.parse(a.criado_em) || b.id - a.id,
  )
  const grupoDe = new Map<number, number>()
  const ancoras: { chave: string; inicioMs: number }[] = []
  for (const a of porNovidade) {
    const chave = [a.maquina_id, a.ponto, a.simulado, a.durante_ensaio_de_condicao].join('|')
    const criado = Date.parse(a.criado_em)
    let indice = -1
    if (a.tipo === 'maquina' && intervaloMin !== null && intervaloMin !== undefined) {
      indice = ancoras.findIndex(
        (g) => g.chave === chave && g.inicioMs - criado <= intervaloMin * 60_000,
      )
    }
    if (indice < 0) {
      indice = ancoras.length
      // o alerta de instrumento fica com uma chave que ninguém mais usa
      ancoras.push({
        chave: a.tipo === 'maquina' ? chave : `instrumento|${a.id}`,
        inicioMs: criado,
      })
    }
    grupoDe.set(a.id, indice)
  }
  const grupos = new Map<number, Alarme[]>()
  for (const a of alarmes) {
    const indice = grupoDe.get(a.id) ?? -1
    const membros = grupos.get(indice)
    if (membros) membros.push(a)
    else grupos.set(indice, [a])
  }
  return [...grupos.values()].map((membros) => {
    const principal = membros.reduce((melhor, a) =>
      (importancia(a) - importancia(melhor) ||
        Date.parse(melhor.criado_em) - Date.parse(a.criado_em)) < 0
        ? a
        : melhor,
    )
    return { chave: `grupo-${principal.id}`, principal, membros }
  })
}

/** "3 medidas" quando são três medidas diferentes; senão diz quantos alarmes e quantas medidas. */
export function resumoDasMedidas(membros: readonly Alarme[]): { titulo: string; medidas: string } {
  const medidas = [...new Set(membros.map(nomeDaMedida))]
  const titulo =
    medidas.length === membros.length
      ? `${membros.length} medidas`
      : medidas.length === 1
        ? `${membros.length} alarmes da mesma medida`
        : `${membros.length} alarmes, ${medidas.length} medidas`
  return { titulo, medidas: medidas.join(', ') }
}

/* ------------------------------------------------------------------ abas e filtros */

export const ABAS = ['ativos', 'reconhecer', 'os', 'historico'] as const
export type Aba = (typeof ABAS)[number]

export const ROTULO_DA_ABA: Record<Aba, string> = {
  ativos: 'Ativos',
  reconhecer: 'Aguardando reconhecimento',
  os: 'OS abertas',
  historico: 'Histórico',
}

export const PERIODOS_DE_FILTRO = [
  { chave: 'tudo', rotulo: 'todo o período', minutos: null },
  { chave: '1h', rotulo: 'última 1 h', minutos: 60 },
  { chave: '24h', rotulo: 'últimas 24 h', minutos: 24 * 60 },
  { chave: '7d', rotulo: 'últimos 7 dias', minutos: 7 * 24 * 60 },
  { chave: '30d', rotulo: 'últimos 30 dias', minutos: 30 * 24 * 60 },
] as const
export type PeriodoDeFiltro = (typeof PERIODOS_DE_FILTRO)[number]['chave']

export type Filtros = {
  prioridade: 'todas' | 'alta' | 'baixa'
  ponto: string
  maquinaId: number | null
  periodo: PeriodoDeFiltro
}

export const SEM_FILTROS: Filtros = {
  prioridade: 'todas',
  ponto: 'todos',
  maquinaId: null,
  periodo: 'tudo',
}

export function temFiltro(f: Filtros): boolean {
  return (
    f.prioridade !== 'todas' || f.ponto !== 'todos' || f.maquinaId !== null || f.periodo !== 'tudo'
  )
}

/** Início do período filtrado, arredondado a 5 min (a consulta não muda a cada segundo). */
export function inicioDoPeriodo(periodo: PeriodoDeFiltro, agoraMs: number): string | undefined {
  const minutos = PERIODOS_DE_FILTRO.find((p) => p.chave === periodo)?.minutos
  if (!minutos) return undefined
  const passo = 5 * 60_000
  return new Date(Math.floor(agoraMs / passo) * passo - minutos * 60_000).toISOString()
}

/* ------------------------------------------------------------------ "por que disparou" */

/** z em "vezes a variação normal": inteiro a partir de 10 ("29×"), uma casa abaixo disso ("1,9×"). */
export function vezes(z: number): string {
  return formatarNumero(z, Math.abs(z) >= 10 ? 0 : 1)
}

export type PorQueDisparou = {
  frase: string
  /** Aviso sobre o pior z, quando ele aparece na frase. */
  sobreOPior: string | null
}

const SOBRE_O_PIOR =
  'O pior z é o maior do alarme inteiro; a API não diz em qual medida ele aconteceu.'

/**
 * A explicação da regra em frase de oficina, só com o que a API manda: z é quantas "variações normais"
 * (σ da referência) a medida está acima do típico. Depois que o alarme volta ao normal, o z guardado é o
 * da última medida antes da volta (perto do normal), e a frase diz isso em vez de "está".
 */
export function porQueDisparou(
  alarme: Pick<
    Alarme,
    'tipo' | 'metrica' | 'ponto' | 'z' | 'pior_z' | 'estado' | 'normalizado_em' | 'explicacao'
  >,
): PorQueDisparou {
  if (alarme.tipo === 'instrumento')
    return { frase: alarme.explicacao ?? 'Problema no sensor.', sobreOPior: null }
  const onde = `${nomeDaMedida(alarme)} do ponto ${alarme.ponto}`
  const z = alarme.z
  const pior = alarme.pior_z
  const temPior = typeof pior === 'number'
  const voltou = Boolean(alarme.normalizado_em) || alarme.estado === 'encerrado'
  if (voltou) {
    const inicio = temPior
      ? `O alarme saiu do normal e voltou. No pior momento chegou a z ${formatarNumero(pior, 1)}` +
        (pior >= 1 ? ` (${vezes(pior)}× acima da variação normal).` : '.')
      : 'O alarme saiu do normal e voltou.'
    const fim =
      typeof z === 'number'
        ? ` Na última medida antes de voltar, ${onde} estava com z ${formatarNumero(z, 1)}.`
        : ''
    return { frase: inicio + fim, sobreOPior: temPior ? SOBRE_O_PIOR : null }
  }
  let agora: string
  if (typeof z !== 'number') agora = `${onde} está fora do normal`
  else if (z >= 1)
    agora = `${onde} está ${vezes(z)}× acima da variação normal (z ${formatarNumero(z, 1)})`
  else agora = `${onde} está com z ${formatarNumero(z, 1)} na última atualização`
  if (!temPior) return { frase: `${agora}.`, sobreOPior: null }
  // quando o pior é o de agora, não há outro momento para contar
  if (typeof z === 'number' && formatarNumero(pior, 1) === formatarNumero(z, 1))
    return { frase: `${agora}; é o pior momento do alarme até aqui.`, sobreOPior: null }
  return {
    frase: `${agora}; o pior momento do alarme chegou a z ${formatarNumero(pior, 1)}.`,
    sobreOPior: SOBRE_O_PIOR,
  }
}

/** Qual série do gráfico de tendência mostra a medida do alarme, com unidade e casas. */
export const GRAFICO_DA_MEDIDA = {
  rms_g: { serie: 'rms', rotulo: 'RMS', unidade: 'g', casas: 3 },
  pico_g: { serie: 'pico', rotulo: 'PICO', unidade: 'g', casas: 3 },
  curtose: { serie: 'curtose', rotulo: 'CURT', unidade: '', casas: 2 },
  o1x: { serie: 'o1x', rotulo: '1X', unidade: 'g', casas: 3 },
  o2x: { serie: 'o2x', rotulo: '2X', unidade: 'g', casas: 3 },
  o3x: { serie: 'o3x', rotulo: '3X', unidade: 'g', casas: 3 },
  vel_rms_mm_s: { serie: 'velocidade', rotulo: 'VEL', unidade: 'mm/s', casas: 2 },
} as const

export type GraficoDaMedida = (typeof GRAFICO_DA_MEDIDA)[keyof typeof GRAFICO_DA_MEDIDA]

/** Alerta de instrumento não tem medida dominante: o gráfico mostra o RMS do ponto, que mostra o sinal. */
export function graficoDaMedida(metrica: string): GraficoDaMedida {
  const conhecida = (m: string): m is keyof typeof GRAFICO_DA_MEDIDA =>
    Object.hasOwn(GRAFICO_DA_MEDIDA, m)
  return conhecida(metrica) ? GRAFICO_DA_MEDIDA[metrica] : GRAFICO_DA_MEDIDA.rms_g
}

/** O período do gráfico do alarme: 5 min antes de abrir até 5 min depois de voltar (ou agora). */
export function periodoDoAlarme(
  alarme: Pick<Alarme, 'criado_em' | 'normalizado_em' | 'encerrado_em'>,
  agoraMs: number,
): { deMs: number; ateMs: number; fimDoAlarmeMs: number; cortado: boolean } {
  const MARGEM = 5 * 60_000
  const MAXIMO = 24 * 60 * 60_000
  const criado = Date.parse(alarme.criado_em)
  const fim = alarme.normalizado_em ?? alarme.encerrado_em
  // alarme ativo: o fim anda de minuto em minuto, para a consulta não mudar a cada segundo
  const fimDoAlarmeMs = fim ? Date.parse(fim) : Math.ceil(agoraMs / 60_000) * 60_000
  const ateMs = fim ? Math.min(fimDoAlarmeMs + MARGEM, agoraMs) : fimDoAlarmeMs
  const inicio = criado - MARGEM
  // alarme muito antigo: as últimas 24 h dele, e a tela diz que cortou
  const deMs = Math.max(inicio, ateMs - MAXIMO)
  return { deMs, ateMs, fimDoAlarmeMs: Math.min(fimDoAlarmeMs, ateMs), cortado: deMs > inicio }
}

/* ------------------------------------------------------------------ severidade da OS */

/**
 * A severidade em palavras, comparada só com o limite que a API publica (ps.os.severidade-limite, o valor
 * que sozinho abre uma OS): chegou nele, "alta"; abaixo, a OS abriu por alarme contínuo. Sem o limite
 * (ainda carregando), só o número. Não é uma escala nova: é a mesma conta que a API usa para abrir a OS.
 */
export function severidadeEmPalavras(
  severidade: number,
  limite: number | null | undefined,
): string | null {
  if (limite === null || limite === undefined) return null
  return severidade >= limite ? 'severidade alta' : 'severidade abaixo do limite'
}

/** O que falta para o botão "Concluir OS" habilitar; vazio quando nada falta. */
export function oQueFaltaParaConcluir(retorno: 'confirmada' | 'rejeitada' | null): string | null {
  return retorno ? null : 'escolha confirmada ou rejeitada'
}
