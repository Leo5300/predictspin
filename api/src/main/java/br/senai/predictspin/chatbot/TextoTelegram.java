package br.senai.predictspin.chatbot;

import java.util.List;
import java.util.stream.Collectors;

import br.senai.predictspin.chat.ComandoChat;
import br.senai.predictspin.chat.IdadeDoDado;
import br.senai.predictspin.chat.TextosChat;
import br.senai.predictspin.chat.TipoBloco;
import br.senai.predictspin.chat.dto.BlocoChat;
import br.senai.predictspin.chat.dto.RespostaChat;

/**
 * Converte os blocos do núcleo do chat no texto que o Telegram recebe. O texto é o mesmo de antes do núcleo
 * (travado por TextoDoTelegramRegressaoTest): o que mudou foi só de onde ele vem.
 */
final class TextoTelegram {

    static final String AVISOS = "Com o chat autorizado, chegam avisos de alarme, de OS aberta e de problema no sensor.";
    static final String VEJA_TODOS = " Veja todos no painel.";

    private TextoTelegram() {
    }

    static String renderizar(RespostaChat resposta) {
        List<BlocoChat> blocos = resposta.blocos();
        if (resposta.comando() == null) {
            // fora do Telegram a lista de comandos acompanha o "não entendi"; aqui o texto é só a frase
            return blocos.get(0).texto();
        }
        if (resposta.comando() == ComandoChat.AJUDA) {
            return blocos.stream().filter(b -> b.tipo() == TipoBloco.TEXTO).map(BlocoChat::texto)
                    .collect(Collectors.joining("\n")) + "\n" + AVISOS + "\n\n"
                    + blocos.stream().filter(b -> b.tipo() == TipoBloco.COMANDO)
                            .map(b -> b.rotulo() + ": " + b.texto()).collect(Collectors.joining("\n"));
        }
        if (blocos.get(0).tipo() == TipoBloco.TITULO) {
            return lista(blocos);
        }
        return blocos.stream().map(TextoTelegram::linha).collect(Collectors.joining("\n"));
    }

    private static String lista(List<BlocoChat> blocos) {
        StringBuilder t = new StringBuilder(blocos.get(0).texto());
        int i = 0;
        for (BlocoChat b : blocos.subList(1, blocos.size())) {
            if (b.tipo() == TipoBloco.AVISO) {
                t.append("\n\n").append(b.texto()).append(VEJA_TODOS);
            } else {
                t.append("\n\n").append(++i).append(". ").append(linha(b));
            }
        }
        return t.toString();
    }

    private static String linha(BlocoChat b) {
        return switch (b.tipo()) {
            case TITULO_MAQUINA -> TextosChat.prefixo(b.simulado()) + b.maquina() + " · " + b.estado().texto();
            case PONTO -> b.ponto() + ": " + b.estado().texto()
                    + (b.rmsG() == null ? "" : " · RMS " + TextosChat.g(b.rmsG()));
            case ALARME -> TextosChat.prefixo(b.simulado()) + b.maquina() + " · ponto " + b.ponto() + " · "
                    + b.nivel().texto() + "\n" + b.estado().texto() + " · há " + IdadeDoDado.formatar(b.haSegundos())
                    + (b.motivo() == null ? "" : "\n" + b.motivo());
            case OS -> TextosChat.prefixo(b.simulado()) + b.numero() + " · " + b.maquina() + " · ponto " + b.ponto()
                    + " · " + b.estado().texto() + "\n" + b.motivo();
            default -> b.texto();
        };
    }
}
