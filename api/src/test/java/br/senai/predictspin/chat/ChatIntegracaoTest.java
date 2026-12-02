package br.senai.predictspin.chat;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Instant;
import java.time.temporal.ChronoUnit;

import org.junit.jupiter.api.Test;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;

import com.fasterxml.jackson.databind.JsonNode;

import ch.qos.logback.classic.Level;
import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;

import br.senai.predictspin.AlarmeIntegracaoBase;

/** O chat contra a API e o banco de verdade: a rota, as permissões e os blocos de cada situação. */
class ChatIntegracaoTest extends AlarmeIntegracaoBase {

    private static final double[] A_ALARME_LEVE = {0.1785, CORTE[1], CORTE[2]};

    @Autowired
    private NucleoChat nucleo;

    private static Instant agora() {
        return Instant.now().truncatedTo(ChronoUnit.SECONDS);
    }

    private JsonNode perguntar(String token, String texto) throws Exception {
        String corpo = json.writeValueAsString(java.util.Map.of("texto", texto));
        return corpo(mvc.perform(comToken(post("/api/v1/chat/mensagens"), token)
                .contentType(MediaType.APPLICATION_JSON).content(corpo)).andExpect(status().isOk()));
    }

    // ------------------------------------------------------------------ a rota

    @Test
    void semTokenDa401() throws Exception {
        mvc.perform(post("/api/v1/chat/mensagens").contentType(MediaType.APPLICATION_JSON)
                .content("{\"texto\":\"/ajuda\"}")).andExpect(status().isUnauthorized());
    }

    @Test
    void todosOsPapeisConsultamOsQuatroComandos() throws Exception {
        for (String papel : new String[] {"ADMIN", "TECNICO", "OPERADOR"}) {
            String token = papel.equals("ADMIN") ? tokenAdmin() : tokenDe(papel);
            for (String comando : new String[] {"/estado", "/alarmes", "/os", "/ajuda"}) {
                JsonNode r = perguntar(token, comando);
                assertThat(r.get("comando").asText()).as(papel + " " + comando).isEqualTo(comando.substring(1));
                assertThat(r.get("blocos")).isNotEmpty();
                assertThat(r.get("gerado_em").asText()).isNotBlank();
                assertThat(r.get("ha_dado_simulado").isBoolean()).isTrue();
            }
        }
    }

    @Test
    void textoVazioOuGrandeDemaisDa400ComErroResposta() throws Exception {
        String token = tokenAdmin();
        for (String corpo : new String[] {"{\"texto\":\"\"}", "{\"texto\":\"   \"}", "{}"}) {
            mvc.perform(comToken(post("/api/v1/chat/mensagens"), token).contentType(MediaType.APPLICATION_JSON)
                    .content(corpo)).andExpect(status().isBadRequest()).andExpect(jsonPath("$.status").value(400))
                    .andExpect(jsonPath("$.mensagem").isNotEmpty());
        }
        String grande = "x".repeat(201);
        mvc.perform(comToken(post("/api/v1/chat/mensagens"), token).contentType(MediaType.APPLICATION_JSON)
                .content("{\"texto\":\"" + grande + "\"}")).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.mensagem").value("O texto passa de 200 caracteres."));
        // no limite ainda vale
        mvc.perform(comToken(post("/api/v1/chat/mensagens"), token).contentType(MediaType.APPLICATION_JSON)
                .content("{\"texto\":\"" + "x".repeat(200) + "\"}")).andExpect(status().isOk());
    }

    @Test
    void textoDesconhecidoNaoInventaRespostaEListaOsComandos() throws Exception {
        JsonNode r = perguntar(tokenAdmin(), "reconhecer 1");
        assertThat(r.get("comando").isNull()).isTrue();
        assertThat(r.get("blocos").get(0).get("tipo").asText()).isEqualTo("aviso");
        assertThat(r.get("blocos").get(0).get("texto").asText()).isEqualTo("Não entendi. Mande /ajuda.");
        assertThat(r.get("blocos")).hasSize(5);
        assertThat(r.get("blocos").get(1).get("tipo").asText()).isEqualTo("comando");
    }

