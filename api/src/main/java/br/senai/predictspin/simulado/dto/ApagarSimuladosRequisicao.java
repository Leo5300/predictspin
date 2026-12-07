package br.senai.predictspin.simulado.dto;

import jakarta.validation.constraints.NotBlank;

import io.swagger.v3.oas.annotations.media.Schema;

/** Pedido para apagar todo o dado simulado: só vale com a confirmação escrita. */
public record ApagarSimuladosRequisicao(
        @Schema(example = "APAGAR SIMULADOS", description = "Tem de ser exatamente \"APAGAR SIMULADOS\"")
        @NotBlank String confirmacao) {
}
