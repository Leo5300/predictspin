/**
 * As ações sobre alarmes e OS, iguais em toda tela: reconhecer (qualquer usuário, segurando o botão),
 * suprimir e cancelar a supressão (só ADMIN), assumir e concluir OS (ADMIN e TECNICO). Quem não pode
 * agir não recebe a função, então o botão não aparece. A API continua sendo quem decide.
 */
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'

import {
  assumirOrdem,
  cancelarSupressao,
  chavesAlarmes,
  concluirOrdem,
  reconhecerAlarme,
  suprimirAlarme,
  type CondicaoEncontrada,
  type RetornoTecnico,
} from '@/api/adaptadores/alarmes'
import { mensagemDoErro } from '@/api/erros'
import { useSessao } from '@/api/sessao'

export type AcoesDoAlarme = {
  aoReconhecer?: (id: number) => void
  /** Só ADMIN. */
  aoSuprimir?: (id: number, motivo: string, minutos: number) => void
  aoCancelarSupressao?: (id: number) => void
}

export type AcoesDaOs = {
  /** Só ADMIN e TECNICO. */
  aoAssumir?: (id: number) => void
  aoConcluir?: (
    id: number,
    retorno: RetornoTecnico,
    comentario: string,
    condicao?: CondicaoEncontrada,
  ) => void
}

export function useAcoesDeAlarme(): AcoesDoAlarme & AcoesDaOs {
  const cliente = useQueryClient()
  const sessao = useSessao()
  const papel = sessao.fase === 'autenticada' ? sessao.usuario.papel : null

  // vale para qualquer tela: listas, os dois detalhes e a visão geral
  const refazer = () => {
    for (const queryKey of [['alarmes'], ['alarme'], ['ordens-servico'], ['ordem-servico']])
      void cliente.invalidateQueries({ queryKey })
  }
  const aoErrar = (erro: unknown) => toast(mensagemDoErro(erro))

  const reconhecer = useMutation({
    mutationFn: reconhecerAlarme,
    onSuccess: refazer,
    onError: aoErrar,
  })
  const suprimir = useMutation({
    mutationFn: (p: { id: number; motivo: string; minutos: number }) =>
      suprimirAlarme(p.id, p.motivo, p.minutos),
    onSuccess: refazer,
    onError: aoErrar,
  })
  const cancelar = useMutation({
    mutationFn: cancelarSupressao,
    onSuccess: refazer,
    onError: aoErrar,
  })
  const assumir = useMutation({ mutationFn: assumirOrdem, onSuccess: refazer, onError: aoErrar })
  const concluir = useMutation({
    mutationFn: (p: Parameters<typeof concluirOrdem>) => concluirOrdem(...p),
    onSuccess: (ordem) => {
      void cliente.invalidateQueries({ queryKey: chavesAlarmes.ordem(ordem.id) })
      refazer()
    },
    onError: aoErrar,
  })

  const admin = papel === 'ADMIN'
  const tecnico = admin || papel === 'TECNICO'
  return {
    aoReconhecer: papel ? (id) => reconhecer.mutate(id) : undefined,
    aoSuprimir: admin
      ? (id, motivo, minutos) => suprimir.mutate({ id, motivo, minutos })
      : undefined,
    aoCancelarSupressao: admin ? (id) => cancelar.mutate(id) : undefined,
    aoAssumir: tecnico ? (id) => assumir.mutate(id) : undefined,
    aoConcluir: tecnico
      ? (id, retorno, comentario, condicao) => concluir.mutate([id, retorno, comentario, condicao])
      : undefined,
  }
}
