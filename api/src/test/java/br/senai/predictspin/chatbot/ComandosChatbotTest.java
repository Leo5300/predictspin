package br.senai.predictspin.chatbot;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

import org.junit.jupiter.api.Test;

import br.senai.predictspin.alarme.AvaliacaoService;
import br.senai.predictspin.alarme.Nivel;
import br.senai.predictspin.alarme.Situacao;
import br.senai.predictspin.alerta.AlertaService;
import br.senai.predictspin.alerta.EstadoAlerta;
import br.senai.predictspin.alerta.dto.AlertaResposta;
import br.senai.predictspin.chat.NucleoChat;
import br.senai.predictspin.chat.TextosChat;
import br.senai.predictspin.comum.Pagina;
import br.senai.predictspin.maquina.MaquinaService;
import br.senai.predictspin.maquina.ModoRapidoService;
import br.senai.predictspin.ordemservico.OrdemServicoService;
import br.senai.predictspin.ordemservico.OrdemServicoSql;
import br.senai.predictspin.ordemservico.StatusOrdemServico;
import br.senai.predictspin.ordemservico.dto.OrdemServicoResposta;
import br.senai.predictspin.telemetria.ConsultaTelemetriaService;

/** O que o banco de teste não consegue montar (muitas OS ao mesmo tempo) e os textos soltos. */
class ComandosChatbotTest {

    private final OrdemServicoService ordens = mock(OrdemServicoService.class);
    private final ComandosChatbot comandos = new ComandosChatbot(new NucleoChat(mock(MaquinaService.class),
            mock(AvaliacaoService.class), mock(AlertaService.class), ordens, mock(ConsultaTelemetriaService.class),
            mock(ModoRapidoService.class), Clock.systemUTC()));

    private static OrdemServicoResposta os(long id, StatusOrdemServico status, boolean simulado, String acao) {
        return new OrdemServicoResposta(id, "OS-2026-%04d".formatted(id), 1L, "TORNO-01", "B", "ferramenta", status,
                "severidade", null, null, acao, 700, null, null, null, simulado, null, Instant.now(), null, null,
                null, null, null, null, null);
    }

    private void ordensDoStatus(StatusOrdemServico status, List<OrdemServicoResposta> itens, long total) {
        when(ordens.listar(any(OrdemServicoSql.Filtro.class), anyInt(), anyInt())).thenAnswer(chamada -> {
            OrdemServicoSql.Filtro filtro = chamada.getArgument(0);
            return filtro.status() == status ? new Pagina<>(itens, 0, 10, total, 1)
                    : filtro.status() == StatusOrdemServico.ABERTA ? abertas : emAndamento;
        });
    }

    private Pagina<OrdemServicoResposta> abertas;
    private Pagina<OrdemServicoResposta> emAndamento;

    @Test
    void noMaximoDezOrdensAbertasPrimeiroComAcaoResumida() {
        String acaoLonga = "Conferir a fixação da ferramenta, o desgaste do inserto, o balanço do suporte e o "
                + "aperto do carro antes de voltar a usinar a peça";
        List<OrdemServicoResposta> a = new ArrayList<>();
        for (int i = 1; i <= 8; i++) {
            a.add(os(i, StatusOrdemServico.ABERTA, i == 1, acaoLonga));
        }
        List<OrdemServicoResposta> b = new ArrayList<>();
        for (int i = 20; i < 25; i++) {
            b.add(os(i, StatusOrdemServico.EM_ANDAMENTO, false, "Conferir."));
        }
        abertas = new Pagina<>(a, 0, 10, 8, 1);
        emAndamento = new Pagina<>(b, 0, 10, 5, 1);
        ordensDoStatus(StatusOrdemServico.ABERTA, a, 8);

        String r = comandos.responder("/os");
        assertThat(r).startsWith("Ordens abertas e em andamento: 13\n\n1. SIMULADO · OS-2026-0001 · TORNO-01"
                        + " · ponto B · aberta\n")
                .contains("\n\n2. OS-2026-0002 · TORNO-01 · ponto B · aberta\n")
                .contains("\n\n9. OS-2026-0020 · TORNO-01 · ponto B · em andamento\nConferir.")
                .contains("\n\n10. OS-2026-0021 ")
                .doesNotContain("OS-2026-0022")
                .doesNotContain(acaoLonga).contains("…")
                .endsWith("Mostrando 10 de 13. Veja todos no painel.");
        assertThat(r.length()).isLessThan(ClienteTelegram.TEXTO_MAX);
    }

    private static AlertaResposta alerta(String tipo, String explicacao) {
        return new AlertaResposta(1L, 1L, "TORNO-01", "C", tipo, "baixa", EstadoAlerta.ATIVO_NAO_RECONHECIDO,
                Nivel.ATENCAO, Nivel.ATENCAO, null, null, "rms_g", 0, explicacao, "Conferir.", null, null, null, null,
                null, null, false, false, 1L, Instant.now(), null, null, null, null, null, null, null, null, null,
                null, null);
    }

    @Test
    void motivoCurtoTiraOPrefixoDoSensorECorta() {
        assertThat(TextosChat.motivo(alerta("instrumento", "Sensor C: o sensor sumiu do envio há 30 s.")))
                .isEqualTo("o sensor sumiu do envio há 30 s");
        assertThat(TextosChat.motivo(alerta("maquina", "A·3X 1,7σ acima do típico; A·RMS 1,1σ acima")))
                .isEqualTo("A·3X 1,7σ acima do típico");
        assertThat(TextosChat.motivo(alerta("maquina", "x".repeat(300)))).hasSize(120).endsWith("…");
        assertThat(TextosChat.motivo(alerta("maquina", null))).isNull();
        assertThat(TextosChat.motivo(alerta("maquina", "."))).isNull();
    }

    @Test
    void rotulosIguaisAosDoApp() {
        assertThat(TextosChat.situacao(Situacao.SEM_REFERENCIA_COMPLETA)).isEqualTo("SEM REFERÊNCIA COMPLETA");
        assertThat(TextosChat.situacao(Situacao.CALIBRACAO_DIFERENTE)).isEqualTo("CALIBRAÇÃO DIFERENTE");
        assertThat(TextosChat.situacao(Situacao.NAO_AVALIAVEL)).isEqualTo("NÃO AVALIÁVEL");
        assertThat(TextosChat.situacao(Situacao.AVALIADA)).isEqualTo("SEM AVALIAÇÃO");
        assertThat(TextosChat.estado(EstadoAlerta.ENCERRADO)).isEqualTo("encerrado");
        assertThat(TextosChat.status(StatusOrdemServico.CONCLUIDA)).isEqualTo("concluída");
        assertThat(TextosChat.status(StatusOrdemServico.CANCELADA)).isEqualTo("cancelada");
        assertThat(TextosChat.g(1.23456)).isEqualTo("1,235 g");
    }
}
