package br.senai.predictspin.chatbot;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.Clock;
import java.time.Duration;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;

import br.senai.predictspin.chatbot.dto.AtualizacaoTelegramRequisicao;

/** O que o teste de ponta a ponta não alcança: a falha num comando e o limite da lista de update_id. */
class ChatbotServiceTest {

    private final ComandosChatbot comandos = mock(ComandosChatbot.class);
    private final ClienteTelegram telegram = mock(ClienteTelegram.class);
    private final ChatbotService chatbot = new ChatbotService(
            new PropriedadesChatbot(true, "token-inventado", "segredo", "1", "http://127.0.0.1:1", 100, true, 15, 10),
            comandos, telegram, mock(AvisosChatbot.class), Clock.systemUTC());

    @AfterEach
    void parar() {
        chatbot.parar();
    }

    private static AtualizacaoTelegramRequisicao texto(long updateId, String texto) {
        return new AtualizacaoTelegramRequisicao(updateId, new AtualizacaoTelegramRequisicao.Mensagem(
                new AtualizacaoTelegramRequisicao.Chat(1L), texto));
    }

    @Test
    void erroNumComandoViraRespostaCurtaSemDetalhe() throws InterruptedException {
        when(comandos.responder(anyString())).thenThrow(new IllegalStateException("detalhe interno do banco"));
        chatbot.receber(texto(1, "/estado"));
        assertThat(chatbot.aguardarOcioso(Duration.ofSeconds(5))).isTrue();
        verify(telegram).enviar(1L, ChatbotService.FALHA_NA_CONSULTA);
    }

    @Test
    void soOsUltimosUpdateIdFicamNaMemoria() {
        // sem mensagem: conta o update_id sem pôr nada na fila
        for (long id = 0; id <= ChatbotService.IDS_LEMBRADOS; id++) {
            chatbot.receber(new AtualizacaoTelegramRequisicao(id, null));
        }
        chatbot.receber(new AtualizacaoTelegramRequisicao((long) ChatbotService.IDS_LEMBRADOS, null));
        assertThat(chatbot.repetidos()).isEqualTo(1);
        chatbot.receber(new AtualizacaoTelegramRequisicao(0L, null)); // o mais antigo já saiu da lista
        assertThat(chatbot.repetidos()).isEqualTo(1);
        assertThat(chatbot.recebidos()).isEqualTo(ChatbotService.IDS_LEMBRADOS + 2);
    }
}
