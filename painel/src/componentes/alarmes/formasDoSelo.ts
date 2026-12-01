import type { EstadoDoSelo } from '@/dominio/ocorrencia'

/**
 * Uma forma por estado (ISA-101: o estado se lê sem a cor). Cada forma é uma lista de caminhos num
 * quadro de 24 × 24; caminhos com buraco usam a regra par-ímpar.
 *   alarme = losango · atenção = triângulo · instrumento = hexágono · normalizado = anel ·
 *   suprimido = anel cortado · encerrado = disco · aberta = quadrado vazado · assumida = quadrado meio
 *   cheio · concluída = quadrado com ✓ · cancelada = quadrado com ×
 */
const ANEL = 'M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18Zm0 3.5a5.5 5.5 0 1 1 0 11a5.5 5.5 0 0 1 0-11Z'
const QUADRADO_VAZADO = 'M3 3h18v18H3Z M6 6v12h12V6Z'

export const CAMINHOS_DO_SELO: Record<EstadoDoSelo, readonly string[]> = {
  alarme: ['M12 1.5 22.5 12 12 22.5 1.5 12Z'],
  atencao: ['M12 2.5 22.5 21h-21Z'],
  instrumento: ['M7 3h10l5 9-5 9H7l-5-9Z'],
  normalizado: [ANEL],
  suprimido: [ANEL, 'M4.6 17.1 17.1 4.6l2.3 2.3L6.9 19.4Z'],
  encerrado: ['M12 4a8 8 0 1 0 0 16a8 8 0 0 0 0-16Z'],
  aberta: [QUADRADO_VAZADO],
  assumida: [QUADRADO_VAZADO, 'M6 6h6v12H6Z'],
  concluida: ['M3 3h18v18H3Z M10.2 17.4 5.6 12.8l2.1-2.1 2.5 2.5 6.1-6.3 2.1 2.1Z'],
  cancelada: [
    QUADRADO_VAZADO,
    'M7.8 9.2 9.2 7.8 12 10.6l2.8-2.8 1.4 1.4L13.4 12l2.8 2.8-1.4 1.4L12 13.4l-2.8 2.8-1.4-1.4L10.6 12Z',
  ],
}
