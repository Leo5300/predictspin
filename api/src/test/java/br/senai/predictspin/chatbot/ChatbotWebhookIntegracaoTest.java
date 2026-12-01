package br.senai.predictspin.chatbot;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Duration;
import java.util.Map;

import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.autoconfigure.web.servlet.MockMvcPrint;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.http.MediaType;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.ResultActions;

import br.senai.predictspin.IntegracaoBase;

/** O webhook de ponta a ponta, com o servidor falso no lugar do Telegram. */
// sem a impressão do MockMvc: ela mostraria o pedido recebido (cabeçalho e corpo) na saída que os testes leem
@AutoConfigureMockMvc(print = MockMvcPrint.NONE)
@ExtendWith(OutputCaptureExtension.class)
class ChatbotWebhookIntegracaoTest extends IntegracaoBase {

    static final TelegramFalso FALSO = new TelegramFalso();
    static final long CHAT = 4242L;
    static final long ESTRANHO = 999888777L;
    private static final String CABECALHO = "X-Telegram-Bot-Api-Secret-Token";

    @DynamicPropertySource
    static void chatbot(DynamicPropertyRegistry r) {
        r.add("ps.chatbot.habilitado", () -> "true");
        r.add("ps.chatbot.token", () -> TelegramFalso.TOKEN);
        r.add("ps.chatbot.webhook-segredo", () -> TelegramFalso.SEGREDO);
        r.add("ps.chatbot.chats", () -> CHAT + ", -100200");
        r.add("ps.chatbot.url", FALSO::url);
        r.add("ps.chatbot.timeout-ms", () -> "3000");
    }

    @AfterAll
    static void parar() {
        FALSO.parar();
    }

    @Autowired
    private ChatbotService chatbot;

    @Autowired
    private ClienteTelegram cliente;

    @BeforeEach
    void preparar() throws InterruptedException {
        assertThat(chatbot.aguardarOcioso(Duration.ofSeconds(15))).isTrue();
        FALSO.limpar();
        chatbot.zerar();
        cliente.zerarContadores();
    }

    private static Map<String, Object> mensagem(long updateId, long chatId, String texto) {
        return Map.of("update_id", updateId, "message", Map.of("message_id", 7,
                "from", Map.of("id", chatId, "first_name", "Nome Que Nao Importa", "username", "usuario_qualquer"),
                "chat", Map.of("id", chatId, "type", "private"), "date", 1_790_000_000, "text", texto));
    }

    private ResultActions webhook(String segredo, Object corpo) throws Exception {
        var req = post("/api/v1/chatbot/telegram").contentType(MediaType.APPLICATION_JSON)
                .content(corpo instanceof String s ? s : json.writeValueAsString(corpo));
        if (segredo != null) {
            req.header(CABECALHO, segredo);
        }
        return mvc.perform(req);
    }

    private void aguardar() throws InterruptedException {
        assertThat(chatbot.aguardarOcioso(Duration.ofSeconds(30))).as("fila do chat esvaziou").isTrue();
    }

    @Test
    void semCabecalhoOuComSegredoErradoResponde401ENadaEProcessado() throws Exception {
        webhook(null, mensagem(1, CHAT, "/ajuda")).andExpect(status().isUnauthorized());
        webhook("segredo-errado", mensagem(1, CHAT, "/ajuda")).andExpect(status().isUnauthorized());
        webhook(TelegramFalso.SEGREDO + "x", mensagem(1, CHAT, "/ajuda")).andExpect(status().isUnauthorized());
        webhook("", mensagem(1, CHAT, "/ajuda")).andExpect(status().isUnauthorized());
        // um JWT de ADMIN não abre o webhook
        mvc.perform(comToken(post("/api/v1/chatbot/telegram"), tokenAdmin()).contentType(MediaType.APPLICATION_JSON)
                .content("{}")).andExpect(status().isUnauthorized());
        // outro método na mesma rota também não passa
        mvc.perform(get("/api/v1/chatbot/telegram").header(CABECALHO, TelegramFalso.SEGREDO))
                .andExpect(status().isForbidden());
        aguardar();
        assertThat(FALSO.pedidos).isEmpty();
        assertThat(chatbot.recebidos()).isZero();
        assertThat(chatbot.ultimoUpdateEm()).isNull();
        // o mesmo update_id, agora com o segredo certo, é novo: nada do que foi recusado contou
        webhook(TelegramFalso.SEGREDO, mensagem(1, CHAT, "/ajuda")).andExpect(status().isOk());
        aguardar();
        assertThat(FALSO.textos()).containsExactly(ComandosChatbot.AJUDA);
        assertThat(chatbot.ultimoUpdateEm()).isNotNull();
    }