    @Test
    void barraOpcionalSemDiferenciarMaiusculaNemAcento() throws Exception {
        String token = tokenAdmin();
        for (String texto : new String[] {"estado", "ESTADO", "/Estado", "  estado  "}) {
            assertThat(perguntar(token, texto).get("comando").asText()).as(texto).isEqualTo("estado");
        }
        assertThat(perguntar(token, "Ajuda").get("comando").asText()).isEqualTo("ajuda");
        assertThat(perguntar(token, "ÁLARMES").get("comando").asText()).isEqualTo("alarmes");
        assertThat(perguntar(token, "OS").get("comando").asText()).isEqualTo("os");
    }

    @Test
    void oTextoDigitadoNuncaVaiParaOLog() throws Exception {
        Logger logger = (Logger) LoggerFactory.getLogger("br.senai.predictspin");
        ListAppender<ILoggingEvent> captura = new ListAppender<>();
        captura.start();
        Level nivelAntes = logger.getLevel();
        logger.setLevel(Level.TRACE);
        logger.addAppender(captura);
        try {
            String token = tokenAdmin();
            perguntar(token, "/estado palavra-secreta-do-teste");
            perguntar(token, "texto-solto-que-nao-e-comando");
        } finally {
            logger.detachAppender(captura);
            logger.setLevel(nivelAntes);
        }
        String registro = captura.list.stream().map(ILoggingEvent::getFormattedMessage)
                .collect(java.util.stream.Collectors.joining(" | "));
        assertThat(registro).contains("Chat: comando=estado", "Chat: comando=nenhum")
                .doesNotContain("palavra-secreta-do-teste").doesNotContain("texto-solto-que-nao-e-comando");
    }

    @Test
    void naoHaComandoDeAcao() throws Exception {
        String token = tokenAdmin();
        for (String texto : new String[] {"/reconhecer 1", "/assumir 1", "/concluir 1", "/suprimir 1"}) {
            assertThat(perguntar(token, texto).get("comando").isNull()).as(texto).isTrue();
        }
    }

    @Test
    void oLimiteDoChatSaiNaRotaDeLimites() throws Exception {
        mvc.perform(comToken(get("/api/v1/alarmes/limites"), tokenAdmin())).andExpect(status().isOk())
                .andExpect(jsonPath("$.chat.texto_max").value(200)).andExpect(jsonPath("$.chat.mensagens").value(20))
                .andExpect(jsonPath("$.chat.janela_s").value(60));
    }

    // ------------------------------------------------------------------ os blocos

    @Test
    void semDadoNenhum() {
        var estado = nucleo.responder("/estado", Canal.APLICATIVO);
        assertThat(estado.blocos()).hasSize(1);
        assertThat(estado.blocos().get(0).tipo()).isEqualTo(TipoBloco.TITULO_MAQUINA);
        assertThat(estado.blocos().get(0).estado().codigo()).isEqualTo("sem_dados");
        assertThat(estado.haDadoSimulado()).isFalse();
        assertThat(nucleo.responder("/alarmes", Canal.APLICATIVO).blocos().get(0).texto())
                .isEqualTo(NucleoChat.SEM_ALARMES);
        assertThat(nucleo.responder("/os", Canal.APLICATIVO).blocos().get(0).texto())
                .isEqualTo(NucleoChat.SEM_ORDENS);
    }

    @Test
    void semReferenciaComDadoRealVemSinalizadoPelaApi() throws Exception {
        enviarReal(agora());
        var r = nucleo.responder("/estado", Canal.APLICATIVO);
        assertThat(r.blocos().get(0).estado().codigo()).isEqualTo("sem_avaliacao");
        var a = r.blocos().stream().filter(b -> b.tipo() == TipoBloco.PONTO).toList();
        assertThat(a).extracting(b -> b.estado().codigo()).containsOnly("sem_referencia");
        assertThat(a.get(0).rmsG()).isEqualTo(0.1);
        assertThat(r.haDadoSimulado()).isFalse();
        assertThat(r.blocos().get(r.blocos().size() - 1).tipo()).isEqualTo(TipoBloco.IDADE);
    }

