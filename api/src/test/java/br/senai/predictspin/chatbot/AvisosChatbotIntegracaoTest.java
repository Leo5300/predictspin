package br.senai.predictspin.chatbot;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

import br.senai.predictspin.AlarmeIntegracaoBase;

/** Avisos automáticos de ponta a ponta: da janela gravada até o servidor falso do Telegram. */
@ExtendWith(OutputCaptureExtension.class)
class AvisosChatbotIntegracaoTest extends AlarmeIntegracaoBase {

    static final TelegramFalso FALSO = new TelegramFalso();
    static final List<Long> CHATS = List.of(111L, -222L);

    @DynamicPropertySource
    static void chatbot(DynamicPropertyRegistry r) {
        r.add("ps.chatbot.habilitado", () -> "true");
        r.add("ps.chatbot.token", () -> TelegramFalso.TOKEN);
        r.add("ps.chatbot.chats", () -> "111,-222");
        r.add("ps.chatbot.url", FALSO::url);
        r.add("ps.chatbot.timeout-ms", () -> "3000");
    }

    @AfterAll
    static void parar() {
        FALSO.parar();
    }

    /** A em ALARME pouco acima do limite (z ≈ 5,5): não abre OS por severidade em poucas janelas. */
    private static final double[] A_ALARME_LEVE = {0.1785, CORTE[1], CORTE[2]};
    /** A em ATENÇÃO (z ≈ 4). */
    private static final double[] A_ATENCAO = {0.168, CORTE[1], CORTE[2]};

    @Autowired
    private AvisosChatbot avisos;

    @Autowired
    private ClienteTelegram cliente;

    private String admin;

    @BeforeEach
    void preparar() throws Exception {
        aguardar();
        admin = tokenAdmin();
        prepararReferencia(admin);
        aguardar();
        FALSO.limpar();
        avisos.zerarContadores();
        cliente.zerarContadores();
    }

    private void aguardar() throws InterruptedException {
        assertThat(avisos.aguardarOcioso(Duration.ofSeconds(60))).as("fila dos avisos esvaziou").isTrue();
    }

    private static Instant agora() {
        return Instant.now().truncatedTo(ChronoUnit.SECONDS);
    }

    private List<String> avisosQueComecamCom(String inicio) {
        return FALSO.textos().stream().filter(t -> t.startsWith(inicio)).toList();
    }

    private List<String> resultados() {
        return jdbc.queryForList("SELECT resultado FROM chatbot_envio ORDER BY id", String.class);
    }

    @Test
    void umAvisoPorOcorrenciaParaCadaChatAutorizado() throws Exception {
        Instant t = enviarSequencia(agora(), 4, 1120, A_ALARME_LEVE);
        aguardar();
        assertThat(FALSO.pedidos).extracting(TelegramFalso.Pedido::chatId).containsExactlyElementsOf(CHATS);
        assertThat(FALSO.textos()).allMatch(x -> x.startsWith("SIMULADO · ALARME · TORNO-01 · ponto A\n")
                && x.endsWith("\nDetalhes: /alarmes"));

        // continua em ALARME, desce para ATENÇÃO e volta a ALARME: o mesmo alerta, nenhum aviso novo
        t = enviarSequencia(t, 4, 1120, A_ALARME_LEVE);
        t = enviarSequencia(t, 5, 1120, new double[] {0.1645, CORTE[1], CORTE[2]});
        assertThat(jdbc.queryForObject("SELECT nivel FROM alerta", String.class)).isEqualTo("atencao");
        enviarSequencia(t, 4, 1120, A_ALARME_LEVE);
        aguardar();
        assertThat(FALSO.pedidos).hasSize(2);
        assertThat(resultados()).containsExactly("enviado");
        assertThat(jdbc.queryForObject("SELECT destinatarios FROM chatbot_envio", Integer.class)).isEqualTo(2);
        assertThat(cliente.enviados()).isEqualTo(2);
        // o chat não mexe na tabela do push
        assertThat(contar("push_envio")).isZero();
    }

    @Test
    void alertaQueAbreEmAtencaoSoAvisaQuandoPiora() throws Exception {
        Instant t = enviarSequencia(agora(), 6, 1120, A_ATENCAO);
        aguardar();
        assertThat(jdbc.queryForObject("SELECT nivel FROM alerta", String.class)).isEqualTo("atencao");
        assertThat(FALSO.pedidos).isEmpty();
        assertThat(contar("chatbot_envio")).isZero();

        enviarSequencia(t, 5, 1120, A_ALARME_LEVE);
        aguardar();
        assertThat(contar("alerta")).isEqualTo(1);
        assertThat(avisosQueComecamCom("SIMULADO · ALARME · ")).hasSize(2);
    }

    /** Zerar a demonstração pode apagar o alerta entre o commit e a vez dele na fila. */
    @Test
    void avisoDeOrigemJaApagadaNaoEEnviado() {
        avisos.processar(new AvisosChatbot.Aviso("alarme", 999_999L, null, true, "texto"));
        assertThat(FALSO.pedidos).isEmpty();
        assertThat(contar("chatbot_envio")).isZero();
    }

    @Test
    void reconhecimentoENormalizacaoNaoAvisam() throws Exception {
        Instant t = enviarSequencia(agora(), 6, 1120, A_ATENCAO);
        long id = jdbc.queryForObject("SELECT id FROM alerta", Long.class);
        mvc.perform(comToken(post("/api/v1/alertas/" + id + "/reconhecer"), admin)).andExpect(status().isOk());
        enviarSequencia(t, 5, 1120, CORTE);
        assertThat(jdbc.queryForObject("SELECT estado FROM alerta", String.class)).isEqualTo("encerrado");
        aguardar();
        assertThat(FALSO.pedidos).isEmpty();
    }

