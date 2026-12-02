import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { RespostaChat } from '@/api/adaptadores/chat'
import {
  BLOCO_BASE,
  CHAT_ALARMES_EXEMPLO,
  CHAT_ESTADO_EXEMPLO,
  CHAT_OS_EXEMPLO,
  CHAT_VELHO_EXEMPLO,
} from '@/galeria/dados'
import { conversaDoUsuario, reiniciarConversa, useConversa } from '@/estado/conversaChat'
import { LIMITES_DE_TESTE } from '@/testes/apiFalsa'
import { montarComRotas } from '@/testes/comRotas'

const sessao = vi.hoisted(() => ({ usuarioId: 1, encerrar: vi.fn() }))

vi.mock('@/api/sessao', async (importar) => ({
  ...(await importar<typeof import('@/api/sessao')>()),
  useSessao: () => ({
    fase: 'autenticada',
    token: 'teste',
    expiraEm: '',
    usuario: {
      id: sessao.usuarioId,
      nome: 'Teste',
      papel: 'OPERADOR',
      email: 't@exemplo.com',
      ativo: true,
    },
  }),
  encerrarSessao: sessao.encerrar,
}))

import { TelaChat } from './TelaChat'

const json = (corpo: unknown, status = 200, cabecalhos: Record<string, string> = {}) =>
  new Response(JSON.stringify(corpo), {
    status,
    headers: { 'Content-Type': 'application/json', ...cabecalhos },
  })

type Resposta = (texto: string) => Response | Promise<Response>

/** A API falsa do chat: limites e a rota de mensagens. Devolve os textos que chegaram a ela. */
function ligar(resposta: Resposta) {
  const textos: string[] = []
  vi.stubGlobal('fetch', async (requisicao: Request) => {
    const caminho = new URL(requisicao.url).pathname
    if (caminho.endsWith('/alarmes/limites')) return json(LIMITES_DE_TESTE)
    if (caminho.endsWith('/chat/mensagens')) {
      const { texto } = JSON.parse(await requisicao.text()) as { texto: string }
      textos.push(texto)
      return resposta(texto)
    }
    return json({ status: 404, mensagem: 'rota não simulada' }, 404)
  })
  return textos
}

const porComando: Record<string, RespostaChat> = {
  '/estado': CHAT_ESTADO_EXEMPLO,
  '/alarmes': CHAT_ALARMES_EXEMPLO,
  '/os': CHAT_OS_EXEMPLO,
}

beforeEach(() => {
  sessao.usuarioId = 1
  sessao.encerrar.mockClear()
  reiniciarConversa()
})
afterEach(() => vi.unstubAllGlobals())

const campo = () => screen.getByRole('textbox', { name: /pergunta ao chat/i })

