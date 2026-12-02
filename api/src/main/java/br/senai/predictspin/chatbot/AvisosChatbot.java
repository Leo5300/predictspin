package br.senai.predictspin.chatbot;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.atomic.AtomicLong;
import java.util.function.Supplier;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;
import org.springframework.transaction.support.TransactionTemplate;

import br.senai.predictspin.alerta.AlertaAlterado;
import br.senai.predictspin.alerta.CriterioDeAviso;
import br.senai.predictspin.alerta.dto.AlertaResposta;
import br.senai.predictspin.chat.TextosChat;
import br.senai.predictspin.ordemservico.OrdemServicoAlterada;
import br.senai.predictspin.ordemservico.dto.OrdemServicoResposta;
import jakarta.annotation.PreDestroy;

/**
 * Avisos automáticos aos chats autorizados, com o mesmo critério do push ({@link CriterioDeAviso}), um por
 * ocorrência e no máximo um por ponto e tipo a cada ps.chatbot.intervalo-min. O ouvinte roda depois do commit e
 * só põe na fila de uma thread própria; erro aqui ou no Telegram nunca afeta a avaliação nem o alarme.
 */
@Service
public class AvisosChatbot {

    private static final Logger LOG = LoggerFactory.getLogger(AvisosChatbot.class);

    private final PropriedadesChatbot prop;
    private final AvisosSql sql;
    private final ClienteTelegram telegram;
    private final TransactionTemplate transacao;
    private final Clock relogio;
    private final Set<Long> chats;
    private final FilaChatbot fila;
    private final AtomicLong segurados = new AtomicLong();

    AvisosChatbot(PropriedadesChatbot prop, AvisosSql sql, ClienteTelegram telegram, TransactionTemplate transacao,
                  Clock relogio) {
        this.prop = prop;
        this.sql = sql;
        this.telegram = telegram;
        this.transacao = transacao;
        this.relogio = relogio;
        this.chats = prop.chatsAutorizados();
        this.fila = new FilaChatbot("chatbot-avisos", prop.filaMax());
    }

    @PreDestroy
    void parar() {
        fila.parar();
    }

    /** O que avisar. A origem (alerta ou OS) é o que garante um aviso só por ocorrência. */
    record Aviso(String tipo, Long alertaId, Long osId, boolean simulado, String texto) {
    }

    static Optional<Aviso> doAlerta(String acao, AlertaResposta a) {
        return CriterioDeAviso.doAlerta(acao, a).map(tipo -> switch (tipo) {
            case ALARME -> alarme(a);
            case INSTRUMENTO -> instrumento(a);
        });
    }

    static Optional<Aviso> daOrdemServico(String acao, OrdemServicoResposta os) {
        return CriterioDeAviso.daOrdemServico(acao) ? Optional.of(ordem(os)) : Optional.empty();
    }

    private static Aviso alarme(AlertaResposta a) {
        String motivo = TextosChat.motivo(a);
        String corpo = (a.componente() == null ? "" : maiuscula(a.componente()) + ": ")
                + (motivo == null ? "vibração acima do limite de alarme" : motivo);
        return new Aviso("alarme", a.id(), null, a.simulado(),
                titulo("ALARME", a.maquina(), a.ponto(), a.simulado()) + "\n" + corpo + "\nDetalhes: /alarmes");
    }

    private static Aviso instrumento(AlertaResposta a) {
        String motivo = TextosChat.motivo(a);
        return new Aviso("instrumento", a.id(), null, a.simulado(),
                titulo("SENSOR", a.maquina(), a.ponto(), a.simulado()) + "\nProblema no sensor, não na máquina"
                        + (motivo == null ? "" : ": " + motivo) + "\nDetalhes: /alarmes");
    }

    private static Aviso ordem(OrdemServicoResposta os) {
        return new Aviso("os", null, os.id(), os.simulado(),
                titulo("OS ABERTA", os.maquina(), os.ponto(), os.simulado()) + "\n" + os.numero()
                        + (os.componente() == null ? "" : " · " + os.componente()) + "\nDetalhes: /os");
    }

    private static String titulo(String o, String maquina, String ponto, boolean simulado) {
        return TextosChat.prefixo(simulado) + o + " · " + maquina + " · ponto " + ponto;
    }

    private static String maiuscula(String s) {
        return s.isEmpty() ? s : Character.toUpperCase(s.charAt(0)) + s.substring(1);
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT, fallbackExecution = true)
    void aoAlterarAlerta(AlertaAlterado evento) {
        avisar(() -> doAlerta(evento.evento().acao(), evento.evento().alerta()));
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT, fallbackExecution = true)
    void aoAlterarOrdemServico(OrdemServicoAlterada evento) {
        avisar(() -> daOrdemServico(evento.evento().acao(), evento.evento().ordem()));
    }

    private void avisar(Supplier<Optional<Aviso>> montagem) {
        if (!prop.ativo() || chats.isEmpty()) {
            return;
        }
        try {
            montagem.get().filter(a -> !a.simulado() || prop.avisarSimulado())
                    .ifPresent(a -> fila.executar(() -> processar(a)));
        } catch (RuntimeException e) {
            // um erro que saísse daqui poderia impedir os outros ouvintes do mesmo evento
            LOG.warn("Chatbot: erro ao montar um aviso: {}", e.toString());
        }
    }

    /** Decide (no banco) e envia, na thread dos avisos. */
    void processar(Aviso aviso) {
        try {
            Instant agora = relogio.instant();
            Optional<AvisosSql.Decisao> decisao = transacao.execute(s -> sql.decidir(aviso.tipo(), aviso.alertaId(),
                    aviso.osId(), aviso.simulado(), prop.intervaloMin(), agora));
            if (decisao == null || decisao.isEmpty()) {
                return;
            }
            if (!decisao.get().enviar()) {
                segurados.incrementAndGet();
                return;
            }
            int aceitas = 0;
            for (long chat : chats) {
                if (telegram.enviar(chat, aviso.texto())) {
                    aceitas++;
                }
            }
            sql.concluir(decisao.get().id(), aceitas > 0 ? "enviado" : "falhou", chats.size());
        } catch (RuntimeException e) {
            LOG.warn("Chatbot: erro ao processar um aviso de {}: {}", aviso.tipo(), e.toString());
        }
    }

    long segurados() {
        return segurados.get();
    }

    long descartados() {
        return fila.descartados();
    }

    boolean aguardarOcioso(Duration limite) throws InterruptedException {
        return fila.aguardarOcioso(limite);
    }

    void zerarContadores() {
        segurados.set(0);
        fila.zerarContadores();
    }
}
