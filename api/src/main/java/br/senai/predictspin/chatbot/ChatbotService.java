package br.senai.predictspin.chatbot;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Iterator;
import java.util.LinkedHashSet;
import java.util.Set;
import java.util.concurrent.atomic.AtomicLong;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import br.senai.predictspin.chatbot.dto.AtualizacaoTelegramRequisicao;
import br.senai.predictspin.chatbot.dto.ChatbotDiagnosticoResposta;
import jakarta.annotation.PreDestroy;

/**
 * O que chega pelo webhook: descarta update_id repetido (o Telegram reenvia quando não recebe 2xx), fica só com
 * mensagem de texto e responde numa thread própria, para o webhook voltar 200 na hora. Do usuário só o chat_id é
 * usado, e ele não é gravado. Chat fora de CHATBOT_CHATS recebe uma resposta fixa, sem nenhum dado, e o chat_id
 * vai para o log para poder ser cadastrado.
 */
@Service
public class ChatbotService {

    static final String NAO_AUTORIZADO = "Este chat não está autorizado.";
    static final String FALHA_NA_CONSULTA = "Não consegui consultar agora. Tente de novo em instantes.";
    /** Quantos update_id recentes ficam na memória (depois de um reinício a lista recomeça vazia). */
    static final int IDS_LEMBRADOS = 1000;

    private static final Logger LOG = LoggerFactory.getLogger(ChatbotService.class);

    private final PropriedadesChatbot prop;
    private final ComandosChatbot comandos;
    private final ClienteTelegram telegram;
    private final AvisosChatbot avisos;
    private final Clock relogio;
    private final Instant desde;
    private final Set<Long> chats;
    private final FilaChatbot fila;
    private final Set<Long> vistos = new LinkedHashSet<>();
    private final AtomicLong recebidos = new AtomicLong();
    private final AtomicLong repetidos = new AtomicLong();
    private volatile Instant ultimoUpdateEm;

    ChatbotService(PropriedadesChatbot prop, ComandosChatbot comandos, ClienteTelegram telegram,
                   AvisosChatbot avisos, Clock relogio) {
        this.prop = prop;
        this.comandos = comandos;
        this.telegram = telegram;
        this.avisos = avisos;
        this.relogio = relogio;
        this.desde = relogio.instant();
        this.chats = prop.chatsAutorizados();
        this.fila = new FilaChatbot("chatbot-comandos", prop.filaMax());
        if (prop.ativo()) {
            LOG.info("Chatbot ativo: {} chat(s) autorizado(s){}", chats.size(),
                    prop.temSegredo() ? "" : "; sem TELEGRAM_WEBHOOK_SEGREDO o webhook recusa tudo");
        } else if (prop.habilitado()) {
            LOG.warn("Chatbot habilitado sem TELEGRAM_BOT_TOKEN: o módulo não sobe");
        }
    }

    @PreDestroy
    void parar() {
        fila.parar();
    }

    public void receber(AtualizacaoTelegramRequisicao atualizacao) {
        Long updateId = atualizacao.updateId();
        if (!prop.ativo() || updateId == null) {
            return;
        }
        if (!marcarNovo(updateId)) {
            repetidos.incrementAndGet();
            return;
        }
        recebidos.incrementAndGet();
        ultimoUpdateEm = relogio.instant();
        var mensagem = atualizacao.message();
        if (mensagem == null || mensagem.chat() == null || mensagem.chat().id() == null || mensagem.text() == null
                || mensagem.text().isBlank()) {
            return; // só mensagem de texto
        }
        long chatId = mensagem.chat().id();
        String texto = mensagem.text();
        fila.executar(() -> atender(chatId, texto));
    }

    private boolean marcarNovo(long updateId) {
        synchronized (vistos) {
            if (!vistos.add(updateId)) {
                return false;
            }
            if (vistos.size() > IDS_LEMBRADOS) {
                Iterator<Long> maisAntigo = vistos.iterator();
                maisAntigo.next();
                maisAntigo.remove();
            }
            return true;
        }
    }

    private void atender(long chatId, String texto) {
        if (!chats.contains(chatId)) {
            LOG.info("Chatbot: mensagem de chat não autorizado, chat_id={}", chatId);
            telegram.enviar(chatId, NAO_AUTORIZADO);
            return;
        }
        String resposta;
        try {
            resposta = comandos.responder(texto);
        } catch (RuntimeException e) {
            LOG.warn("Chatbot: erro ao responder um comando: {}", e.toString());
            resposta = FALHA_NA_CONSULTA;
        }
        telegram.enviar(chatId, resposta);
    }

    /** Contadores desde a subida da API; nada aqui identifica o bot nem quem fala com ele. */
    public ChatbotDiagnosticoResposta diagnostico() {
        return new ChatbotDiagnosticoResposta(prop.habilitado(), prop.ativo(), prop.temSegredo(), chats.size(),
                prop.avisarSimulado(), prop.intervaloMin(), desde, ultimoUpdateEm, recebidos.get(), repetidos.get(),
                telegram.enviados(), telegram.falhos(), avisos.segurados(),
                fila.descartados() + avisos.descartados());
    }

    Instant ultimoUpdateEm() {
        return ultimoUpdateEm;
    }

    long recebidos() {
        return recebidos.get();
    }

    long repetidos() {
        return repetidos.get();
    }

    boolean aguardarOcioso(Duration limite) throws InterruptedException {
        return fila.aguardarOcioso(limite);
    }

    /** Os contadores valem desde a subida da API; os testes zeram (e esquecem os update_id) entre os casos. */
    void zerar() {
        synchronized (vistos) {
            vistos.clear();
        }
        recebidos.set(0);
        repetidos.set(0);
        ultimoUpdateEm = null;
        fila.zerarContadores();
    }
}
