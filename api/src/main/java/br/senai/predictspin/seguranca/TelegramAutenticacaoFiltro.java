package br.senai.predictspin.seguranca;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.List;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;

import br.senai.predictspin.chatbot.PropriedadesChatbot;

/**
 * Autentica o webhook do Telegram pelo cabeçalho X-Telegram-Bot-Api-Secret-Token, comparado em tempo constante
 * com TELEGRAM_WEBHOOK_SEGREDO. Sem o segredo configurado, ou com o chat desligado, ninguém entra. Só é usado
 * na cadeia de segurança do webhook.
 */
public class TelegramAutenticacaoFiltro extends OncePerRequestFilter {

    public static final String CABECALHO_SEGREDO = "X-Telegram-Bot-Api-Secret-Token";
    public static final String PAPEL_TELEGRAM = "ROLE_TELEGRAM";

    private final PropriedadesChatbot chatbot;

    public TelegramAutenticacaoFiltro(PropriedadesChatbot chatbot) {
        this.chatbot = chatbot;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest req, HttpServletResponse resp, FilterChain cadeia)
            throws ServletException, IOException {
        String segredo = req.getHeader(CABECALHO_SEGREDO);
        if (segredo != null && chatbot.ativo() && chatbot.temSegredo() && MessageDigest.isEqual(
                segredo.getBytes(StandardCharsets.UTF_8), chatbot.webhookSegredo().getBytes(StandardCharsets.UTF_8))) {
            var autenticacao = new UsernamePasswordAuthenticationToken("telegram", null,
                    List.of(new SimpleGrantedAuthority(PAPEL_TELEGRAM)));
            SecurityContext contexto = SecurityContextHolder.createEmptyContext();
            contexto.setAuthentication(autenticacao);
            SecurityContextHolder.setContext(contexto);
        }
        cadeia.doFilter(req, resp);
    }
}
