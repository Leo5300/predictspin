package br.senai.predictspin.chatbot;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Duration;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

import org.junit.jupiter.api.Test;

class FilaChatbotTest {

    @Test
    void filaCheiaDescartaEContaSemSegurarQuemChamou() throws InterruptedException {
        FilaChatbot fila = new FilaChatbot("chatbot-teste", 1);
        CountDownLatch comecou = new CountDownLatch(1);
        CountDownLatch liberar = new CountDownLatch(1);
        AtomicInteger feitas = new AtomicInteger();
        fila.executar(() -> {                      // ocupa a thread
            comecou.countDown();
            try {
                liberar.await();
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
            feitas.incrementAndGet();
        });
        assertThat(comecou.await(5, TimeUnit.SECONDS)).isTrue();
        fila.executar(feitas::incrementAndGet);    // ocupa a única vaga
        fila.executar(feitas::incrementAndGet);    // sobra
        assertThat(fila.descartados()).isEqualTo(1);
        assertThat(fila.aguardarOcioso(Duration.ofMillis(50))).isFalse();
        liberar.countDown();
        assertThat(fila.aguardarOcioso(Duration.ofSeconds(5))).isTrue();
        assertThat(feitas).hasValue(2);
        fila.parar();
    }
}
