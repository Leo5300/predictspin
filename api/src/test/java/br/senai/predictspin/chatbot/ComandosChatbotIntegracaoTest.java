package br.senai.predictspin.chatbot;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Map;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;

import br.senai.predictspin.AlarmeIntegracaoBase;

/** Cada comando contra a API e o banco de verdade: vazio, real, simulado e dado velho. */
class ComandosChatbotIntegracaoTest extends AlarmeIntegracaoBase {

    /** A em ALARME pouco acima do limite (z ≈ 5,5): não abre OS por severidade em poucas janelas. */
    private static final double[] A_ALARME_LEVE = {0.1785, CORTE[1], CORTE[2]};

    @Autowired
    private ComandosChatbot comandos;

    private static Instant agora() {
        return Instant.now().truncatedTo(ChronoUnit.SECONDS);
    }

    /** Faz as janelas parecerem ter chegado à API há mais tempo. */
    private void envelhecerJanelas(boolean simulado, int segundos) {
        jdbc.update("UPDATE janela SET recebido_em = recebido_em - make_interval(secs => ?) WHERE dispositivo_id IN"
                + " (SELECT id FROM dispositivo WHERE simulado = ?)", segundos, simulado);
    }

    @Test
    void semNenhumDado() {
        assertThat(comandos.responder("/estado")).isEqualTo("TORNO-01 · sem dados: nenhuma janela recebida.");
        assertThat(comandos.responder("/alarmes")).isEqualTo("Nenhum alarme em aberto.");
        assertThat(comandos.responder("/os")).isEqualTo("Nenhuma ordem de serviço aberta ou em andamento.");
    }

    @Test
    void ajudaComandoDesconhecidoEMaquinaDesconhecida() {
        for (String texto : new String[] {"/start", "/ajuda", "  /AJUDA  ", "/ajuda@bot_de_teste"}) {
            assertThat(comandos.responder(texto)).as(texto).isEqualTo(ComandosChatbot.AJUDA);
        }
        assertThat(ComandosChatbot.AJUDA).contains("/estado", "/alarmes", "/os", "/ajuda", "só consulta");
        for (String texto : new String[] {"oi", "/reconhecer 1", "/assumir 2", "/concluir 3", "estado", "/"}) {
            assertThat(comandos.responder(texto)).as(texto).isEqualTo("Não entendi. Mande /ajuda.");
        }
        assertThat(comandos.responder("/estado FURADEIRA-9"))
                .startsWith("Não encontrei essa máquina. Cadastradas: ").contains("TORNO-01");
    }

    @Test
    void estadoComDadoRealSemPrefixoEDepoisVelho() throws Exception {
        enviarReal(agora()).andExpect(status().isCreated());
        String r = comandos.responder("/estado torno-01");
        assertThat(r).startsWith("TORNO-01 · SEM AVALIAÇÃO\nRotação 1200 rpm · marcha ")
                .contains("\nA: SEM REFERÊNCIA · RMS 0,100 g\n", "\nB: SEM REFERÊNCIA · RMS 0,200 g\n",
                        "\nC: SEM REFERÊNCIA · RMS 0,050 g\n")
                .containsPattern("\nhá \\d+ s$").doesNotContain("SIMULADO");

        // há janela simulada mais nova: o real continua valendo
        enviarSimulado(agora()).andExpect(status().isCreated());
        assertThat(comandos.responder("/estado")).startsWith("TORNO-01 · SEM AVALIAÇÃO").doesNotContain("SIMULADO");

        envelhecerJanelas(false, 180);
        assertThat(comandos.responder("/estado")).isEqualTo("TORNO-01 · sem dados há 3 min");
    }

