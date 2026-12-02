package br.senai.predictspin.chat.dto;

import java.time.Instant;
import java.util.List;

import org.springframework.lang.Nullable;

import br.senai.predictspin.chat.ComandoChat;
import io.swagger.v3.oas.annotations.media.Schema;

/** Resposta do chat: o comando reconhecido (nulo se não entendeu) e os blocos, na ordem de leitura. */
@Schema(name = "RespostaChat")
public record RespostaChat(
        @Nullable ComandoChat comando,
        List<BlocoChat> blocos,
        Instant geradoEm,
        @Schema(description = "true: algum bloco é de dado simulado") boolean haDadoSimulado) {
}
