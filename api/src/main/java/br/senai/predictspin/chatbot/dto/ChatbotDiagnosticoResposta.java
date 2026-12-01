package br.senai.predictspin.chatbot.dto;

import java.time.Instant;

import org.springframework.lang.Nullable;

import io.swagger.v3.oas.annotations.media.Schema;

/** Situação do chat do Telegram desde que a API iniciou (só ADMIN). Sem token, segredo nem chat_id. */
public record ChatbotDiagnosticoResposta(
        @Schema(description = "ps.chatbot.habilitado") boolean habilitado,
        @Schema(description = "Habilitado e com o token do bot: o módulo está de pé") boolean ativo,
        @Schema(description = "TELEGRAM_WEBHOOK_SEGREDO definido; sem ele o webhook recusa tudo")
        boolean webhookComSegredo,
        @Schema(description = "Quantos chat_id há em CHATBOT_CHATS") int chatsAutorizados,
        @Schema(description = "ps.chatbot.avisar-simulado") boolean avisarSimulado,
        @Schema(description = "ps.chatbot.intervalo-min") int intervaloMin,
        @Schema(description = "Início da contagem (subida da API)") Instant desde,
        @Schema(description = "Quando chegou a última atualização aceita pelo webhook") @Nullable
        Instant ultimoUpdateEm,
        @Schema(description = "Atualizações aceitas, sem contar as repetidas") long updatesRecebidos,
        @Schema(description = "Atualizações ignoradas por update_id repetido") long updatesRepetidos,
        @Schema(description = "Mensagens que o Telegram aceitou (respostas e avisos)") long enviosOk,
        @Schema(description = "Mensagens recusadas ou que não chegaram ao Telegram") long enviosFalha,
        @Schema(description = "Avisos não enviados porque o mesmo ponto e tipo teve aviso há menos de intervalo_min")
        long avisosSeguradosPeloIntervalo,
        @Schema(description = "Itens descartados porque uma fila do chat estava cheia") long descartadosFilaCheia) {
}
