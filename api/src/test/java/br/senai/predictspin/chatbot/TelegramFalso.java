package br.senai.predictspin.chatbot;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicReference;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;

/**
 * Servidor HTTP falso no lugar da API do Telegram (nenhum teste chama o serviço real). O token usado nos testes
 * é um valor inventado, não um segredo.
 */
final class TelegramFalso {

    static final String TOKEN = "123456:token-inventado-dos-testes";
    static final String SEGREDO = "segredo-inventado-do-webhook";

    /** Como o falso responde. FORA_DO_AR demora mais que o tempo limite dos testes (4,5 s contra no máximo 3 s). */
    enum Modo { OK, FORA_DO_AR, ERRO_500, RECUSA_401 }

    /** Um pedido recebido: o caminho (com o token) e o corpo. */
    record Pedido(String caminho, JsonNode corpo) {
        long chatId() {
            return corpo.get("chat_id").asLong();
        }

        String texto() {
            return corpo.get("text").asText();
        }
    }

    final List<Pedido> pedidos = new CopyOnWriteArrayList<>();
    final AtomicReference<Modo> modo = new AtomicReference<>(Modo.OK);

    private final ObjectMapper json = new ObjectMapper();
    private final HttpServer servidor;

    TelegramFalso() {
        try {
            servidor = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
        servidor.setExecutor(Executors.newFixedThreadPool(4));
        servidor.createContext("/", this::responder);
        servidor.start();
    }

    String url() {
        return "http://127.0.0.1:" + servidor.getAddress().getPort();
    }

    List<String> textos() {
        return pedidos.stream().map(Pedido::texto).toList();
    }

    void limpar() {
        pedidos.clear();
        modo.set(Modo.OK);
    }

    void parar() {
        servidor.stop(0);
    }

    private void responder(HttpExchange troca) throws IOException {
        pedidos.add(new Pedido(troca.getRequestURI().getPath(), json.readTree(troca.getRequestBody().readAllBytes())));
        Modo atual = modo.get();
        if (atual == Modo.FORA_DO_AR) {
            try {
                Thread.sleep(4500);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
            troca.close();
            return;
        }
        int status = atual == Modo.ERRO_500 ? 500 : atual == Modo.RECUSA_401 ? 401 : 200;
        byte[] corpo = ("{\"ok\":" + (status == 200) + "}").getBytes(StandardCharsets.UTF_8);
        troca.getResponseHeaders().add("Content-Type", "application/json");
        troca.sendResponseHeaders(status, corpo.length);
        troca.getResponseBody().write(corpo);
        troca.close();
    }
}
