/**
 * Preferências guardadas no navegador: a fonte dos dados (Real, o padrão, ou Simulado) e o tema
 * (escuro "grafite", o padrão, ou claro "cinza ISA").
 */
import { useSyncExternalStore } from 'react'

export type Fonte = 'real' | 'simulado'
export type Tema = 'claro' | 'grafite'

const CHAVE_FONTE = 'ps.fonte'
const CHAVE_TEMA = 'ps.tema'
const CHAVE_AVISO = 'ps.aviso-alarme-s'

/** Em quantos segundos o aviso de alarme novo fecha sozinho; 0 = só quando a pessoa fechar. */
export const OPCOES_DO_AVISO_S = [15, 30, 60, 0] as const
const AVISO_PADRAO_S = 15

/** Cor de fundo de cada tema, para a barra do navegador no celular (igual a --superficie-fundo). */
const COR_DO_NAVEGADOR: Record<Tema, string> = { claro: '#d1d1d1', grafite: '#161616' }

function ler(chave: string): string | null {
  try {
    return localStorage.getItem(chave)
  } catch {
    return null
  }
}

function gravar(chave: string, valor: string) {
  try {
    localStorage.setItem(chave, valor)
  } catch {
    /* sem armazenamento a escolha vale só até recarregar */
  }
}

function lerDuracaoDoAviso(): number {
  const guardado = ler(CHAVE_AVISO)
  const valor = guardado === null ? NaN : Number(guardado)
  return (OPCOES_DO_AVISO_S as readonly number[]).includes(valor) ? valor : AVISO_PADRAO_S
}

let fonte: Fonte = ler(CHAVE_FONTE) === 'simulado' ? 'simulado' : 'real'
let avisoS = lerDuracaoDoAviso()
let tema: Tema = ler(CHAVE_TEMA) === 'claro' ? 'claro' : 'grafite'

const ouvintes = new Set<() => void>()

function assinar(ouvinte: () => void) {
  ouvintes.add(ouvinte)
  return () => ouvintes.delete(ouvinte)
}

function avisar() {
  ouvintes.forEach((ouvinte) => ouvinte())
}

export function useFonte(): Fonte {
  return useSyncExternalStore(assinar, () => fonte)
}

export function obterFonte(): Fonte {
  return fonte
}

export function definirFonte(nova: Fonte) {
  if (nova === fonte) return
  fonte = nova
  gravar(CHAVE_FONTE, nova)
  avisar()
}

export function useAvisoDuracaoS(): number {
  return useSyncExternalStore(assinar, () => avisoS)
}

export function definirAvisoDuracaoS(segundos: number) {
  if (segundos === avisoS) return
  avisoS = segundos
  gravar(CHAVE_AVISO, String(segundos))
  avisar()
}

export function useTema(): Tema {
  return useSyncExternalStore(assinar, () => tema)
}

export function obterTema(): Tema {
  return tema
}

export function aplicarTema(novo: Tema) {
  document.documentElement.dataset.theme = novo
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', COR_DO_NAVEGADOR[novo])
}

export function definirTema(novo: Tema) {
  if (novo === tema) return
  tema = novo
  gravar(CHAVE_TEMA, novo)
  aplicarTema(novo)
  avisar()
}

/** Avisa quando o tema muda (os gráficos em canvas releem as cores). */
export function aoMudarTema(ouvinte: () => void): () => void {
  return assinar(ouvinte)
}
