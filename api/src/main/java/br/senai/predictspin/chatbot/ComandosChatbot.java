package br.senai.predictspin.chatbot;

import java.util.Locale;

import org.springframework.stereotype.Component;

/** Os comandos do chat. Todos são só de leitura. */
@Component
class ComandosChatbot {

    static final String NAO_ENTENDI = "Não entendi. Mande /ajuda.";
    static final String AJUDA = """
            PredictSpin: monitoramento de vibração. Este chat só consulta; não reconhece, não assume e não conclui nada.

            /ajuda: o que o bot faz e os comandos""";

    /** Resposta para o texto de uma mensagem de chat autorizado. */
    String responder(String texto) {
        String[] partes = texto.trim().split("\\s+");
        // em grupo o Telegram manda "/estado@nome_do_bot"
        String comando = partes[0].toLowerCase(Locale.ROOT).replaceFirst("@.*$", "");
        return switch (comando) {
            case "/start", "/ajuda" -> AJUDA;
            default -> NAO_ENTENDI;
        };
    }
}
