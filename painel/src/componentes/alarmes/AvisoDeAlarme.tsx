import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'

import type { Alarme, OrdemServico } from '@/api/adaptadores/alarmes'
import { SeloSim } from '@/componentes/instrumento/SeloSim'
import { Button } from '@/componentes/ui/button'
import { fraseCurta, seloDoAlarme } from '@/dominio/ocorrencia'
import { useTemporizador } from '@/hooks/useTemporizador'
import { cn } from '@/lib/utils'

import { FaixaDeEstado } from './SeloDeEstado'

type Props = {
  alarme: Alarme
  /** A OS do alarme, se já existir (a ação recomendada passa a ser a dela). */
  ordem?: OrdemServico
  /** Posição na fila (1 = primeiro) e quantos há. */
  posicao: number
  total: number
  /** Segundos até fechar sozinho; 0 = só quando a pessoa fechar. */
  duracaoS: number
  /** Sobe quando chega aviso novo: o tempo recomeça para dar tempo de ver o "+N novos". */
  rodada: number
  aoVerAlarme: () => void
  aoVerOs?: () => void
  aoFechar: () => void
  aoAnterior: () => void
  aoProximo: () => void
}

const FOCAVEIS = 'button:not(:disabled), [href]'

/**
 * Aviso de alarme novo, em cima de qualquer tela (ISA-18.2: anuncia e não reconhece). Não prende o foco
 * nem bloqueia a página: aparece sem tirar o foco de quem está digitando; o próximo Tab (ou um clique)
 * leva até ele, e ao sair o foco volta para onde estava. Fecha sozinho com a barra de tempo à vista, para
 * enquanto o mouse ou o foco está em cima (WCAG 2.2.1 e 2.2.2) e fecha com Esc. Sem animação com
 * "reduzir movimento".
 */