    @Test
    void estadoSimuladoMarcadoComReferenciaVelhoETornoParado() throws Exception {
        prepararReferencia(tokenAdmin());
        Instant t = enviarSequencia(agora(), 1, 1120, CORTE);
        String r = comandos.responder("/estado");
        assertThat(r).startsWith("SIMULADO · TORNO-01 · NORMAL\nRotação 1120 rpm · marcha 1120 rpm\n")
                .contains("\nA: NORMAL · RMS 0,140 g\n", "\nB: NORMAL · RMS 0,200 g\n", "\nC: NORMAL · RMS 0,060 g\n")
                .containsPattern("\nhá \\d+ s$");

        envelhecerJanelas(true, 40);
        assertThat(comandos.responder("/estado")).matches("SIMULADO · TORNO-01 · sem dados há 4\\d s");

        enviarSequencia(t, 1, 0, PARADO);
        assertThat(comandos.responder("/estado")).contains("Rotação 0 rpm · torno parado");
    }

    @Test
    void modoRapidoEncurtaOLimiteDoDadoVelho() throws Exception {
        var janela = payload(DISPOSITIVO_REAL, agora());
        janela.put("modo", "rapido");
        enviar(DISPOSITIVO_REAL, CHAVE_REAL, janela).andExpect(status().isCreated());
        envelhecerJanelas(false, 8);
        // 8 s: ainda vale com o modo rápido desligado
        assertThat(comandos.responder("/estado")).doesNotContain("sem dados");
        mvc.perform(comToken(post("/api/v1/maquinas/" + maquinaId + "/modo-rapido"), tokenAdmin()))
                .andExpect(status().isOk());
        assertThat(comandos.responder("/estado")).matches("TORNO-01 · sem dados há \\d+ s");
    }

    @Test
    void estadoEAlarmesComAlarmeEProblemaNoSensor() throws Exception {
        prepararReferencia(tokenAdmin());
        Instant t = enviarSequencia(agora(), 6, 1120, A_ALARME_LEVE);
        assertThat(comandos.responder("/estado")).startsWith("SIMULADO · TORNO-01 · ALARME")
                .contains("A: ALARME · RMS 0,179 g");

        // o sensor C some do envio por 30 s: alerta de instrumento
        for (int i = 0; i < 7; i++) {
            Map<String, Object> p = janela(DISPOSITIVO_SIM, t, 1120, A_ALARME_LEVE[0], CORTE[1], CORTE[2]);
            ((Map<?, ?>) p.get("pontos")).remove("C");
            enviar(DISPOSITIVO_SIM, CHAVE_SIM, p).andExpect(status().isCreated());
            t = t.plusSeconds(5);
        }
        assertThat(comandos.responder("/estado")).contains("\nC: PROBLEMA NO SENSOR\n");
        // e continua marcado quando a janela volta a trazer o ponto, enquanto o alerta estiver ativo
        enviarSequencia(t, 1, 1120, A_ALARME_LEVE);
        assertThat(comandos.responder("/estado")).contains("C: PROBLEMA NO SENSOR · RMS 0,060 g");

        String r = comandos.responder("/alarmes");
        assertThat(r).startsWith("Alarmes em aberto: 2\n\n1. SIMULADO · TORNO-01 · ponto A · ALARME\n"
                        + "ativo, não reconhecido · há ")
                .contains("\n2. SIMULADO · TORNO-01 · ponto C · SENSOR\n")
                .containsPattern("\nA·[^\n;]+ acima do típico")
                .doesNotContain("Sensor C:").doesNotContain("Mostrando");
    }

