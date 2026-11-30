package br.senai.predictspin.chatbot;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Optional;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

/** SQL da decisão de aviso (tabela chatbot_envio). */
@Repository
class AvisosSql {

    private final JdbcTemplate jdbc;

    AvisosSql(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    record Decisao(long id, boolean enviar) {
    }

    /**
     * Grava a decisão de uma origem (alerta ou OS): 'pendente' se pode avisar, 'intervalo' se o mesmo ponto e
     * tipo já teve aviso há menos de {@code intervaloMin}. Vazio quando a origem já tinha decisão (a mesma
     * ocorrência nunca gera um segundo aviso) ou já não existe.
     */
    Optional<Decisao> decidir(String tipo, Long alertaId, Long osId, boolean simulado, int intervaloMin,
                              Instant agora) {
        String origem = osId != null ? "SELECT ponto_medicao_id FROM ordem_servico WHERE id = ?"
                : "SELECT ponto_medicao_id FROM alerta WHERE id = ?";
        Long pontoId = jdbc.query(origem, rs -> rs.next() ? rs.getLong(1) : null, osId != null ? osId : alertaId);
        if (pontoId == null) {
            return Optional.empty();
        }
        boolean recente = Boolean.TRUE.equals(jdbc.queryForObject("""
                SELECT EXISTS (SELECT 1 FROM chatbot_envio WHERE ponto_medicao_id = ? AND tipo = ? AND simulado = ?
                               AND resultado IN ('pendente', 'enviado', 'falhou') AND criado_em > ?)
                """, Boolean.class, pontoId, tipo, simulado,
                Timestamp.from(agora.minusSeconds(60L * intervaloMin))));
        List<Long> id = jdbc.queryForList("""
                INSERT INTO chatbot_envio (tipo, alerta_id, ordem_servico_id, ponto_medicao_id, simulado, resultado,
                                           criado_em)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT DO NOTHING
                RETURNING id
                """, Long.class, tipo, alertaId, osId, pontoId, simulado, recente ? "intervalo" : "pendente",
                Timestamp.from(agora));
        return id.isEmpty() ? Optional.empty() : Optional.of(new Decisao(id.get(0), !recente));
    }

    void concluir(long envioId, String resultado, int destinatarios) {
        jdbc.update("UPDATE chatbot_envio SET resultado = ?, destinatarios = ? WHERE id = ?", resultado,
                destinatarios, envioId);
    }
}
