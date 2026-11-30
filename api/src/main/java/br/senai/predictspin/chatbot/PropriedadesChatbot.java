package br.senai.predictspin.chatbot;

import java.util.Collections;
import java.util.LinkedHashSet;
import java.util.Set;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

/**
 * Chat do Telegram (docs/chatbot.md). Desligado por padrão; o módulo só fica ativo com {@code habilitado} e
 * com o token do bot.
 *
 * @param habilitado      liga o módulo
 * @param token           TELEGRAM_BOT_TOKEN (segredo): vai na URL da API do Telegram, que por isso nunca é
 *                        registrada
 * @param webhookSegredo  TELEGRAM_WEBHOOK_SEGREDO (segredo): o mesmo secret_token do setWebhook; sem ele o
 *                        webhook recusa tudo
 * @param chats           CHATBOT_CHATS: chat_id autorizados, separados por vírgula
 * @param url             endereço da API do Telegram (os testes apontam para um servidor falso)
 * @param timeoutMs       tempo limite de cada chamada ao Telegram (conexão e resposta)
 * @param avisarSimulado  avisa também alarme e OS de dado simulado (sempre marcados como SIMULADO)
 * @param intervaloMin    no máximo um aviso por ponto e tipo (alarme, os, instrumento) neste intervalo
 * @param filaMax         itens esperando cada thread do chat; cheia, o item é descartado (contado)
 */
@ConfigurationProperties("ps.chatbot")
public record PropriedadesChatbot(
        @DefaultValue("false") Boolean habilitado,
        @DefaultValue("") String token,
        @DefaultValue("") String webhookSegredo,
        @DefaultValue("") String chats,
        @DefaultValue("https://api.telegram.org") String url,
        @DefaultValue("5000") int timeoutMs,
        @DefaultValue("true") boolean avisarSimulado,
        @DefaultValue("15") int intervaloMin,
        @DefaultValue("200") int filaMax) {

    private static final Logger LOG = LoggerFactory.getLogger(PropriedadesChatbot.class);

    public PropriedadesChatbot {
        // Boolean e não boolean: a variável declarada em branco chega como nulo, que vale desligado
        habilitado = habilitado != null && habilitado;
        token = token == null ? "" : token.trim();
        webhookSegredo = webhookSegredo == null ? "" : webhookSegredo.trim();
        chats = chats == null ? "" : chats.trim();
    }

    /** Ligado e com token: sem isso o módulo não recebe, não consulta e não envia nada. */
    public boolean ativo() {
        return habilitado && !token.isEmpty();
    }

    public boolean temSegredo() {
        return !webhookSegredo.isEmpty();
    }

    /** Os chat_id de CHATBOT_CHATS; item que não é número é ignorado, com aviso no log. */
    public Set<Long> chatsAutorizados() {
        Set<Long> ids = new LinkedHashSet<>();
        for (String item : chats.split(",")) {
            if (item.isBlank()) {
                continue;
            }
            try {
                ids.add(Long.parseLong(item.trim()));
            } catch (NumberFormatException e) {
                LOG.warn("Chatbot: um item de CHATBOT_CHATS não é um número e foi ignorado");
            }
        }
        return Collections.unmodifiableSet(ids);
    }

    /** Sem token, segredo nem chat_id: um record mostraria tudo se alguém o registrasse. */
    @Override
    public String toString() {
        return "PropriedadesChatbot[habilitado=" + habilitado + ", ativo=" + ativo() + "]";
    }
}
