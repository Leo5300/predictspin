package br.senai.predictspin.alerta;

import java.util.Optional;

import br.senai.predictspin.alarme.Nivel;
import br.senai.predictspin.alerta.dto.AlertaResposta;

/**
 * Quando um acontecimento vira aviso para uma pessoa, no push do app e no chat do Telegram (ISA-18.2: só o que
 * exige ação, nunca por janela): alerta de máquina que ENTRA em ALARME (abrindo já em alarme ou piorando para
 * alarme) e alerta de instrumento que abre; nunca alerta suprimido nem o que nasce em ensaio de condição. OS,
 * só quando abre.
 */
public final class CriterioDeAviso {

    public enum Tipo {
        ALARME, INSTRUMENTO
    }

    private CriterioDeAviso() {
    }

    public static Optional<Tipo> doAlerta(String acao, AlertaResposta a) {
        if (a.duranteEnsaioDeCondicao() || a.estado() == EstadoAlerta.SUPRIMIDO) {
            return Optional.empty();
        }
        if ("instrumento".equals(a.tipo())) {
            return "abriu".equals(acao) ? Optional.of(Tipo.INSTRUMENTO) : Optional.empty();
        }
        boolean entrouEmAlarme = ("abriu".equals(acao) || "piorou".equals(acao)) && a.nivel() == Nivel.ALARME;
        return entrouEmAlarme ? Optional.of(Tipo.ALARME) : Optional.empty();
    }

    public static boolean daOrdemServico(String acao) {
        return "aberta".equals(acao);
    }
}
