import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { severidadeEmPalavras } from '@/dominio/ocorrencia'

import { FormularioDeConclusao } from './FormularioDeConclusao'

describe('Concluir OS', () => {
  it('desabilitado diz o que falta, ligado ao botão para o leitor de tela', () => {
    render(<FormularioDeConclusao aoConcluir={() => undefined} />)
    const botao = screen.getByRole('button', { name: 'Concluir OS' })
    expect(botao).toBeDisabled()
    const aviso = screen.getByText('Para concluir, falta: escolha confirmada ou rejeitada.')
    expect(botao).toHaveAttribute('aria-describedby', aviso.id)
  })

  it('escolhido o retorno, habilita, o aviso some e envia o que foi preenchido', () => {
    const aoConcluir = vi.fn()
    render(<FormularioDeConclusao aoConcluir={aoConcluir} />)
    fireEvent.click(screen.getByRole('radio', { name: /rejeitada:\s*falso positivo/ }))
    const botao = screen.getByRole('button', { name: 'Concluir OS' })
    expect(botao).toBeEnabled()
    expect(screen.queryByText(/Para concluir, falta/)).not.toBeInTheDocument()
    fireEvent.change(screen.getByRole('textbox', { name: 'Comentário (opcional)' }), {
      target: { value: 'nada encontrado' },
    })
    fireEvent.change(screen.getByRole('combobox', { name: 'Condição encontrada (opcional)' }), {
      target: { value: 'normal' },
    })
    fireEvent.click(botao)
    expect(aoConcluir).toHaveBeenCalledWith('rejeitada', 'nada encontrado', 'normal')
  })

  it('as escolhas são botões de 56 px e dois formulários abertos não se misturam', () => {
    render(
      <>
        <FormularioDeConclusao aoConcluir={() => undefined} />
        <FormularioDeConclusao aoConcluir={() => undefined} />
      </>,
    )
    const [primeiro, segundo] = screen.getAllByRole('radio', { name: /confirmada/ })
    expect(primeiro?.closest('label')?.className).toContain('min-h-14')
    expect(primeiro?.getAttribute('name')).not.toBe(segundo?.getAttribute('name'))
    if (!primeiro || !segundo) throw new Error('faltou um dos formulários')
    fireEvent.click(primeiro)
    fireEvent.click(segundo)
    expect(primeiro).toBeChecked()
    expect(segundo).toBeChecked()
  })
})

describe('severidade traduzida só com o limite da API', () => {
  it('alta a partir do limite; abaixo dele diz isso; sem o limite, só o número', () => {
    expect(severidadeEmPalavras(600, 600)).toBe('severidade alta')
    expect(severidadeEmPalavras(107_100, 600)).toBe('severidade alta')
    expect(severidadeEmPalavras(163, 600)).toBe('severidade abaixo do limite')
    expect(severidadeEmPalavras(163, undefined)).toBeNull()
  })
})
