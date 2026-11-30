package br.senai.predictspin.chatbot;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.properties.bind.Binder;
import org.springframework.boot.context.properties.source.MapConfigurationPropertySource;

import com.fasterxml.jackson.databind.ObjectMapper;

import ch.qos.logback.classic.Level;
import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.classic.spi.IThrowableProxy;
import ch.qos.logback.core.read.ListAppender;

/**
 * O cliente do Telegram contra o servidor falso: envio, nova tentativa e, sobretudo, o token fora do log em todos
 * os caminhos de falha. O log é capturado na raiz, no nível mais detalhado, com as pilhas das exceções.
 */
class ClienteTelegramTest {

    private final TelegramFalso falso = new TelegramFalso();
    private final ListAppender<ILoggingEvent> registro = new ListAppender<>();
    private Logger raiz;
    private Level nivelAntes;

    @BeforeEach
    void capturarOLog() {
        raiz = (Logger) LoggerFactory.getLogger(org.slf4j.Logger.ROOT_LOGGER_NAME);
        nivelAntes = raiz.getLevel();
        raiz.setLevel(Level.TRACE);
        registro.start();
        raiz.addAppender(registro);
    }

    @AfterEach
    void soltarOLog() {
        raiz.detachAppender(registro);
        raiz.setLevel(nivelAntes);
        falso.parar();
    }

    private ClienteTelegram cliente(boolean habilitado, String token, String url) {
        // folga no tempo limite: o primeiro envio da JVM inclui o aquecimento do cliente e do servidor falso
        return cliente(habilitado, token, url, 8000);
    }

    private ClienteTelegram cliente(boolean habilitado, String token, String url, int timeoutMs) {
        return new ClienteTelegram(new PropriedadesChatbot(habilitado, token, "", "", url, timeoutMs, true, 15, 10),
                new ObjectMapper());
    }

    /**
     * Mensagem formatada e, para cada exceção anexada, classe, mensagem e causas. Só fica de fora o log do próprio
     * servidor falso (com.sun.net.httpserver), que roda na mesma JVM e registra a linha de cada pedido recebido;
     * o log do cliente HTTP do JDK continua dentro.
     */
    private List<String> linhas() {
        List<String> r = new ArrayList<>();
        for (ILoggingEvent e : List.copyOf(registro.list)) {
            if (e.getLoggerName().contains("net.httpserver")) {
                continue;
            }
            r.add(e.getFormattedMessage());
            for (IThrowableProxy t = e.getThrowableProxy(); t != null; t = t.getCause()) {
                r.add(t.getClassName() + ": " + t.getMessage());
            }
        }
        return r;
    }

    private void tokenForaDoLog(String token) {
        assertThat(linhas()).noneMatch(l -> l.contains(token) || l.contains("/bot123456"));
    }

    @Test
    void enviaParaOChatComOTokenSoNaUrl() {
        ClienteTelegram c = cliente(true, TelegramFalso.TOKEN, falso.url());
        assertThat(c.enviar(-100123L, "olá")).isTrue();
        assertThat(falso.pedidos).hasSize(1);
        assertThat(falso.pedidos.get(0).caminho()).isEqualTo("/bot" + TelegramFalso.TOKEN + "/sendMessage");
        assertThat(falso.pedidos.get(0).chatId()).isEqualTo(-100123L);
        assertThat(falso.pedidos.get(0).texto()).isEqualTo("olá");
        assertThat(c.enviados()).isEqualTo(1);
        assertThat(c.falhos()).isZero();
        tokenForaDoLog(TelegramFalso.TOKEN);
    }

    @Test
    void textoLongoECortadoNoLimiteDoTelegram() {
        cliente(true, TelegramFalso.TOKEN, falso.url()).enviar(1, "x".repeat(5000));
        assertThat(falso.pedidos.get(0).texto()).hasSize(ClienteTelegram.TEXTO_MAX).endsWith("…");
    }

    @Test
    void erroDoServidorTentaMaisUmaVezEViraFalha() {
        falso.modo.set(TelegramFalso.Modo.ERRO_500);
        ClienteTelegram c = cliente(true, TelegramFalso.TOKEN, falso.url());
        assertThat(c.enviar(1, "a")).isFalse();
        assertThat(falso.pedidos).hasSize(2);
        assertThat(c.falhos()).isEqualTo(1);
        assertThat(linhas()).anyMatch(l -> l.contains("respondeu 500 (tentativa 2 de 2)"));
        tokenForaDoLog(TelegramFalso.TOKEN);
    }

