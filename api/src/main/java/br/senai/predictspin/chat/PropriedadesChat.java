package br.senai.predictspin.chat;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

/**
 * Limites do chat do painel e do app. PROPOSTA a confirmar no uso real (o uso previsto é de no máximo 4 pessoas).
 *
 * @param textoMax        tamanho máximo do texto da mensagem, em caracteres
 * @param mensagens       quantas mensagens cada usuário pode mandar dentro da janela
 * @param janelaS         tamanho da janela do limite de mensagens, em segundos
 */
@ConfigurationProperties("ps.chat")
public record PropriedadesChat(
        @DefaultValue("200") int textoMax,
        @DefaultValue("20") int mensagens,
        @DefaultValue("60") int janelaS) {
}
