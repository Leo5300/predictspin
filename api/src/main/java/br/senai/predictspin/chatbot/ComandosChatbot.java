package br.senai.predictspin.chatbot;

import org.springframework.stereotype.Component;

import br.senai.predictspin.chat.Canal;
import br.senai.predictspin.chat.NucleoChat;

/**
 * Adaptador do Telegram: pergunta ao núcleo do chat e converte os blocos da resposta em texto. Nenhuma regra de
 * alarme está aqui.
 */
@Component
class ComandosChatbot {

    static final String NAO_ENTENDI = NucleoChat.NAO_ENTENDI;
    static final String SEM_ORDENS = NucleoChat.SEM_ORDENS;
    static final String SEM_ALARMES = NucleoChat.SEM_ALARMES;
    static final String AJUDA = NucleoChat.APRESENTACAO + "\n" + TextoTelegram.AVISOS + "\n\n"
            + String.join("\n", NucleoChat.COMANDOS.stream().map(c -> c[0] + ": " + c[1]).toList());

    private final NucleoChat nucleo;

    ComandosChatbot(NucleoChat nucleo) {
        this.nucleo = nucleo;
    }

    /** Resposta para o texto de uma mensagem de chat autorizado. */
    String responder(String texto) {
        return TextoTelegram.renderizar(nucleo.responder(texto, Canal.TELEGRAM));
    }
}
