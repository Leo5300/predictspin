package br.senai.predictspin.chatbot.dto;

import io.swagger.v3.oas.annotations.media.Schema;

/**
 * O pedaço do "Update" do Telegram que a API usa. Todo o resto (nome, usuário, foto) é descartado na leitura:
 * do usuário só o chat_id interessa.
 */
public record AtualizacaoTelegramRequisicao(
        @Schema(description = "Identificador da atualização; repetido é ignorado") Long updateId,
        @Schema(description = "Mensagem nova; outros tipos de atualização não são tratados") Mensagem message) {

    @Schema(name = "TelegramMensagemRequisicao")
    public record Mensagem(Chat chat, String text) {
    }

    @Schema(name = "TelegramChatRequisicao")
    public record Chat(Long id) {
    }
}