export function AvisoDeAlarme({
  alarme,
  ordem,
  posicao,
  total,
  duracaoS,
  rodada,
  aoVerAlarme,
  aoVerOs,
  aoFechar,
  aoAnterior,
  aoProximo,
}: Props) {
  const titulo = useId()
  const descricao = useId()
  const caixa = useRef<HTMLDivElement>(null)
  const focoAnterior = useRef<Element | null>(null)
  const visitado = useRef(false)
  const [mouse, setMouse] = useState(false)
  const [foco, setFoco] = useState(false)
  const pausado = mouse || foco
  const reinicio = `${rodada}-${alarme.id}-${duracaoS}`
  const restanteS = useTemporizador({
    duracaoS,
    reinicio,
    pausado,
    aoAcabar: aoFechar,
  })

  const fechar = () => {
    // quem estava com o foco no aviso volta para onde estava
    if (caixa.current?.contains(document.activeElement)) restaurarFoco(focoAnterior.current)
    aoFechar()
  }
  const fecharRef = useRef(fechar)
  useEffect(() => {
    fecharRef.current = fechar
  })

  useEffect(() => {
    const aoTeclar = (e: KeyboardEvent) => {
      const dialogo = caixa.current
      if (!dialogo) return
      if (e.key === 'Escape') {
        // o aviso está por cima de tudo: o Esc fecha primeiro ele
        e.preventDefault()
        e.stopPropagation()
        fecharRef.current()
        return
      }
      if (e.key !== 'Tab') return
      const dentro = dialogo.contains(document.activeElement)
      if (!dentro) {
        // o primeiro Tab depois que o aviso apareceu leva até ele; depois o teclado segue normal
        if (visitado.current || e.shiftKey) return
        e.preventDefault()
        visitado.current = true
        focoAnterior.current = document.activeElement
        dialogo.querySelector<HTMLElement>('[data-primaria]')?.focus()
        return
      }
      const itens = [...dialogo.querySelectorAll<HTMLElement>(FOCAVEIS)]
      const borda = e.shiftKey ? itens[0] : itens.at(-1)
      if (document.activeElement === borda) {
        // saindo do aviso: o foco volta para onde estava e o próximo Tab continua de lá
        e.preventDefault()
        restaurarFoco(focoAnterior.current)
      }
    }
    window.addEventListener('keydown', aoTeclar, true)

    // mouse ou foco em cima pausam o tempo (ligados pela referência: o aviso não é um controle)
    const dialogo = caixa.current
    const entrar = () => setMouse(true)
    const sair = () => setMouse(false)
    const focou = (e: FocusEvent) => {
      if (!dialogo?.contains(e.relatedTarget as Node | null)) {
        if (e.relatedTarget instanceof Element) focoAnterior.current = e.relatedTarget
        visitado.current = true
      }
      setFoco(true)
    }
    const desfocou = (e: FocusEvent) => {
      if (!dialogo?.contains(e.relatedTarget as Node | null)) setFoco(false)
    }
    dialogo?.addEventListener('pointerenter', entrar)
    dialogo?.addEventListener('pointerleave', sair)
    dialogo?.addEventListener('focusin', focou)
    dialogo?.addEventListener('focusout', desfocou)
    return () => {
      window.removeEventListener('keydown', aoTeclar, true)
      dialogo?.removeEventListener('pointerenter', entrar)
      dialogo?.removeEventListener('pointerleave', sair)
      dialogo?.removeEventListener('focusin', focou)
      dialogo?.removeEventListener('focusout', desfocou)
    }
  }, [])

  const instrumento = alarme.tipo === 'instrumento'
  const palavra = instrumento ? 'INSTRUMENTO' : 'ALARME'
  const acao = ordem?.acao_recomendada ?? alarme.acao_recomendada
  const novos = total - 1

  return (
    // logo abaixo da barra do topo: a navegação e o indicador de não reconhecidos continuam à vista
    <div className="pointer-events-none fixed inset-x-0 top-12 z-[60] flex justify-center px-2">
      <div
        ref={caixa}
        role="alertdialog"
        aria-modal="false"
        aria-labelledby={titulo}
        aria-describedby={descricao}
        data-testid="aviso-alarme"
        data-alarme={alarme.id}
        data-pausado={pausado || undefined}
        className={cn(
          'pointer-events-auto flex max-h-[calc(100dvh-3.5rem)] w-full max-w-2xl overflow-hidden border-2 border-linha-forte bg-modulo text-texto',
          'motion-safe:animate-[entrar-pagina_160ms_var(--ease-out)_both]',
        )}
      >
        <FaixaDeEstado estado={seloDoAlarme(alarme)} piscando className="w-14" />
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex flex-col gap-2 overflow-y-auto p-3">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <h2 id={titulo} className="text-ocorrencia font-semibold [overflow-wrap:anywhere]">
                {palavra} · <span className="valor">{alarme.maquina}</span> · ponto{' '}
                <span className="valor">{alarme.ponto}</span>
              </h2>
              {alarme.simulado ? <SeloSim /> : null}
            </div>
            <div id={descricao} className="flex flex-col gap-2">
              <p className="text-chave">
                {fraseCurta(alarme)}
                {alarme.componente ? (
                  <span className="text-comum text-apoio"> · {alarme.componente}</span>
                ) : null}
              </p>
              <p className="bg-rebaixo px-3 py-2 text-comum">
                <span className="rotulo mr-2">Ação recomendada</span>
                {acao}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button size="acao" variant="default" data-primaria onClick={aoVerAlarme}>
                Ver alarme
              </Button>
              {aoVerOs ? (
                <Button size="acao" onClick={aoVerOs}>
                  Ver OS
                </Button>
              ) : null}
              <Button size="acao" onClick={fechar}>
                <X aria-hidden="true" strokeWidth={1.75} />
                Fechar
              </Button>
              {total > 1 ? (
                <span className="ml-auto flex items-center gap-1">
                  <Button
                    size="icon"
                    aria-label="Aviso anterior"
                    disabled={posicao <= 1}
                    onClick={aoAnterior}
                  >
                    <ChevronLeft aria-hidden="true" strokeWidth={1.75} />
                  </Button>
                  <span className="px-1 text-comum">
                    <span className="valor">{posicao}</span> de{' '}
                    <span className="valor">{total}</span>
                  </span>
                  <Button
                    size="icon"
                    aria-label="Próximo aviso"
                    disabled={posicao >= total}
                    onClick={aoProximo}
                  >
                    <ChevronRight aria-hidden="true" strokeWidth={1.75} />
                  </Button>
                  <strong className="ml-1 border border-linha-forte px-1.5 text-comum font-semibold">
                    +{novos} {novos === 1 ? 'novo' : 'novos'}
                  </strong>
                </span>
              ) : null}
            </div>
          </div>
          {duracaoS > 0 ? (
            <div className="border-t border-linha">
              <p className="px-3 py-1 text-detalhe text-apoio" data-testid="aviso-tempo">
                fecha sozinho em <span className="valor">{restanteS}</span> s
                {pausado ? ' (pausado)' : ''} · não reconhece o alarme
              </p>
              {/* a barra só existe com movimento: com "reduzir movimento" o número acima basta */}
              <div className="h-1 bg-rebaixo motion-reduce:hidden" aria-hidden="true">
                <div
                  key={reinicio}
                  data-testid="aviso-barra"
                  className="h-full origin-left bg-linha-forte motion-safe:animate-[esvaziar_linear_both]"
                  style={{
                    animationDuration: `${duracaoS}s`,
                    animationPlayState: pausado ? 'paused' : 'running',
                  }}
                />
              </div>
            </div>
          ) : (
            <p className="border-t border-linha px-3 py-1 text-detalhe text-apoio">
              fica até você fechar · não reconhece o alarme
            </p>
          )}
        </div>
      </div>
    </div>
  )
}

/** Devolve o foco ao elemento de antes; se ele sumiu da tela, ao conteúdo principal. */
function restaurarFoco(anterior: Element | null) {
  if (anterior instanceof HTMLElement && anterior.isConnected && anterior !== document.body) {
    anterior.focus()
    return
  }
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
}