    @Test
    void alarmesEmAbertoPorPrioridadeEHoraNoMaximoDez() throws Exception {
        prepararReferencia(tokenAdmin());
        enviarSequencia(agora(), 6, 1120, A_ALARME_LEVE);
        long id = jdbc.queryForObject("SELECT id FROM alerta", Long.class);
        // o alarme de alta prioridade é antigo e já reconhecido: pela ordem da listagem ficaria depois dos outros
        jdbc.update("UPDATE alerta SET estado = 'ativo_reconhecido', criado_em = now() - interval '3 days'"
                + " WHERE id = ?", id);
        for (int i = 1; i <= 12; i++) {
            copiarAlerta(id, "normalizado_nao_reconhecido", "baixa", "atencao", true, i + " minutes");
        }
        long suprimido = copiarAlerta(id, "encerrado", "baixa", "atencao", false, "2 days");
        jdbc.update("UPDATE alerta SET estado = 'suprimido', suprimido_ate = now() + interval '1 hour',"
                + " motivo_supressao = 'teste', suprimido_por_id = (SELECT min(id) FROM usuario) WHERE id = ?",
                suprimido);
        copiarAlerta(id, "encerrado", "alta", "alarme", true, "1 minute");

        String r = comandos.responder("/alarmes");
        assertThat(r).startsWith("Alarmes em aberto: 14\n\n1. SIMULADO · TORNO-01 · ponto A · ALARME\n"
                        + "ativo, reconhecido · há 3 d")
                .endsWith("Mostrando 10 de 14. Veja todos no painel.")
                .contains("\n2. SIMULADO · TORNO-01 · ponto A · ATENÇÃO\n"
                        + "voltou ao normal, não reconhecido · há 1 min")
                .contains("\n10. ").doesNotContain("\n11. ").doesNotContain("encerrado");

        // com poucos, aparecem o suprimido e o de dado real, este sem a marca de simulado
        jdbc.update("DELETE FROM alerta WHERE estado = 'normalizado_nao_reconhecido'");
        assertThat(comandos.responder("/alarmes"))
                .contains("\n2. TORNO-01 · ponto A · ATENÇÃO\nsuprimido · há 2 d");
    }

    /** Cópia do alerta com outro estado, prioridade e idade (só para a listagem). */
    private long copiarAlerta(long id, String estado, String prioridade, String nivel, boolean simulado, String idade) {
        return jdbc.queryForObject("""
                INSERT INTO alerta (maquina_id, janela_id, ponto_medicao_id, metrica, valor, desvio_sigma, severidade,
                                    tipo, estado, nivel, pior_nivel, pior_z, explicacao, acao_recomendada,
                                    componente_id, referencia_versao_id, simulado, criado_em, atualizado_em)
                SELECT maquina_id, janela_id, ponto_medicao_id, metrica, valor, desvio_sigma, ?, tipo, ?, ?, ?, pior_z,
                       explicacao, acao_recomendada, componente_id, referencia_versao_id, ?,
                       now() - CAST(? AS interval), now()
                FROM alerta WHERE id = ?
                RETURNING id
                """, Long.class, prioridade, estado, nivel, nivel, simulado, idade, id);
    }

    @Test
    void ordensAbertasEEmAndamentoESemAcaoPeloChat() throws Exception {
        String admin = tokenAdmin();
        prepararReferencia(admin);
        // A muito acima do limite: alarme e, logo depois, OS por severidade
        enviarSequencia(agora(), 6, 1120, new double[] {SEVERO[0], CORTE[1], CORTE[2]});
        long os = jdbc.queryForObject("SELECT id FROM ordem_servico", Long.class);

        assertThat(comandos.responder("/os")).startsWith("Ordens abertas e em andamento: 1\n\n1. SIMULADO · OS-")
                .containsPattern("OS-\\d{4}-\\d{4} · TORNO-01 · ponto A · aberta\n\\S");

        mvc.perform(comToken(post("/api/v1/ordens-servico/" + os + "/assumir"), admin)).andExpect(status().isOk());
        assertThat(comandos.responder("/os")).contains("ponto A · em andamento\n");

        comandos.responder("/concluir " + os);
        assertThat(jdbc.queryForObject("SELECT status FROM ordem_servico WHERE id = ?", String.class, os))
                .isEqualTo("em_andamento");

        mvc.perform(comToken(post("/api/v1/ordens-servico/" + os + "/concluir"), admin)
                .contentType(MediaType.APPLICATION_JSON).content("{\"retorno\":\"confirmada\"}"))
                .andExpect(status().isOk());
        assertThat(comandos.responder("/os")).isEqualTo(ComandosChatbot.SEM_ORDENS);
    }
}