    @Test
    void segredoNaoAbreOutrasRotas() throws Exception {
        mvc.perform(get("/api/v1/maquinas").header(CABECALHO, TelegramFalso.SEGREDO))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void chatNaoAutorizadoRecebeRespostaFixaEOChatIdVaiParaOLog(CapturedOutput saida) throws Exception {
        webhook(TelegramFalso.SEGREDO, mensagem(10, ESTRANHO, "/estado")).andExpect(status().isOk());
        webhook(TelegramFalso.SEGREDO, mensagem(11, ESTRANHO, "/alarmes")).andExpect(status().isOk());
        aguardar();
        assertThat(FALSO.pedidos).allMatch(p -> p.chatId() == ESTRANHO);
        assertThat(FALSO.textos()).containsExactly(ChatbotService.NAO_AUTORIZADO, ChatbotService.NAO_AUTORIZADO);
        assertThat(saida).contains("chat_id=" + ESTRANHO)
                .doesNotContain("Nome Que Nao Importa").doesNotContain("usuario_qualquer");
    }

    @Test
    void updateRepetidoEIgnorado() throws Exception {
        for (int i = 0; i < 3; i++) {
            webhook(TelegramFalso.SEGREDO, mensagem(20, CHAT, "/ajuda")).andExpect(status().isOk());
        }
        webhook(TelegramFalso.SEGREDO, mensagem(21, -100200L, "/start@bot_de_teste")).andExpect(status().isOk());
        aguardar();
        assertThat(FALSO.pedidos).hasSize(2);
        assertThat(chatbot.recebidos()).isEqualTo(2);
        assertThat(chatbot.repetidos()).isEqualTo(2);
    }

    @Test
    void soMensagemDeTextoEAtendida() throws Exception {
        webhook(TelegramFalso.SEGREDO, Map.of("update_id", 30,
                "edited_message", Map.of("chat", Map.of("id", CHAT), "text", "/ajuda"))).andExpect(status().isOk());
        webhook(TelegramFalso.SEGREDO, Map.of("update_id", 31,
                "message", Map.of("chat", Map.of("id", CHAT), "sticker", Map.of("emoji", "x"))))
                .andExpect(status().isOk());
        webhook(TelegramFalso.SEGREDO, Map.of("update_id", 32, "message", Map.of("text", "/ajuda")))
                .andExpect(status().isOk());
        webhook(TelegramFalso.SEGREDO, mensagem(33, CHAT, "   ")).andExpect(status().isOk());
        webhook(TelegramFalso.SEGREDO, "{}").andExpect(status().isOk());
        aguardar();
        assertThat(FALSO.pedidos).isEmpty();
    }

    @Test
    void respondeNaHoraMesmoComOTelegramLento(CapturedOutput saida) throws Exception {
        FALSO.modo.set(TelegramFalso.Modo.FORA_DO_AR);
        long inicio = System.nanoTime();
        webhook(TelegramFalso.SEGREDO, mensagem(40, CHAT, "/ajuda")).andExpect(status().isOk());
        webhook(TelegramFalso.SEGREDO, mensagem(41, ESTRANHO, "oi")).andExpect(status().isOk());
        assertThat((System.nanoTime() - inicio) / 1_000_000).as("ms para o 200 das duas chamadas").isLessThan(2500);
        aguardar();
        assertThat(cliente.falhos()).isEqualTo(2);
        assertThat(saida).doesNotContain(TelegramFalso.TOKEN).doesNotContain(TelegramFalso.SEGREDO);
    }

    @Test
    void comandoPeloWebhookConsultaOBanco() throws Exception {
        webhook(TelegramFalso.SEGREDO, mensagem(60, CHAT, "/estado")).andExpect(status().isOk());
        webhook(TelegramFalso.SEGREDO, mensagem(61, CHAT, "/alarmes")).andExpect(status().isOk());
        webhook(TelegramFalso.SEGREDO, mensagem(62, CHAT, "/os")).andExpect(status().isOk());
        aguardar();
        assertThat(FALSO.textos()).containsExactly("TORNO-01 · sem dados: nenhuma janela recebida.",
                ComandosChatbot.SEM_ALARMES, ComandosChatbot.SEM_ORDENS);
    }

    @Test
    void diagnosticoSoAdminSemTokenSegredoNemChatId() throws Exception {
        webhook(TelegramFalso.SEGREDO, mensagem(70, ESTRANHO, "/estado")).andExpect(status().isOk());
        webhook(TelegramFalso.SEGREDO, mensagem(70, ESTRANHO, "/estado")).andExpect(status().isOk());
        aguardar();
        FALSO.modo.set(TelegramFalso.Modo.RECUSA_401);
        webhook(TelegramFalso.SEGREDO, mensagem(71, CHAT, "/ajuda")).andExpect(status().isOk());
        aguardar();

        mvc.perform(get("/api/v1/chatbot/diagnostico")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/v1/chatbot/diagnostico").header(CABECALHO, TelegramFalso.SEGREDO))
                .andExpect(status().isUnauthorized());
        for (String papel : new String[] {"TECNICO", "OPERADOR"}) {
            mvc.perform(comToken(get("/api/v1/chatbot/diagnostico"), tokenDe(papel)))
                    .andExpect(status().isForbidden());
        }
        String texto = mvc.perform(comToken(get("/api/v1/chatbot/diagnostico"), tokenAdmin()))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        assertThat(texto).doesNotContain(TelegramFalso.TOKEN).doesNotContain(TelegramFalso.SEGREDO)
                .doesNotContain(Long.toString(CHAT)).doesNotContain("100200").doesNotContain(Long.toString(ESTRANHO));
        var d = json.readTree(texto);
        assertThat(d.get("habilitado").asBoolean()).isTrue();
        assertThat(d.get("ativo").asBoolean()).isTrue();
        assertThat(d.get("webhook_com_segredo").asBoolean()).isTrue();
        assertThat(d.get("chats_autorizados").asInt()).isEqualTo(2);
        assertThat(d.get("avisar_simulado").asBoolean()).isTrue();
        assertThat(d.get("intervalo_min").asInt()).isEqualTo(15);
        assertThat(d.get("ultimo_update_em").isNull()).isFalse();
        assertThat(d.get("updates_recebidos").asLong()).isEqualTo(2);
        assertThat(d.get("updates_repetidos").asLong()).isEqualTo(1);
        assertThat(d.get("envios_ok").asLong()).isEqualTo(1);
        assertThat(d.get("envios_falha").asLong()).isEqualTo(1);
        assertThat(d.get("descartados_fila_cheia").asLong()).isZero();
    }

    @Test
    void textoQueNaoEComandoPedeAjuda() throws Exception {
        webhook(TelegramFalso.SEGREDO, mensagem(50, CHAT, "bom dia")).andExpect(status().isOk());
        webhook(TelegramFalso.SEGREDO, mensagem(51, CHAT, "/reconhecer 1")).andExpect(status().isOk());
        aguardar();
        assertThat(FALSO.textos()).containsExactly(ComandosChatbot.NAO_ENTENDI, ComandosChatbot.NAO_ENTENDI);
    }
}
