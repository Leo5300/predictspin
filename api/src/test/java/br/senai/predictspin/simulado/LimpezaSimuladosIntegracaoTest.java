package br.senai.predictspin.simulado;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;

import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;

import com.fasterxml.jackson.databind.JsonNode;

import br.senai.predictspin.AlarmeIntegracaoBase;

/** Apagar todo o dado simulado: some só o simulado; dado real, usuários e referência ficam. */
class LimpezaSimuladosIntegracaoTest extends AlarmeIntegracaoBase {

    private static final String CONFIRMACAO = "{\"confirmacao\":\"APAGAR SIMULADOS\"}";

    private long simulado(String sql) {
        return jdbc.queryForObject(sql, Long.class);
    }

    private long janelasSimuladas() {
        return simulado("SELECT count(*) FROM janela j JOIN dispositivo d ON d.id = j.dispositivo_id WHERE d.simulado");
    }

    private long janelasReais() {
        return simulado("SELECT count(*) FROM janela j JOIN dispositivo d ON d.id = j.dispositivo_id WHERE NOT d.simulado");
    }

    /** Referência simulada, ensaios simulados, alarme com alerta e OS, e uma janela real. */
    private String prepararCenario() throws Exception {
        String token = tokenAdmin();
        prepararReferencia(token);
        Instant agora = Instant.now().truncatedTo(ChronoUnit.SECONDS);
        enviarSequencia(agora.minusSeconds(10), 8, 1120, SEVERO);
        enviarReal(agora.minusSeconds(3)).andExpect(status().isCreated());
        assertThat(filaDeAvaliacao.aguardarOcioso(Duration.ofSeconds(30))).isTrue();
        assertThat(simulado("SELECT count(*) FROM alerta WHERE simulado")).isPositive();
        assertThat(simulado("SELECT count(*) FROM ordem_servico WHERE simulado")).isPositive();
        assertThat(simulado("SELECT count(*) FROM ensaio WHERE simulado")).isEqualTo(3);
        return token;
    }

    @Test
    void apagaTodoOSimuladoEDeixaRealUsuariosEReferencia() throws Exception {
        String token = prepararCenario();
        tokenDe("TECNICO");
        long usuarios = contar("usuario");
        long reais = janelasReais();
        long telemetriaReal = simulado("SELECT count(*) FROM telemetria t JOIN janela j ON j.id = t.janela_id"
                + " JOIN dispositivo d ON d.id = j.dispositivo_id WHERE NOT d.simulado");
        long versoes = contar("referencia_versao");
        long janelas = janelasSimuladas();
        assertThat(reais).isEqualTo(1);

        JsonNode r = corpo(mvc.perform(comToken(post("/api/v1/simulados/apagar"), token)
                .contentType(MediaType.APPLICATION_JSON).content(CONFIRMACAO)).andExpect(status().isOk()));
        assertThat(r.get("apagado").asBoolean()).isTrue();
        assertThat(r.get("janelas").asLong()).isEqualTo(janelas);
        assertThat(r.get("ensaios").asLong()).isEqualTo(3);
        assertThat(r.get("alertas").asLong()).isPositive();
        assertThat(r.get("ordens_servico").asLong()).isPositive();
        assertThat(r.get("mensagem").asText()).startsWith("Apagado:").contains("ficaram");

        // nada simulado sobra
        assertThat(janelasSimuladas()).isZero();
        for (String tabela : List.of("ensaio", "alerta", "ordem_servico", "estado_ponto", "severidade_acumulada")) {
            assertThat(simulado("SELECT count(*) FROM " + tabela + " WHERE simulado")).as(tabela).isZero();
        }
        assertThat(contar("alerta_historico")).isZero();
        assertThat(simulado("SELECT count(*) FROM avaliacao a JOIN janela j ON j.id = a.janela_id"
                + " JOIN dispositivo d ON d.id = j.dispositivo_id WHERE d.simulado")).isZero();
        assertThat(simulado("SELECT count(*) FROM dispositivo WHERE simulado AND ultimo_contato IS NOT NULL")).isZero();

        // real, usuários, dispositivos e referência ficam
        assertThat(janelasReais()).isEqualTo(reais);
        assertThat(simulado("SELECT count(*) FROM telemetria")).isEqualTo(telemetriaReal);
        assertThat(contar("usuario")).isEqualTo(usuarios);
        assertThat(simulado("SELECT count(*) FROM dispositivo WHERE simulado")).isEqualTo(1);
        assertThat(contar("referencia_versao")).isEqualTo(versoes);

        // e o simulado volta a funcionar do zero, com a mesma referência
        Instant depois = Instant.now().truncatedTo(ChronoUnit.SECONDS).plusSeconds(60);
        enviarSequencia(depois, 3, 1120, CORTE);
        assertThat(filaDeAvaliacao.aguardarOcioso(Duration.ofSeconds(30))).isTrue();
        assertThat(estadoDoPonto("A")).isZero();
        assertThat(simulado("SELECT count(*) FROM avaliacao WHERE referencia_versao_id IS NOT NULL")).isPositive();
    }

    @Test
    void contagemMostraOQueSairiaSemApagarNada() throws Exception {
        String token = prepararCenario();
        long janelas = janelasSimuladas();

        JsonNode c = corpo(mvc.perform(comToken(get("/api/v1/simulados/contagem"), token)).andExpect(status().isOk()));
        assertThat(c.get("apagado").asBoolean()).isFalse();
        assertThat(c.get("janelas").asLong()).isEqualTo(janelas);
        assertThat(c.get("ensaios").asLong()).isEqualTo(3);
        assertThat(c.get("estados_ponto").asLong()).isPositive();
        assertThat(c.get("severidades").asLong()).isPositive();
        assertThat(c.get("mensagem").asText()).startsWith("Seriam apagados");
        assertThat(janelasSimuladas()).isEqualTo(janelas);
    }

    @Test
    void semAConfirmacaoExataDa400ENaoApagaNada() throws Exception {
        String token = prepararCenario();
        long janelas = janelasSimuladas();
        for (String corpo : List.of("{}", "{\"confirmacao\":\"\"}", "{\"confirmacao\":\"apagar simulados\"}",
                "{\"confirmacao\":\"SIM\"}")) {
            mvc.perform(comToken(post("/api/v1/simulados/apagar"), token).contentType(MediaType.APPLICATION_JSON)
                    .content(corpo)).andExpect(status().isBadRequest());
        }
        assertThat(janelasSimuladas()).isEqualTo(janelas);
        assertThat(simulado("SELECT count(*) FROM alerta WHERE simulado")).isPositive();
    }

    @Test
    void soAdminContaEApaga() throws Exception {
        for (String papel : List.of("TECNICO", "OPERADOR")) {
            String token = tokenDe(papel);
            mvc.perform(comToken(get("/api/v1/simulados/contagem"), token)).andExpect(status().isForbidden());
            mvc.perform(comToken(post("/api/v1/simulados/apagar"), token).contentType(MediaType.APPLICATION_JSON)
                    .content(CONFIRMACAO)).andExpect(status().isForbidden());
        }
        mvc.perform(get("/api/v1/simulados/contagem")).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/v1/simulados/apagar").contentType(MediaType.APPLICATION_JSON).content(CONFIRMACAO))
                .andExpect(status().isUnauthorized());
    }
}
