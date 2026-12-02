package br.senai.predictspin.chat;

import com.fasterxml.jackson.annotation.JsonValue;

/** O que cada bloco da resposta é; quem desenha decide a forma. */
public enum TipoBloco {
    /** Título de uma lista ("Alarmes em aberto: 3"). */
    TITULO,
    /** Primeira linha do /estado: a máquina e o estado dela. */
    TITULO_MAQUINA,
    /** Rotação e marcha. */
    ROTACAO,
    /** Um ponto (A, B ou C) com estado e RMS. */
    PONTO,
    /** Há quanto tempo o dado chegou. */
    IDADE,
    /** Um alarme ou alerta de instrumento. */
    ALARME,
    /** Uma ordem de serviço. */
    OS,
    /** Um comando e o que ele faz (lista de ajuda). */
    COMANDO,
    /** Um aviso curto ("Não entendi", "Mostrando 10 de 14"). */
    AVISO,
    /** Texto simples. */
    TEXTO;

    @JsonValue
    public String codigo() {
        return name().toLowerCase(java.util.Locale.ROOT);
    }
}
