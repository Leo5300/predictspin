package br.senai.predictspin.chatbot;

import java.time.Duration;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicLong;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * Uma thread própria com fila limitada, para o chat nunca segurar quem chamou (o webhook do Telegram ou a
 * avaliação das janelas). A thread só nasce no primeiro item. Fica em memória: o que estiver esperando se perde
 * num reinício da API.
 */
final class FilaChatbot {

    private static final Logger LOG = LoggerFactory.getLogger(FilaChatbot.class);

    private final String nome;
    private final ThreadPoolExecutor executor;
    private final AtomicInteger pendentes = new AtomicInteger();
    private final AtomicLong descartados = new AtomicLong();

    FilaChatbot(String nome, int max) {
        this.nome = nome;
        this.executor = new ThreadPoolExecutor(1, 1, 0, TimeUnit.MILLISECONDS, new ArrayBlockingQueue<>(max), r -> {
            Thread t = new Thread(r, nome);
            t.setDaemon(true);
            return t;
        }, new ThreadPoolExecutor.AbortPolicy());
    }

    void executar(Runnable tarefa) {
        pendentes.incrementAndGet();
        try {
            executor.execute(() -> {
                try {
                    tarefa.run();
                } finally {
                    pendentes.decrementAndGet();
                }
            });
        } catch (RejectedExecutionException e) {
            pendentes.decrementAndGet();
            descartados.incrementAndGet();
            LOG.warn("Chatbot: fila {} cheia, item descartado", nome);
        }
    }

    long descartados() {
        return descartados.get();
    }

    void zerarContadores() {
        descartados.set(0);
    }

    /** Espera a fila esvaziar (testes). */
    boolean aguardarOcioso(Duration limite) throws InterruptedException {
        long fim = System.nanoTime() + limite.toNanos();
        while (pendentes.get() > 0) {
            if (System.nanoTime() > fim) {
                return false;
            }
            Thread.sleep(10);
        }
        return true;
    }

    void parar() {
        executor.shutdownNow();
    }
}
