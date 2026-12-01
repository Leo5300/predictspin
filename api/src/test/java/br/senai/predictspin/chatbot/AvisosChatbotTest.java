package br.senai.predictspin.chatbot;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Map;

import org.junit.jupiter.api.Test;
import org.springframework.boot.context.properties.bind.Binder;
import org.springframework.boot.context.properties.source.ConfigurationPropertySources;
import org.springframework.core.env.StandardEnvironment;
import org.springframework.core.env.SystemEnvironmentPropertySource;
import org.springframework.transaction.support.TransactionTemplate;

import br.senai.predictspin.alarme.Nivel;
import br.senai.predictspin.alerta.AlertaAlterado;
import br.senai.predictspin.alerta.EstadoAlerta;
import br.senai.predictspin.alerta.dto.AlertaEvento;
import br.senai.predictspin.alerta.dto.AlertaResposta;
import br.senai.predictspin.ordemservico.OrdemServicoAlterada;
import br.senai.predictspin.ordemservico.StatusOrdemServico;
import br.senai.predictspin.ordemservico.dto.OrdemServicoEvento;
import br.senai.predictspin.ordemservico.dto.OrdemServicoResposta;

/** O que vira aviso, o texto dele e as chaves que desligam o envio. */
class AvisosChatbotTest {

    private static AlertaResposta alerta(String tipo, Nivel nivel, EstadoAlerta estado, boolean ensaioDeCondicao,
                                         boolean simulado) {
        return new AlertaResposta(7L, 1L, "TORNO-01", "A", tipo, "alta", estado, nivel, nivel, 6.0, 6.0, "rms_g", 0.18,
                "instrumento".equals(tipo) ? "Sensor A: o sensor sumiu do envio há 30 s."
                        : "A·RMS 5,5σ acima do típico; A·pico 5,1σ acima do típico",
                "Conferir.", "instrumento".equals(tipo) ? null : "eixo-árvore e mancal dianteiro", 1, null, null, null,
                null, ensaioDeCondicao, simulado, 1L, Instant.now(), null, null, null, null, null, null, null, null,
                null, null, null);
    }

    private static AlertaResposta maquina(Nivel nivel) {
        return alerta("maquina", nivel, EstadoAlerta.ATIVO_NAO_RECONHECIDO, false, false);
    }

    private static OrdemServicoResposta os(boolean simulado) {
        return new OrdemServicoResposta(3L, "OS-2026-0003", 1L, "TORNO-01", "B", "ferramenta",
                StatusOrdemServico.ABERTA, "severidade", 7L, null, "Conferir.", 700, null, null, null, simulado, null,
                Instant.now(), null, null, null, null, null, null, null);
    }

    @Test
    void soEntradaEmAlarmeInstrumentoNovoEOsAbertaViramAviso() {
        assertThat(AvisosChatbot.doAlerta("abriu", maquina(Nivel.ALARME))).isPresent();
        // abriu em ATENÇÃO e depois piorou
        assertThat(AvisosChatbot.doAlerta("abriu", maquina(Nivel.ATENCAO))).isEmpty();
        assertThat(AvisosChatbot.doAlerta("piorou", maquina(Nivel.ALARME))).isPresent();
        for (String acao : new String[] {"normalizou", "reconhecido", "suprimido", "supressao_encerrada",
                "encerrado"}) {
            assertThat(AvisosChatbot.doAlerta(acao, maquina(Nivel.ALARME))).as(acao).isEmpty();
        }
        assertThat(AvisosChatbot.doAlerta("piorou",
                alerta("maquina", Nivel.ALARME, EstadoAlerta.SUPRIMIDO, false, false))).isEmpty();
        assertThat(AvisosChatbot.doAlerta("abriu",
                alerta("maquina", Nivel.ALARME, EstadoAlerta.ATIVO_NAO_RECONHECIDO, true, false))).isEmpty();
        AlertaResposta sensor = alerta("instrumento", Nivel.ATENCAO, EstadoAlerta.ATIVO_NAO_RECONHECIDO, false, false);
        assertThat(AvisosChatbot.doAlerta("abriu", sensor)).isPresent();
        assertThat(AvisosChatbot.doAlerta("piorou", sensor)).isEmpty();
        assertThat(AvisosChatbot.daOrdemServico("aberta", os(false))).isPresent();
        assertThat(AvisosChatbot.daOrdemServico("assumida", os(false))).isEmpty();
        assertThat(AvisosChatbot.daOrdemServico("concluida", os(false))).isEmpty();
    }

