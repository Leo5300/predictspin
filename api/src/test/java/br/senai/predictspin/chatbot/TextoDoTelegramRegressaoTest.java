package br.senai.predictspin.chatbot;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.time.temporal.ChronoUnit;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import br.senai.predictspin.AlarmeIntegracaoBase;

/**
 * Trava o texto exato que o Telegram recebe em cada comando e em cada situação (vazio, sem referência, normal,
 * atenção, alarme, sensor com problema, dado velho, simulado). Os textos esperados foram gravados da saída
 * ANTES de o texto passar a vir dos blocos do núcleo do chat: se algum mudar, o Telegram mudou.
 * Só o tempo ("há 7 s") e o número da OS (ano e sequência) são normalizados, porque dependem do relógio.
 */
class TextoDoTelegramRegressaoTest extends AlarmeIntegracaoBase {

    private static final String AJUDA = """
            PredictSpin: monitoramento de vibração. Este chat só consulta; não reconhece, não assume e não conclui nada.
            Com o chat autorizado, chegam avisos de alarme, de OS aberta e de problema no sensor.

            /estado [código]: máquina agora (ex.: /estado TORNO-01)
            /alarmes: alarmes em aberto
            /os: ordens de serviço abertas e em andamento
            /ajuda: esta mensagem""";

    @Autowired
    private ComandosChatbot comandos;

    private static Instant agora() {
        return Instant.now().truncatedTo(ChronoUnit.SECONDS);
    }

    private String telegram(String texto) {
        return comandos.responder(texto).replaceAll("há \\d+ (s|min|h|d)", "há <T>")
                .replaceAll("OS-\\d{4}-\\d{4}", "OS-<N>");
    }

    private void envelhecerJanelas(boolean simulado, int segundos) {
        jdbc.update("UPDATE janela SET recebido_em = recebido_em - make_interval(secs => ?) WHERE dispositivo_id IN"
                + " (SELECT id FROM dispositivo WHERE simulado = ?)", segundos, simulado);
    }

    @Test
    void ajudaEComandoDesconhecido() {
        for (String texto : new String[] {"/start", "/ajuda", "  /AJUDA  ", "/ajuda@bot_de_teste"}) {
            assertThat(telegram(texto)).as(texto).isEqualTo(AJUDA);
        }
        for (String texto : new String[] {"oi", "/reconhecer 1", "estado", "/"}) {
            assertThat(telegram(texto)).as(texto).isEqualTo("Não entendi. Mande /ajuda.");
        }
    }

    @Test
    void vazio() {
        assertThat(telegram("/estado")).isEqualTo("TORNO-01 · sem dados: nenhuma janela recebida.");
        assertThat(telegram("/estado FURADEIRA-9")).isEqualTo("Não encontrei essa máquina. Cadastradas: TORNO-01.");
        assertThat(telegram("/alarmes")).isEqualTo("Nenhum alarme em aberto.");
        assertThat(telegram("/os")).isEqualTo("Nenhuma ordem de serviço aberta ou em andamento.");
    }

    @Test
    void semReferenciaComDadoReal() throws Exception {
        enviarReal(agora());
        assertThat(telegram("/estado")).isEqualTo("""
                TORNO-01 · SEM AVALIAÇÃO
                Rotação 1200 rpm · marcha 1120 rpm
                A: SEM REFERÊNCIA · RMS 0,100 g
                B: SEM REFERÊNCIA · RMS 0,200 g
                C: SEM REFERÊNCIA · RMS 0,050 g
                há <T>""");
        envelhecerJanelas(false, 180);
        assertThat(telegram("/estado")).isEqualTo("TORNO-01 · sem dados há <T>");
    }

    @Test
    void normalSimuladoETornoParado() throws Exception {
        prepararReferencia(tokenAdmin());
        Instant t = enviarSequencia(agora(), 1, 1120, CORTE);
        assertThat(telegram("/estado")).isEqualTo("""
                SIMULADO · TORNO-01 · NORMAL
                Rotação 1120 rpm · marcha 1120 rpm
                A: NORMAL · RMS 0,140 g
                B: NORMAL · RMS 0,200 g
                C: NORMAL · RMS 0,060 g
                há <T>""");
        enviarSequencia(t, 1, 0, PARADO);
        assertThat(telegram("/estado")).startsWith("SIMULADO · TORNO-01 · NORMAL\nRotação 0 rpm · torno parado\n");
        envelhecerJanelas(true, 40);
        assertThat(telegram("/estado")).isEqualTo("SIMULADO · TORNO-01 · sem dados há <T>");
    }

    @Test
    void atencao() throws Exception {
        prepararReferencia(tokenAdmin());
        enviarSequencia(agora(), 6, 1120, new double[] {0.165, CORTE[1], CORTE[2]});
        assertThat(telegram("/estado")).isEqualTo("""
                SIMULADO · TORNO-01 · ATENÇÃO
                Rotação 1120 rpm · marcha 1120 rpm
                A: ATENÇÃO · RMS 0,165 g
                B: NORMAL · RMS 0,200 g
                C: NORMAL · RMS 0,060 g
                há <T>""");
        assertThat(telegram("/alarmes")).startsWith("Alarmes em aberto: 1\n\n1. SIMULADO · TORNO-01 · ponto A · ATENÇÃO\n"
                + "ativo, não reconhecido · há <T>\n");
    }

    @Test
    void alarmeEOrdemDeServico() throws Exception {
        prepararReferencia(tokenAdmin());
        enviarSequencia(agora(), 6, 1120, new double[] {SEVERO[0], CORTE[1], CORTE[2]});
        assertThat(telegram("/estado")).startsWith("SIMULADO · TORNO-01 · ALARME\nRotação 1120 rpm · marcha 1120 rpm\n"
                + "A: ALARME · RMS 0,600 g\n");
        String alarmes = telegram("/alarmes");
        assertThat(alarmes).isEqualTo(ESPERADO_ALARMES);
        assertThat(telegram("/os")).isEqualTo(ESPERADO_OS);
    }

    /** Gravados da saída do código de antes da refatoração (commit 6e2a77b). */
    private static final String ESPERADO_ALARMES = """
            Alarmes em aberto: 1

            1. SIMULADO · TORNO-01 · ponto A · ALARME
            ativo, não reconhecido · há <T>
            A·2X 65,7σ acima do típico da marcha 1120""";
    private static final String ESPERADO_OS = """
            Ordens abertas e em andamento: 1

            1. SIMULADO · OS-<N> · TORNO-01 · ponto A · aberta
            Conferir com o técnico o alinhamento e o aperto do conjunto do cabeçote e da placa.""";
}
