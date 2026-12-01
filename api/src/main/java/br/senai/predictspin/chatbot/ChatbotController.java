package br.senai.predictspin.chatbot;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import br.senai.predictspin.chatbot.dto.AtualizacaoTelegramRequisicao;
import br.senai.predictspin.chatbot.dto.ChatbotDiagnosticoResposta;
import br.senai.predictspin.config.OpenApiConfig;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;

@RestController
@RequestMapping("/api/v1/chatbot")
@Tag(name = "Chatbot", description = "Chat do Telegram: consulta e avisos de alarme")
public class ChatbotController {

    private final ChatbotService chatbot;

    public ChatbotController(ChatbotService chatbot) {
        this.chatbot = chatbot;
    }

    @PostMapping("/telegram")
    @Operation(operationId = "receberAtualizacaoTelegram", summary = "Webhook do Telegram",
            description = "Só o Telegram chama, com o secret_token do setWebhook no cabeçalho "
                    + "X-Telegram-Bot-Api-Secret-Token. Responde 200 na hora; a resposta ao chat sai depois, por "
                    + "outra chamada. update_id repetido e o que não é mensagem de texto são ignorados.",
            security = @SecurityRequirement(name = OpenApiConfig.ESQUEMA_TELEGRAM))
    @ApiResponse(responseCode = "200", description = "Recebido")
    @ApiResponse(responseCode = "401", description = "Segredo ausente ou errado, ou módulo desligado")
    public void receberAtualizacao(@RequestBody AtualizacaoTelegramRequisicao atualizacao) {
        chatbot.receber(atualizacao);
    }

    @GetMapping("/diagnostico")
    @Operation(operationId = "diagnosticoChatbot",
            summary = "Situação do chat do Telegram desde que a API iniciou (só ADMIN)",
            description = "Não devolve o token, o segredo nem nenhum chat_id.")
    public ChatbotDiagnosticoResposta diagnosticoChatbot() {
        return chatbot.diagnostico();
    }
}