    @Test
    void recusaNaoTentaDeNovo() {
        falso.modo.set(TelegramFalso.Modo.RECUSA_401);
        assertThat(cliente(true, TelegramFalso.TOKEN, falso.url()).enviar(1, "a")).isFalse();
        assertThat(falso.pedidos).hasSize(1);
        tokenForaDoLog(TelegramFalso.TOKEN);
    }

    @Test
    void tempoLimiteTentaMaisUmaVezSemVazarOToken() {
        falso.modo.set(TelegramFalso.Modo.FORA_DO_AR);
        assertThat(cliente(true, TelegramFalso.TOKEN, falso.url(), 800).enviar(1, "a")).isFalse();
        assertThat(falso.pedidos).hasSize(2);
        assertThat(linhas()).anyMatch(l -> l.contains("falha ao chamar o Telegram (tentativa 2 de 2)"));
        tokenForaDoLog(TelegramFalso.TOKEN);
    }

    @Test
    void conexaoRecusadaNaoVazaOToken() {
        String url = falso.url();
        falso.parar();
        ClienteTelegram c = cliente(true, TelegramFalso.TOKEN, url);
        assertThat(c.enviar(1, "a")).isFalse();
        assertThat(c.falhos()).isEqualTo(1);
        tokenForaDoLog(TelegramFalso.TOKEN);
    }

    @Test
    void tokenMalFormadoNaoVazaPelaMensagemDaExcecao() {
        // um espaço no meio faz o URI.create lançar uma exceção cuja mensagem traz a URL inteira
        String torto = "123456:token com espaco inventado";
        assertThat(cliente(true, torto, falso.url()).enviar(1, "a")).isFalse();
        assertThat(falso.pedidos).isEmpty();
        assertThat(linhas()).anyMatch(l -> l.contains("IllegalArgumentException"));
        tokenForaDoLog(torto);
    }

    @Test
    void inativoNaoEnviaNada() {
        assertThat(cliente(false, TelegramFalso.TOKEN, falso.url()).enviar(1, "a")).isFalse();
        assertThat(cliente(true, "  ", falso.url()).enviar(1, "a")).isFalse();
        assertThat(falso.pedidos).isEmpty();
    }

    /** Variável declarada e em branco (como no .env.example) chega como texto vazio. */
    @Test
    void variaveisEmBrancoDeixamOModuloDesligado() {
        var origem = new MapConfigurationPropertySource(Map.of("ps.chatbot.habilitado", "", "ps.chatbot.token", "",
                "ps.chatbot.webhook-segredo", "", "ps.chatbot.chats", ""));
        PropriedadesChatbot p = new Binder(origem).bindOrCreate("ps.chatbot", PropriedadesChatbot.class);
        assertThat(p.habilitado()).isFalse();
        assertThat(p.ativo()).isFalse();
        assertThat(p.temSegredo()).isFalse();
        assertThat(p.chatsAutorizados()).isEmpty();
        assertThat(p.url()).isEqualTo("https://api.telegram.org");
    }

    @Test
    void propriedadesNaoSeMostramEIgnoramChatInvalido() {
        PropriedadesChatbot p = new PropriedadesChatbot(true, " " + TelegramFalso.TOKEN + "\n", TelegramFalso.SEGREDO,
                " 111, -222 ,abc,,111", falso.url(), 1000, true, 15, 10);
        assertThat(p.token()).isEqualTo(TelegramFalso.TOKEN);
        assertThat(p.chatsAutorizados()).containsExactly(111L, -222L);
        assertThat(p.toString()).doesNotContain(TelegramFalso.TOKEN).doesNotContain(TelegramFalso.SEGREDO)
                .doesNotContain("111");
        PropriedadesChatbot vazio = new PropriedadesChatbot(false, null, null, null, "", 1, true, 15, 10);
        assertThat(vazio.ativo()).isFalse();
        assertThat(vazio.temSegredo()).isFalse();
        assertThat(vazio.chatsAutorizados()).isEmpty();
    }
}
