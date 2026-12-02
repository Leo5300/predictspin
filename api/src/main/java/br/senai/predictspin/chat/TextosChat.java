package br.senai.predictspin.chat;

import java.util.Locale;

import br.senai.predictspin.alarme.Nivel;
import br.senai.predictspin.alarme.Situacao;
import br.senai.predictspin.alerta.EstadoAlerta;
import br.senai.predictspin.alerta.dto.AlertaResposta;
import br.senai.predictspin.ordemservico.StatusOrdemServico;

/** Pedaços de texto do chat. Os rótulos são os mesmos do app. */
public final class TextosChat {

    public static final String SIMULADO = "SIMULADO · ";

    private static final Locale PT_BR = Locale.forLanguageTag("pt-BR");

    private TextosChat() {
    }

    public static String prefixo(boolean simulado) {
        return simulado ? SIMULADO : "";
    }

    public static String nivel(Nivel nivel) {
        return switch (nivel) {
            case NORMAL -> "NORMAL";
            case ATENCAO -> "ATENÇÃO";
            case ALARME -> "ALARME";
        };
    }

    /** Por que um ponto sem estado não foi avaliado. */
    public static String situacao(Situacao situacao) {
        return switch (situacao) {
            case SEM_REFERENCIA -> "SEM REFERÊNCIA";
            case SEM_REFERENCIA_COMPLETA -> "SEM REFERÊNCIA COMPLETA";
            case CALIBRACAO_DIFERENTE -> "CALIBRAÇÃO DIFERENTE";
            case NAO_AVALIAVEL -> "NÃO AVALIÁVEL";
            case AVALIADA -> "SEM AVALIAÇÃO";
        };
    }

    /** Código da situação de um ponto sem estado (para quem desenha). */
    public static String codigoDaSituacao(Situacao situacao) {
        return switch (situacao) {
            case SEM_REFERENCIA -> "sem_referencia";
            case SEM_REFERENCIA_COMPLETA -> "sem_referencia_completa";
            case CALIBRACAO_DIFERENTE -> "calibracao_diferente";
            case NAO_AVALIAVEL -> "nao_avaliavel";
            case AVALIADA -> "sem_avaliacao";
        };
    }

    public static String estado(EstadoAlerta estado) {
        return switch (estado) {
            case ATIVO_NAO_RECONHECIDO -> "ativo, não reconhecido";
            case ATIVO_RECONHECIDO -> "ativo, reconhecido";
            case NORMALIZADO_NAO_RECONHECIDO -> "voltou ao normal, não reconhecido";
            case ENCERRADO -> "encerrado";
            case SUPRIMIDO -> "suprimido";
        };
    }

    public static String status(StatusOrdemServico status) {
        return switch (status) {
            case ABERTA -> "aberta";
            case EM_ANDAMENTO -> "em andamento";
            case CONCLUIDA -> "concluída";
            case CANCELADA -> "cancelada";
        };
    }

    public static String g(double valor) {
        return String.format(PT_BR, "%.3f g", valor);
    }

    public static String rpm(double valor) {
        return Math.round(valor) + " rpm";
    }

    /**
     * A primeira parte da explicação da regra ("A·3X 1,7σ acima do típico; A·RMS ..." vira "A·3X 1,7σ acima do
     * típico"); no alerta de instrumento, sem o "Sensor A: " do começo. Nulo quando não há explicação.
     */
    public static String motivo(AlertaResposta alerta) {
        if (alerta.explicacao() == null) {
            return null;
        }
        String texto = alerta.explicacao();
        if ("instrumento".equals(alerta.tipo())) {
            texto = texto.replaceFirst("^Sensor \\w+: ", "");
        }
        texto = texto.split(";", 2)[0].trim();
        if (texto.endsWith(".")) {
            texto = texto.substring(0, texto.length() - 1);
        }
        return texto.isEmpty() ? null : cortar(texto, 120);
    }

    public static String cortar(String texto, int max) {
        return texto.length() <= max ? texto : texto.substring(0, max - 1).stripTrailing() + "…";
    }
}
