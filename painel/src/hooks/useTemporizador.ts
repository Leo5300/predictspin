import { useEffect, useRef, useState } from 'react'

/**
 * Contagem regressiva que pausa. Devolve os segundos que faltam (para mostrar) e chama {@code aoAcabar}
 * uma vez. Mudar {@code reinicio} recomeça do zero; duração 0 não conta.
 */
export function useTemporizador({
  duracaoS,
  reinicio,
  pausado,
  aoAcabar,
}: {
  duracaoS: number
  reinicio: string
  pausado: boolean
  aoAcabar: () => void
}): number {
  const [contagem, setContagem] = useState({ reinicio, restanteMs: duracaoS * 1000 })
  const restanteMs = contagem.reinicio === reinicio ? contagem.restanteMs : duracaoS * 1000
  const acabar = useRef(aoAcabar)
  useEffect(() => {
    acabar.current = aoAcabar
  })
  const restante = useRef({ reinicio, ms: duracaoS * 1000 })

  useEffect(() => {
    if (restante.current.reinicio !== reinicio) restante.current = { reinicio, ms: duracaoS * 1000 }
    if (duracaoS <= 0 || pausado) return
    const inicio = performance.now()
    const base = restante.current.ms
    const falta = () => Math.max(0, base - (performance.now() - inicio))
    const fim = setTimeout(() => {
      restante.current.ms = 0
      acabar.current()
    }, base)
    // o número na tela anda de segundo em segundo
    const passo = setInterval(() => setContagem({ reinicio, restanteMs: falta() }), 250)
    return () => {
      clearTimeout(fim)
      clearInterval(passo)
      restante.current.ms = falta()
    }
  }, [duracaoS, pausado, reinicio])

  return Math.ceil(restanteMs / 1000)
}