describe('Chat do painel', () => {
  it('começa vazio, avisa que só consulta e que a conversa some ao recarregar, com 4 atalhos', async () => {
    ligar(() => json(CHAT_ESTADO_EXEMPLO))
    montarComRotas(() => <TelaChat />)
    expect(await screen.findByText(/nenhuma pergunta ainda/i)).toBeInTheDocument()
    expect(screen.getByText(/a conversa some ao recarregar a página/i)).toBeInTheDocument()
    expect(screen.getByText(/o chat só lê: não reconhece alarme/i)).toBeInTheDocument()
    const atalhos = within(screen.getByRole('group', { name: 'Atalhos' })).getAllByRole('button')
    expect(atalhos.map((b) => b.textContent)).toEqual(['/estado', '/alarmes', '/os', '/ajuda'])
    expect(screen.getByRole('log', { name: /conversa com o chat/i })).toHaveAttribute(
      'aria-live',
      'polite',
    )
    expect(screen.getByRole('button', { name: 'Limpar conversa' })).toBeDisabled()
  })

  it('o limite do texto vem da API e Enter envia', async () => {
    const textos = ligar((t) => json(porComando[t] ?? CHAT_ESTADO_EXEMPLO))
    montarComRotas(() => <TelaChat />)
    await waitFor(() => expect(campo()).toHaveAttribute('maxlength', '200'))
    fireEvent.change(campo(), { target: { value: '/estado' } })
    const formulario = campo().closest('form')
    if (!formulario) throw new Error('sem formulário')
    fireEvent.submit(formulario)
    expect(await screen.findByTestId('chat-resposta')).toBeInTheDocument()
    expect(textos).toEqual(['/estado'])
    expect(campo()).toHaveValue('')
  })

  it('atalho /estado: máquina, estados em texto, selo SIM e uma linha por ponto', async () => {
    const textos = ligar((t) => json(porComando[t] ?? CHAT_ESTADO_EXEMPLO))
    montarComRotas(() => <TelaChat />)
    fireEvent.click(await screen.findByRole('button', { name: '/estado' }))
    const resposta = await screen.findByTestId('chat-resposta')
    expect(textos).toEqual(['/estado'])
    expect(within(resposta).getByText('TORNO-01')).toBeInTheDocument()
    expect(within(resposta).getAllByTestId('chat-ponto')).toHaveLength(3)
    expect(within(resposta).getAllByText(/atenção/i).length).toBeGreaterThan(0)
    expect(within(resposta).getAllByText(/sem referência/i).length).toBeGreaterThan(0)
    expect(screen.getAllByText('SIM').length).toBeGreaterThan(0)
    expect(screen.getByText(/grave a referência na tela coleta/i)).toBeInTheDocument()
    // a pergunta da pessoa aparece na conversa
    expect(screen.getByText('Você:')).toBeInTheDocument()
  })

  it('alarme e OS levam ao detalhe que já existe', async () => {
    ligar((t) => json(porComando[t] ?? CHAT_ESTADO_EXEMPLO))
    montarComRotas(() => <TelaChat />)
    fireEvent.click(await screen.findByRole('button', { name: '/alarmes' }))
    const alarme = await screen.findByRole('link', { name: /abrir o alarme 66/i })
    expect(alarme).toHaveAttribute('href', '/alarmes/66')
    expect(screen.getAllByTestId('chat-alarme')).toHaveLength(2)
    expect(screen.getByText('o sensor sumiu do envio há 30 s')).toBeInTheDocument()
    // lista cortada: o aviso e o caminho para a lista inteira
    expect(screen.getByText(/mostrando 10 de 12/i)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /ver todos/i })).toHaveAttribute(
      'href',
      '/alarmes?aba=ativos',
    )

    fireEvent.click(screen.getByRole('button', { name: '/os' }))
    const os = await screen.findByRole('link', { name: /OS-2026-0027/ })
    expect(os).toHaveAttribute('href', '/ordens/27')
  })

  it('vazio honesto: nenhum alarme em aberto', async () => {
    ligar(() =>
      json({
        comando: 'alarmes',
        gerado_em: '2026-11-12T10:00:00Z',
        ha_dado_simulado: false,
        blocos: [
          {
            ...BLOCO_BASE,
            tipo: 'texto',
            texto: 'Nenhum alarme em aberto.',
            simulado: false,
          },
        ],
      } satisfies RespostaChat),
    )
    montarComRotas(() => <TelaChat />)
    fireEvent.click(await screen.findByRole('button', { name: '/alarmes' }))
    expect(await screen.findByText('Nenhum alarme em aberto.')).toBeInTheDocument()
    expect(screen.queryByText('SIM')).not.toBeInTheDocument()
  })

  it('dado velho: sem valor nenhum e com o que fazer', async () => {
    ligar(() => json(CHAT_VELHO_EXEMPLO))
    montarComRotas(() => <TelaChat />)
    fireEvent.click(await screen.findByRole('button', { name: '/estado' }))
    expect(await screen.findByText('sem dados há 3 min')).toBeInTheDocument()
    expect(screen.queryByTestId('chat-ponto')).not.toBeInTheDocument()
    expect(screen.getByText(/confira se o dispositivo está ligado e na rede/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /dado velho/i })).toBeInTheDocument()
  })

  it('texto do servidor com marcação aparece como texto, nunca como HTML', async () => {
    const perigoso = '<img src=x onerror="alert(1)"><b>negrito</b>'
    ligar(() =>
      json({
        ...CHAT_ALARMES_EXEMPLO,
        blocos: [
          {
            ...BLOCO_BASE,
            tipo: 'alarme',
            id: 66,
            maquina: 'TORNO-01',
            ponto: 'A',
            nivel: { texto: 'ALARME', codigo: 'alarme' },
            estado: { texto: 'ativo, não reconhecido', codigo: 'ativo_nao_reconhecido' },
            motivo: perigoso,
            ha_segundos: 5,
          },
          { ...BLOCO_BASE, tipo: 'titulo', texto: '<script>x</script>' },
        ],
      } satisfies RespostaChat),
    )
    const { container } = montarComRotas(() => <TelaChat />)
    fireEvent.click(await screen.findByRole('button', { name: '/alarmes' }))
    expect(await screen.findByText(perigoso)).toBeInTheDocument()
    expect(screen.getByText('<script>x</script>')).toBeInTheDocument()
    expect(container.querySelector('img')).toBeNull()
    expect(container.querySelector('b')).toBeNull()
    expect(container.querySelector('script')).toBeNull()
  })

  it('sem conexão: diz o que houve e permite tentar de novo', async () => {
    let falhar = true
    ligar((t) => {
      if (falhar) throw new TypeError('Failed to fetch')
      return json(porComando[t] ?? CHAT_ESTADO_EXEMPLO)
    })
    montarComRotas(() => <TelaChat />)
    fireEvent.click(await screen.findByRole('button', { name: '/estado' }))
    expect(await screen.findByText('Não foi possível falar com a API.')).toBeInTheDocument()
    falhar = false
    fireEvent.click(screen.getByRole('button', { name: 'Tentar de novo' }))
    expect(await screen.findAllByTestId('chat-ponto')).toHaveLength(3)
  })

  it('429: mostra quanto esperar e segura o envio', async () => {
    ligar(() =>
      json({ status: 429, mensagem: 'Muitas mensagens em pouco tempo. Espere 42 s.' }, 429, {
        'Retry-After': '42',
      }),
    )
    montarComRotas(() => <TelaChat />)
    fireEvent.click(await screen.findByRole('button', { name: '/estado' }))
    expect(await screen.findByText(/espere 42 s/i)).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: /aguarde 4\d s/i })).toBeDisabled()
    expect(screen.getByRole('button', { name: '/alarmes' })).toBeDisabled()
  })

  it('401: a sessão é encerrada pelo cliente da API (volta ao login)', async () => {
    ligar(() => json({ status: 401, mensagem: 'Autenticação necessária' }, 401))
    montarComRotas(() => <TelaChat />)
    fireEvent.click(await screen.findByRole('button', { name: '/estado' }))
    await waitFor(() => expect(sessao.encerrar).toHaveBeenCalled())
  })

  it('limpar conversa apaga tudo, e outra pessoa nunca vê a conversa anterior', async () => {
    ligar(() => json(CHAT_ESTADO_EXEMPLO))
    montarComRotas(() => <TelaChat />)
    fireEvent.click(await screen.findByRole('button', { name: '/estado' }))
    await screen.findByTestId('chat-resposta')
    fireEvent.click(screen.getByRole('button', { name: 'Limpar conversa' }))
    expect(screen.queryByTestId('chat-resposta')).not.toBeInTheDocument()
    expect(screen.getByText(/nenhuma pergunta ainda/i)).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: '/estado' }))
    await screen.findByTestId('chat-resposta')
    const lida: { quantas: number } = { quantas: 0 }
    function Espia() {
      lida.quantas = useConversa().mensagens.length
      return null
    }
    montarComRotas(() => <Espia />)
    await waitFor(() => expect(lida.quantas).toBe(2))
    conversaDoUsuario(2)
    await waitFor(() => expect(lida.quantas).toBe(0))
  })
})