    @Test
    void normalSimuladoComHoraEIdadeEDadoVelho() throws Exception {
        prepararReferencia(tokenAdmin());
        enviarSequencia(agora(), 1, 1120, CORTE);
        var r = nucleo.responder("/estado", Canal.APLICATIVO);
        assertThat(r.haDadoSimulado()).isTrue();
        assertThat(r.blocos()).extracting(b -> b.tipo()).containsExactly(TipoBloco.TITULO_MAQUINA, TipoBloco.ROTACAO,
                TipoBloco.PONTO, TipoBloco.PONTO, TipoBloco.PONTO, TipoBloco.IDADE);
        assertThat(r.blocos().get(0).estado().codigo()).isEqualTo("normal");
        assertThat(r.blocos().get(0).simulado()).isTrue();
        assertThat(r.blocos().get(0).horaDoDado()).isNotNull();
        assertThat(r.blocos().get(1).marchaRpm()).isEqualTo(1120);
        assertThat(r.blocos().get(5).haSegundos()).isBetween(0L, 30L);

        jdbc.update("UPDATE janela SET recebido_em = recebido_em - make_interval(secs => 60)");
        var velho = nucleo.responder("/estado", Canal.APLICATIVO);
        assertThat(velho.blocos()).hasSize(1);
        assertThat(velho.blocos().get(0).estado().codigo()).isEqualTo("sem_dados");
        assertThat(velho.blocos().get(0).estado().texto()).startsWith("sem dados há ");
    }

    @Test
    void atencaoEAlarmeComAlertaEOrdemDeServico() throws Exception {
        prepararReferencia(tokenAdmin());
        Instant t = enviarSequencia(agora().minusSeconds(40), 6, 1120, new double[] {0.165, CORTE[1], CORTE[2]});
        var atencao = nucleo.responder("/estado", Canal.APLICATIVO);
        assertThat(atencao.blocos().get(0).estado().codigo()).isEqualTo("atencao");
        assertThat(atencao.blocos().stream().filter(b -> b.tipo() == TipoBloco.PONTO).findFirst().get().zMax())
                .isNotNull();

        enviarSequencia(t, 6, 1120, new double[] {SEVERO[0], CORTE[1], CORTE[2]});
        var alarme = nucleo.responder("/alarmes", Canal.APLICATIVO);
        assertThat(alarme.blocos().get(0).tipo()).isEqualTo(TipoBloco.TITULO);
        var linha = alarme.blocos().get(1);
        assertThat(linha.tipo()).isEqualTo(TipoBloco.ALARME);
        assertThat(linha.nivel().codigo()).isEqualTo("alarme");
        assertThat(linha.estado().codigo()).isEqualTo("ativo_nao_reconhecido");
        assertThat(linha.id()).isNotNull();
        assertThat(linha.simulado()).isTrue();
        assertThat(linha.horaDoDado()).isNotNull();

        var os = nucleo.responder("/os", Canal.APLICATIVO);
        var ordem = os.blocos().get(1);
        assertThat(ordem.tipo()).isEqualTo(TipoBloco.OS);
        assertThat(ordem.numero()).startsWith("OS-");
        assertThat(ordem.estado().codigo()).isEqualTo("aberta");
        assertThat(ordem.id()).isNotNull();
        assertThat(os.haDadoSimulado()).isTrue();
    }

    @Test
    void sensorComProblemaNaoApareceComoNormal() throws Exception {
        prepararReferencia(tokenAdmin());
        Instant t = enviarSequencia(agora(), 2, 1120, CORTE);
        for (int i = 0; i < 7; i++) {
            var p = janela(DISPOSITIVO_SIM, t, 1120, CORTE[0], CORTE[1], CORTE[2]);
            ((java.util.Map<?, ?>) p.get("pontos")).remove("C");
            enviar(DISPOSITIVO_SIM, CHAVE_SIM, p).andExpect(status().isCreated());
            t = t.plusSeconds(5);
        }
        enviarSequencia(t, 1, 1120, CORTE);
        var c = nucleo.responder("/estado", Canal.APLICATIVO).blocos().stream()
                .filter(b -> b.tipo() == TipoBloco.PONTO && "C".equals(b.ponto())).findFirst().get();
        assertThat(c.estado().codigo()).isEqualTo("sensor");
        assertThat(c.estado().texto()).isEqualTo("PROBLEMA NO SENSOR");
        var alarmes = nucleo.responder("/alarmes", Canal.APLICATIVO);
        assertThat(alarmes.blocos().get(1).nivel().codigo()).isEqualTo("sensor");
    }
}
