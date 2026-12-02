package br.senai.predictspin.chat.dto;

import io.swagger.v3.oas.annotations.media.Schema;

/** Texto digitado no chat. O tamanho máximo vem de ps.chat.texto-max (rota de limites). */
@Schema(name = "MensagemChatRequisicao")
public record MensagemChatRequisicao(
        @Schema(example = "/estado") String texto) {
}
