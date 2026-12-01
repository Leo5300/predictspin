package br.senai.predictspin.chatbot;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Duration;
import java.time.Instant;

import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

import br.senai.predictspin.IntegracaoBase;

/**
 * Habilitado mas sem token: o módulo não sobe e o resto da API funciona. Os valores vazios são o que chega quando
 * as variáveis existem em branco no .env.
 */
class ChatbotDesligadoIntegracaoTest extends IntegracaoBase {

    static final TelegramFalso FALSO = new TelegramFalso();

    @DynamicPropertySource
    static void semToken(DynamicPropertyRegistry r) {
        r.add("ps.chatbot.habilitado", () -> "true");
        r.add("ps.chatbot.token", () -> "");
        r.add("ps.chatbot.webhook-segredo", () -> TelegramFalso.SEGREDO);
        r.add("ps.chatbot.chats", () -> "4242");
        r.add("ps.chatbot.url", FALSO::url);
    }

    @AfterAll
    static void parar() {
        FALSO.parar();
    }

    @Autowired
    private PropriedadesChatbot prop;

    @Autowired
    private ChatbotService chatbot;

    @Test
    void semTokenOWebhookRecusaEAApiSegueNormal() throws Exception {
        assertThat(prop.ativo()).isFalse();
        mvc.perform(post("/api/v1/chatbot/telegram").contentType(MediaType.APPLICATION_JSON)
                        .header("X-Telegram-Bot-Api-Secret-Token", TelegramFalso.SEGREDO)
                        .content("{\"update_id\":1,\"message\":{\"chat\":{\"id\":4242},\"text\":\"/ajuda\"}}"))
                .andExpect(status().isUnauthorized());
        assertThat(chatbot.aguardarOcioso(Duration.ofSeconds(5))).isTrue();
        assertThat(FALSO.pedidos).isEmpty();
        assertThat(chatbot.recebidos()).isZero();
        enviarSimulado(Instant.now()).andExpect(status().isCreated());
        mvc.perform(comToken(get("/api/v1/maquinas"), tokenAdmin())).andExpect(status().isOk());
        var d = corpo(mvc.perform(comToken(get("/api/v1/chatbot/diagnostico"), tokenAdmin()))
                .andExpect(status().isOk()));
        assertThat(d.get("habilitado").asBoolean()).isTrue();
        assertThat(d.get("ativo").asBoolean()).isFalse();
        assertThat(d.get("chats_autorizados").asInt()).isEqualTo(1);
        assertThat(d.get("ultimo_update_em").isNull()).isTrue();
        assertThat(d.get("envios_ok").asLong() + d.get("envios_falha").asLong()).isZero();
    }
}
