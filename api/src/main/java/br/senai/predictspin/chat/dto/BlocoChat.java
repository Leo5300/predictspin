package br.senai.predictspin.chat.dto;

import java.time.Instant;

import org.springframework.lang.Nullable;

import br.senai.predictspin.chat.TipoBloco;
import io.swagger.v3.oas.annotations.media.Schema;

/**
 * Um bloco da resposta. Só os campos do tipo vêm preenchidos; os outros ficam nulos.
 * Texto de servidor: quem desenha o mostra sempre como texto, nunca como marcação.
 */
@Schema(name = "BlocoChat")
public record BlocoChat(
        TipoBloco tipo,
        @Schema(description = "Texto pronto do bloco (título, aviso, texto simples, descrição do comando, rotação)")
        @Nullable String texto,
        @Schema(description = "Comando que o bloco ensina (tipo comando), ex.: /estado [código]")
        @Nullable String rotulo,
        @Schema(description = "true: o dado do bloco é simulado (o selo SIM aparece)")
        boolean simulado,
        @Nullable String maquina,
        @Schema(example = "A") @Nullable String ponto,
        @Schema(description = "Estado do ponto, da máquina, do alerta ou da OS") @Nullable EstadoChat estado,
        @Schema(description = "Alarme: o nível (ALARME, ATENÇÃO ou SENSOR)") @Nullable EstadoChat nivel,
        @Schema(description = "RMS do ponto em g") @Nullable Double rmsG,
        @Schema(description = "Maior z do ponto contra a referência; nulo sem referência") @Nullable Double zMax,
        @Nullable Double rotacaoRpm,
        @Nullable Integer marchaRpm,
        @Schema(description = "Id do alerta ou da OS: abre o detalhe que já existe") @Nullable Long id,
        @Schema(description = "Número da OS") @Nullable String numero,
        @Schema(description = "Alarme: motivo curto. OS: começo da ação recomendada") @Nullable String motivo,
        @Schema(description = "Quando o dado foi gerado ou chegou à API") @Nullable Instant horaDoDado,
        @Schema(description = "Há quanto tempo, em segundos") @Nullable Long haSegundos) {
}
