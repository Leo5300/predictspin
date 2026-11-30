package br.senai.predictspin.chatbot;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.concurrent.atomic.AtomicLong;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import com.fasterxml.jackson.databind.ObjectMapper;

/**
 * Envio de mensagem pela API do Telegram (sendMessage): tempo limite curto e no máximo uma nova tentativa (rede,
 * 429 ou 5xx). O token do bot faz parte da URL: nem a URL, nem o pedido, nem a mensagem ou a pilha de uma
 * exceção vão para o log; só o código HTTP ou o nome da classe da exceção. Nada daqui lança exceção.
 */
@Component
class ClienteTelegram {

    /** Maior texto que o sendMessage aceita. */
    static final int TEXTO_MAX = 4096;

    private static final Logger LOG = LoggerFactory.getLogger(ClienteTelegram.class);

    private final PropriedadesChatbot prop;
    private final ObjectMapper json;
    private final AtomicLong ok = new AtomicLong();
    private final AtomicLong falhas = new AtomicLong();
    private HttpClient http;

    ClienteTelegram(PropriedadesChatbot prop, ObjectMapper json) {
        this.prop = prop;
        this.json = json;
    }

    /** true quando o Telegram aceitou a mensagem. Com o módulo inativo, não faz nada. */
    boolean enviar(long chatId, String texto) {
        if (!prop.ativo()) {
            return false;
        }
        try {
            if (tentar(pedido(chatId, texto))) {
                ok.incrementAndGet();
                return true;
            }
        } catch (IOException | RuntimeException e) {
            // ex.: token com espaço no meio faz o URI.create citar a URL inteira na mensagem
            LOG.warn("Chatbot: não foi possível montar ou enviar a mensagem: {}", e.getClass().getSimpleName());
        }
        falhas.incrementAndGet();
        return false;
    }

    private boolean tentar(HttpRequest pedido) {
        for (int tentativa = 1; tentativa <= 2; tentativa++) {
            try {
                int status = http().send(pedido, HttpResponse.BodyHandlers.discarding()).statusCode();
                if (status == 200) {
                    return true;
                }
                LOG.warn("Chatbot: o Telegram respondeu {} (tentativa {} de 2)", status, tentativa);
                if (status != 429 && status < 500) {
                    return false; // pedido recusado: tentar de novo daria o mesmo
                }
            } catch (IOException e) {
                LOG.warn("Chatbot: falha ao chamar o Telegram (tentativa {} de 2): {}", tentativa,
                        e.getClass().getSimpleName());
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                return false;
            }
        }
        return false;
    }

    private HttpRequest pedido(long chatId, String texto) throws IOException {
        Map<String, Object> corpo = new LinkedHashMap<>();
        corpo.put("chat_id", chatId);
        corpo.put("text", texto.length() <= TEXTO_MAX ? texto : texto.substring(0, TEXTO_MAX - 1) + "…");
        return HttpRequest.newBuilder(URI.create(prop.url() + "/bot" + prop.token() + "/sendMessage"))
                .timeout(Duration.ofMillis(prop.timeoutMs()))
                .header("Content-Type", "application/json")
                .POST(HttpRequest.BodyPublishers.ofString(json.writeValueAsString(corpo)))
                .build();
    }

    /** Criado no primeiro envio: com o módulo inativo não existe cliente HTTP nem a thread dele. */
    private synchronized HttpClient http() {
        if (http == null) {
            http = HttpClient.newBuilder().connectTimeout(Duration.ofMillis(prop.timeoutMs())).build();
        }
        return http;
    }

    long enviados() {
        return ok.get();
    }

    long falhos() {
        return falhas.get();
    }

    void zerarContadores() {
        ok.set(0);
        falhas.set(0);
    }
}
