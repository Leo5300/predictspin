package br.senai.predictspin.chat;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import br.senai.predictspin.chat.dto.MensagemChatRequisicao;
import br.senai.predictspin.chat.dto.RespostaChat;
import br.senai.predictspin.comum.RequisicaoInvalidaException;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;

@RestController
@RequestMapping("/api/v1/chat")
@Tag(name = "Chat", description = "Chat de consulta do painel e do app: só lê, não executa nenhuma ação")
public class ChatController {

    private static final Logger LOG = LoggerFactory.getLogger(ChatController.class);

    private final NucleoChat nucleo;
    private final LimitadorChat limitador;
    private final PropriedadesChat prop;

    public ChatController(NucleoChat nucleo, LimitadorChat limitador, PropriedadesChat prop) {
        this.nucleo = nucleo;
        this.limitador = limitador;
        this.prop = prop;
    }

    @PostMapping("/mensagens")
    @Operation(operationId = "enviarMensagemChat", summary = "Pergunta ao chat de consulta",
            description = "Comandos: /estado [código], /alarmes, /os e /ajuda (a barra é opcional; maiúscula e acento "
                    + "não contam). Qualquer usuário autenticado pode usar: o chat mostra o que as telas já mostram. "
                    + "Só lê; nada é gravado e o texto não vai para o log. Limite de tamanho e de mensagens por "
                    + "usuário em ps.chat (GET /api/v1/alarmes/limites).")
    @ApiResponse(responseCode = "200", description = "Resposta em blocos; comando nulo quando o texto não é um comando")
    @ApiResponse(responseCode = "400", description = "Texto vazio ou maior que o limite")
    @ApiResponse(responseCode = "401", description = "Sem token ou token inválido")
    @ApiResponse(responseCode = "429", description = "Mensagens demais; Retry-After diz quantos segundos esperar")
    public RespostaChat enviar(@RequestBody MensagemChatRequisicao requisicao, @AuthenticationPrincipal Jwt jwt) {
        String texto = requisicao == null ? null : requisicao.texto();
        if (texto == null || texto.isBlank()) {
            throw new RequisicaoInvalidaException("Escreva um comando, por exemplo /estado.");
        }
        if (texto.length() > prop.textoMax()) {
            throw new RequisicaoInvalidaException("O texto passa de " + prop.textoMax() + " caracteres.");
        }
        limitador.registrar(jwt.getSubject());
        RespostaChat resposta = nucleo.responder(texto, Canal.APLICATIVO);
        // só o comando reconhecido: o texto digitado nunca vai para o log
        LOG.info("Chat: comando={}", resposta.comando() == null ? "nenhum" : resposta.comando().codigo());
        return resposta;
    }
}
