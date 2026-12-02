package br.senai.predictspin.chat;

import com.fasterxml.jackson.annotation.JsonValue;

/** Os comandos de consulta do chat. */
public enum ComandoChat {
    ESTADO,
    ALARMES,
    OS,
    AJUDA;

    @JsonValue
    public String codigo() {
        return name().toLowerCase(java.util.Locale.ROOT);
    }
}
