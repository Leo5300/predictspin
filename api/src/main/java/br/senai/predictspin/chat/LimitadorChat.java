package br.senai.predictspin.chat;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

import org.springframework.stereotype.Component;

import br.senai.predictspin.comum.MuitasTentativasException;

/**
 * Limite de mensagens por usuário numa janela deslizante (ps.chat). Fica só na memória: a API reinicia, o limite
 * zera. Cada usuário tem a sua fila de horários; o conteúdo das mensagens nunca é guardado.
 */
@Component
public class LimitadorChat {

    private final PropriedadesChat prop;
    private final Clock relogio;
    private final Map<String, Deque<Instant>> horarios = new ConcurrentHashMap<>();

    public LimitadorChat(PropriedadesChat prop, Clock relogio) {
        this.prop = prop;
        this.relogio = relogio;
    }

    /** Conta uma mensagem do usuário ou, estourado o limite, lança 429 com o tempo de espera. */
    public void registrar(String usuario) {
        Instant agora = relogio.instant();
        Duration janela = Duration.ofSeconds(prop.janelaS());
        Deque<Instant> fila = horarios.computeIfAbsent(usuario, u -> new ArrayDeque<>());
        synchronized (fila) {
            while (!fila.isEmpty() && !fila.peekFirst().isAfter(agora.minus(janela))) {
                fila.pollFirst();
            }
            if (fila.size() >= prop.mensagens()) {
                long espera = Math.max(1, Duration.between(agora, fila.peekFirst().plus(janela)).toSeconds() + 1);
                throw new MuitasTentativasException(espera,
                        "Muitas mensagens em pouco tempo. Espere " + espera + " s.");
            }
            fila.addLast(agora);
        }
    }
}
