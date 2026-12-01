import { Explica } from '@/componentes/ui/explica'
import { formatarNumero } from '@/dominio/formato'
import { severidadeEmPalavras } from '@/dominio/ocorrencia'

/** Severidade traduzida, com o número da API em z·s ao lado e o "?" que explica a conta. */
export function SeveridadeDaOs({
  severidade,
  limite,
}: {
  severidade: number
  /** ps.os.severidade-limite, lido da API. */
  limite: number | null | undefined
}) {
  const palavras = severidadeEmPalavras(severidade, limite)
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <strong className="font-semibold">{palavras ?? 'severidade'}</strong>
      <span>
        <span className="valor">{formatarNumero(severidade, 0)}</span> z·s
      </span>
      <Explica chave="severidade" />
    </span>
  )
}