    @Test
    void ensaioDeCondicaoNaoAvisa() throws Exception {
        long ensaio = abrirEnsaio(admin, "T3", "ferramenta_desgastada", 1120, null);
        enviarSequencia(agora(), 6, 1120, A_ALARME_LEVE);
        encerrarEnsaio(admin, ensaio);
        aguardar();
        assertThat(jdbc.queryForObject("SELECT condicao_ensaio FROM alerta", String.class))
                .isEqualTo("ferramenta_desgastada");
        assertThat(FALSO.pedidos).isEmpty();
        assertThat(contar("chatbot_envio")).isZero();
    }

    @Test
    void reaberturaRespeitaOIntervaloPorPontoETipo() throws Exception {
        Instant t = enviarSequencia(agora(), 4, 1120, A_ALARME_LEVE);
        t = enviarSequencia(t, 5, 1120, CORTE);         // normaliza
        t = enviarSequencia(t, 4, 1120, A_ALARME_LEVE); // reabre: alerta novo, mesmo ponto e tipo
        aguardar();
        assertThat(contar("alerta")).isEqualTo(2);
        assertThat(FALSO.pedidos).hasSize(2);
        assertThat(avisos.segurados()).isEqualTo(1);
        assertThat(resultados()).containsExactly("enviado", "intervalo");

        // passados os 15 min (ps.chatbot.intervalo-min), a próxima reabertura volta a avisar
        jdbc.update("UPDATE chatbot_envio SET criado_em = criado_em - interval '16 minutes'");
        t = enviarSequencia(t, 5, 1120, CORTE);
        enviarSequencia(t, 4, 1120, A_ALARME_LEVE);
        aguardar();
        assertThat(contar("alerta")).isEqualTo(3);
        assertThat(FALSO.pedidos).hasSize(4);
    }

    @Test
    void osAbertaEProblemaNoSensorAvisam() throws Exception {
        // A muito acima do limite: alarme e, logo depois, OS por severidade (segundo aviso, de propósito)
        Instant t = enviarSequencia(agora(), 6, 1120, new double[] {SEVERO[0], CORTE[1], CORTE[2]});
        aguardar();
        assertThat(contar("ordem_servico")).isEqualTo(1);
        assertThat(avisosQueComecamCom("SIMULADO · ALARME · TORNO-01 · ponto A")).hasSize(2);
        assertThat(avisosQueComecamCom("SIMULADO · OS ABERTA · TORNO-01 · ponto A\nOS-")).hasSize(2)
                .allMatch(x -> x.endsWith("\nDetalhes: /os"));

        for (int i = 0; i < 7; i++) {
            Map<String, Object> p = janela(DISPOSITIVO_SIM, t, 1120, CORTE[0], CORTE[1], CORTE[2]);
            ((Map<?, ?>) p.get("pontos")).remove("C");
            enviar(DISPOSITIVO_SIM, CHAVE_SIM, p).andExpect(status().isCreated());
            t = t.plusSeconds(5);
        }
        aguardar();
        assertThat(avisosQueComecamCom("SIMULADO · SENSOR · TORNO-01 · ponto C\n"
                + "Problema no sensor, não na máquina: o sensor sumiu")).hasSize(2);
        assertThat(jdbc.queryForList("SELECT tipo FROM chatbot_envio ORDER BY tipo", String.class))
                .containsExactly("alarme", "instrumento", "os");

        // zerar a demonstração (apagar OS e alertas simulados) leva os registros junto
        jdbc.update("DELETE FROM ordem_servico WHERE simulado");
        jdbc.update("DELETE FROM alerta WHERE simulado");
        assertThat(contar("chatbot_envio")).isZero();
    }

    @Test
    void telegramComErroNaoAfetaAAvaliacaoNemOAlarme(CapturedOutput saida) throws Exception {
        FALSO.modo.set(TelegramFalso.Modo.ERRO_500);
        Instant t = enviarSequencia(agora(), 4, 1120, A_ALARME_LEVE);
        aguardar();
        assertThat(jdbc.queryForObject("SELECT nivel FROM alerta", String.class)).isEqualTo("alarme");
        assertThat(estadoDoPonto("A")).isEqualTo(2);
        // uma tentativa e uma nova para cada um dos dois chats
        assertThat(FALSO.pedidos).hasSize(4);
        assertThat(cliente.falhos()).isEqualTo(2);
        assertThat(resultados()).containsExactly("falhou");

        FALSO.modo.set(TelegramFalso.Modo.OK);
        enviarSequencia(t, 1, 1120, A_ALARME_LEVE);
        assertThat(contar("alerta")).isEqualTo(1);
        assertThat(saida).contains("o Telegram respondeu 500").doesNotContain(TelegramFalso.TOKEN);
    }

    @Test
    void telegramForaDoArNaoSeguraAsJanelas(CapturedOutput saida) throws Exception {
        FALSO.modo.set(TelegramFalso.Modo.FORA_DO_AR);
        long inicio = System.nanoTime();
        enviarSequencia(agora(), 6, 1120, A_ALARME_LEVE);
        long ms = (System.nanoTime() - inicio) / 1_000_000;
        assertThat(estadoDoPonto("A")).isEqualTo(2);
        // 2 chats × 2 tentativas × 3 s de tempo limite = 12 s se alguém esperasse o Telegram
        assertThat(ms).as("6 janelas sem esperar o Telegram").isLessThan(10_000);
        aguardar();
        assertThat(resultados()).containsExactly("falhou");
        assertThat(cliente.falhos()).isEqualTo(2);
        assertThat(saida).contains("falha ao chamar o Telegram").doesNotContain(TelegramFalso.TOKEN);
    }
}
