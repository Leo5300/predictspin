package br.senai.predictspin.simulado.dto;

import io.swagger.v3.oas.annotations.media.Schema;

/** O que foi (ou seria) apagado do dado simulado. */
public record ContagemSimuladosResposta(
        @Schema(description = "Janelas dos dispositivos simulados (com telemetria, leituras, avaliações e inferências)")
        long janelas,
        @Schema(description = "Ensaios simulados (com eventos e alterações)") long ensaios,
        @Schema(description = "Alertas simulados (com histórico)") long alertas,
        @Schema(description = "Ordens de serviço simuladas") long ordensServico,
        @Schema(description = "Linhas de severidade acumulada simulada (por ponto e dia)") long severidades,
        @Schema(description = "Estados de ponto simulados (a API recria NORMAL na próxima janela)") long estadosPonto,
        @Schema(description = "true: os números são do que foi apagado; false: do que seria apagado")
        boolean apagado,
        @Schema(description = "Resumo em português") String mensagem) {
}