    @Test
    void textosCurtosComSimuladoMarcadoSoNoSimulado() {
        assertThat(AvisosChatbot.doAlerta("abriu", maquina(Nivel.ALARME)).orElseThrow().texto()).isEqualTo(
                "ALARME · TORNO-01 · ponto A\nEixo-árvore e mancal dianteiro: A·RMS 5,5σ acima do típico\n"
                        + "Detalhes: /alarmes");
        assertThat(AvisosChatbot.doAlerta("abriu",
                alerta("instrumento", Nivel.ATENCAO, EstadoAlerta.ATIVO_NAO_RECONHECIDO, false, true)).orElseThrow()
                .texto()).isEqualTo("SIMULADO · SENSOR · TORNO-01 · ponto A\n"
                        + "Problema no sensor, não na máquina: o sensor sumiu do envio há 30 s\nDetalhes: /alarmes");
        assertThat(AvisosChatbot.daOrdemServico("aberta", os(true)).orElseThrow().texto()).isEqualTo(
                "SIMULADO · OS ABERTA · TORNO-01 · ponto B\nOS-2026-0003 · ferramenta\nDetalhes: /os");
    }

    private final AvisosSql sql = mock(AvisosSql.class);
    private final ClienteTelegram telegram = mock(ClienteTelegram.class);
    private final TransactionTemplate transacao = mock(TransactionTemplate.class);

    private AvisosChatbot avisos(String token, String chats, boolean avisarSimulado) {
        PropriedadesChatbot prop = new PropriedadesChatbot(true, token, "", chats, "http://127.0.0.1:1", 100,
                avisarSimulado, 15, 10);
        return new AvisosChatbot(prop, sql, telegram, transacao, Clock.systemUTC());
    }

    private static AlertaAlterado entrouEmAlarme(boolean simulado) {
        return new AlertaAlterado(1L, simulado, new AlertaEvento("abriu",
                alerta("maquina", Nivel.ALARME, EstadoAlerta.ATIVO_NAO_RECONHECIDO, false, simulado)));
    }

    private static void aguardar(AvisosChatbot a) throws InterruptedException {
        assertThat(a.aguardarOcioso(Duration.ofSeconds(5))).isTrue();
    }

    /** O nome da variável de ambiente que docs/chatbot.md manda usar. */
    @Test
    void avisarSimuladoDesligaPorVariavelDeAmbiente() {
        var ambiente = new SystemEnvironmentPropertySource(
                StandardEnvironment.SYSTEM_ENVIRONMENT_PROPERTY_SOURCE_NAME,
                Map.of("PS_CHATBOT_AVISARSIMULADO", "false"));
        PropriedadesChatbot p = new Binder(ConfigurationPropertySources.from(ambiente))
                .bindOrCreate("ps.chatbot", PropriedadesChatbot.class);
        assertThat(p.avisarSimulado()).isFalse();
    }

    @Test
    void comAvisarSimuladoDesligadoSoODadoRealEDecidido() throws InterruptedException {
        AvisosChatbot a = avisos("token-inventado", "1", false);
        a.aoAlterarAlerta(entrouEmAlarme(true));
        a.aoAlterarOrdemServico(new OrdemServicoAlterada(1L, true, new OrdemServicoEvento("aberta", os(true))));
        aguardar(a);
        verifyNoInteractions(transacao, telegram);

        a.aoAlterarAlerta(entrouEmAlarme(false));
        aguardar(a);
        // o dado real chega à decisão (aqui o banco é falso e não devolve nada)
        verify(transacao).execute(org.mockito.ArgumentMatchers.any());
        verify(telegram, never()).enviar(anyLong(), anyString());
        a.parar();
    }

    @Test
    void semTokenOuSemChatNaoDecideNada() throws InterruptedException {
        for (AvisosChatbot a : new AvisosChatbot[] {avisos("", "1", true), avisos("token-inventado", " ", true)}) {
            a.aoAlterarAlerta(entrouEmAlarme(true));
            aguardar(a);
            a.parar();
        }
        verifyNoInteractions(transacao, sql, telegram);
    }

    @Test
    void erroNoOuvinteOuNoEnvioNuncaSai() throws InterruptedException {
        AvisosChatbot a = avisos("token-inventado", "1", true);
        // evento sem alerta: o erro fica no log, não chega a quem publicou
        a.aoAlterarAlerta(new AlertaAlterado(1L, true, new AlertaEvento("abriu", null)));
        when(transacao.execute(org.mockito.ArgumentMatchers.any())).thenThrow(new IllegalStateException("banco fora"));
        a.aoAlterarAlerta(entrouEmAlarme(false));
        aguardar(a);
        verifyNoInteractions(telegram);
        a.parar();
    }
}
