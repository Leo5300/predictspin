package br.senai.predictspin.simulado;

import java.time.Duration;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

import br.senai.predictspin.comum.RequisicaoInvalidaException;
import br.senai.predictspin.demo.DemoService;
import br.senai.predictspin.demo.NivelDemo;
import br.senai.predictspin.simulado.dto.ContagemSimuladosResposta;
import br.senai.predictspin.telemetria.FilaDeAvaliacao;

/**
 * Apaga, numa transação só, todo o dado SIMULADO que foi lançado: janelas dos dispositivos simulados (com
 * telemetria, leituras, avaliações e inferências, em cascata), ensaios simulados (com eventos e alterações),
 * alertas e OS simulados (com histórico e registros de push e do chat), severidade acumulada e estado dos pontos
 * simulados. Nunca toca dado real, usuários, máquinas, dispositivos, catálogos, a referência nem os modelos.
 * Não se desfaz: por isso pede a confirmação escrita {@link #CONFIRMACAO}.
 */
@Service
public class LimpezaSimuladosService {

    private static final Logger log = LoggerFactory.getLogger(LimpezaSimuladosService.class);

    /** Texto que a requisição tem de trazer para apagar. */
    public static final String CONFIRMACAO = "APAGAR SIMULADOS";

    /** Quanto esperar a fila de avaliação terminar as janelas já recebidas antes de apagar. */
    static final Duration ESPERA_FILA = Duration.ofSeconds(5);

    private static final String JANELAS_SIMULADAS =
            "janela WHERE dispositivo_id IN (SELECT id FROM dispositivo WHERE simulado)";
    private static final String DE_ENSAIO_SIMULADO = " WHERE ensaio_id IN (SELECT id FROM ensaio WHERE simulado)";

    private final JdbcTemplate jdbc;
    private final TransactionTemplate transacao;
    private final FilaDeAvaliacao fila;
    private final DemoService demo;

    public LimpezaSimuladosService(JdbcTemplate jdbc, TransactionTemplate transacao, FilaDeAvaliacao fila,
                                   DemoService demo) {
        this.jdbc = jdbc;
        this.transacao = transacao;
        this.fila = fila;
        this.demo = demo;
    }

    /** O que seria apagado agora (nada é apagado). */
    public ContagemSimuladosResposta contar() {
        long janelas = contar("SELECT count(*) FROM " + JANELAS_SIMULADAS);
        long ensaios = contar("SELECT count(*) FROM ensaio WHERE simulado");
        long alertas = contar("SELECT count(*) FROM alerta WHERE simulado");
        long ordens = contar("SELECT count(*) FROM ordem_servico WHERE simulado");
        long severidades = contar("SELECT count(*) FROM severidade_acumulada WHERE simulado");
        long estados = contar("SELECT count(*) FROM estado_ponto WHERE simulado");
        return new ContagemSimuladosResposta(janelas, ensaios, alertas, ordens, severidades, estados, false,
                "Seriam apagados " + resumo(janelas, ensaios, alertas, ordens)
                        + ". Dado real, usuários e referência ficam.");
    }

    public ContagemSimuladosResposta apagar(String confirmacao, String usuario) {
        if (confirmacao == null || !CONFIRMACAO.equals(confirmacao.trim())) {
            throw new RequisicaoInvalidaException("Para apagar todo o dado simulado, mande confirmacao = \""
                    + CONFIRMACAO + "\". Nada foi apagado.");
        }
        // 1. a barra de demonstração (se ligada) para de gerar janelas
        if (demo.habilitado()) {
            demo.definir(NivelDemo.PARADA, usuario);
        }
        // 2. a avaliação termina o que já chegou, para nenhum alerta nascer de uma janela já apagada
        fila.aguardarOcioso(ESPERA_FILA);
        // 3. apaga na ordem das chaves estrangeiras: OS -> alerta -> janela -> ensaio
        ContagemSimuladosResposta r = transacao.execute(status -> {
            long ordens = jdbc.update("DELETE FROM ordem_servico WHERE simulado");
            long alertas = jdbc.update("DELETE FROM alerta WHERE simulado");
            jdbc.update("DELETE FROM push_envio WHERE simulado");
            jdbc.update("DELETE FROM chatbot_envio WHERE simulado");
            long estados = jdbc.update("DELETE FROM estado_ponto WHERE simulado");
            long severidades = jdbc.update("DELETE FROM severidade_acumulada WHERE simulado");
            long janelas = jdbc.update("DELETE FROM " + JANELAS_SIMULADAS);
            jdbc.update("DELETE FROM ensaio_evento" + DE_ENSAIO_SIMULADO);
            jdbc.update("DELETE FROM ensaio_alteracao" + DE_ENSAIO_SIMULADO);
            long ensaios = jdbc.update("DELETE FROM ensaio WHERE simulado");
            jdbc.update("UPDATE dispositivo SET ultimo_contato = NULL WHERE simulado");
            return new ContagemSimuladosResposta(janelas, ensaios, alertas, ordens, severidades, estados, true,
                    "Apagado: " + resumo(janelas, ensaios, alertas, ordens)
                            + ". Dado real, usuários e referência ficaram.");
        });
        log.info("Dado simulado apagado por {}: {} janelas, {} ensaios, {} alertas, {} OS, {} severidades, {} estados",
                usuario, r.janelas(), r.ensaios(), r.alertas(), r.ordensServico(), r.severidades(), r.estadosPonto());
        return r;
    }

    private long contar(String sql) {
        Long n = jdbc.queryForObject(sql, Long.class);
        return n == null ? 0 : n;
    }

    private static String resumo(long janelas, long ensaios, long alertas, long ordens) {
        return janelas + (janelas == 1 ? " janela, " : " janelas, ")
                + ensaios + (ensaios == 1 ? " ensaio, " : " ensaios, ")
                + alertas + (alertas == 1 ? " alerta e " : " alertas e ")
                + ordens + " OS simulados";
    }
}
