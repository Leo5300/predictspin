package br.senai.predictspin.chat.dto;

import io.swagger.v3.oas.annotations.media.Schema;

/**
 * Um estado em texto e em código. A cor e a forma são decididas por quem desenha; o texto sempre acompanha.
 * Códigos de ponto e máquina: normal, atencao, alarme, sensor, sem_referencia, sem_referencia_completa,
 * calibracao_diferente, nao_avaliavel, sem_avaliacao, sem_leitura, sem_dados. Códigos de alerta: os estados
 * ISA-18.2 (ativo_nao_reconhecido, ativo_reconhecido, normalizado_nao_reconhecido, encerrado, suprimido).
 * Códigos de OS: aberta, em_andamento, concluida, cancelada.
 */
@Schema(name = "EstadoChat")
public record EstadoChat(
        @Schema(example = "ATENÇÃO") String texto,
        @Schema(example = "atencao") String codigo) {
}
