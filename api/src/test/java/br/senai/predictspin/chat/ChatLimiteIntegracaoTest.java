package br.senai.predictspin.chat;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.context.TestPropertySource;

import br.senai.predictspin.IntegracaoBase;

/** O limite de mensagens por usuário (ps.chat), com um valor pequeno para o teste. */
@TestPropertySource(properties = {"ps.chat.mensagens=3", "ps.chat.janela-s=60"})
class ChatLimiteIntegracaoTest extends IntegracaoBase {

    private org.springframework.test.web.servlet.ResultActions enviarComo(String token) throws Exception {
        return mvc.perform(comToken(post("/api/v1/chat/mensagens"), token).contentType(MediaType.APPLICATION_JSON)
                .content("{\"texto\":\"/ajuda\"}"));
    }

    @Test
    void passandoDoLimiteDa429ComRetryAfterSoParaAqueleUsuario() throws Exception {
        String admin = tokenAdmin();
        String operador = tokenDe("OPERADOR");
        for (int i = 0; i < 3; i++) {
            enviarComo(admin).andExpect(status().isOk());
        }
        enviarComo(admin).andExpect(status().isTooManyRequests())
                .andExpect(header().exists("Retry-After"))
                .andExpect(jsonPath("$.status").value(429))
                .andExpect(jsonPath("$.mensagem").value(org.hamcrest.Matchers.startsWith("Muitas mensagens")));
        // outro usuário não é afetado
        enviarComo(operador).andExpect(status().isOk());
    }
}
