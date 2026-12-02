package br.senai.predictspin.chat;

import br.senai.predictspin.telemetria.ModoJanela;

/**
 * Idade do dado, com a mesma regra do app (mobile/src/dominio/idade.ts): "dado velho" é a última janela ter
 * chegado há mais de 15 s no modo normal, ou de 4 s no modo rápido. A idade conta da chegada à API.
 */
public final class IdadeDoDado {

    public static final int LIMIAR_VELHO_NORMAL_S = 15;
    public static final int LIMIAR_VELHO_RAPIDO_S = 4;

    private IdadeDoDado() {
    }

    /**
     * O limiar curto só vale com a máquina de fato em modo rápido E a última janela já rápida. Na troca de ritmo
     * vale o longo, senão o dado pareceria velho por um instante sem ter parado de chegar.
     */
    public static int limiarVelhoS(ModoJanela modoDaUltimaJanela, boolean modoRapidoAtivo) {
        return modoDaUltimaJanela == ModoJanela.RAPIDO && modoRapidoAtivo
                ? LIMIAR_VELHO_RAPIDO_S : LIMIAR_VELHO_NORMAL_S;
    }

    /** Velho só depois do limiar: com a idade igual a ele o dado ainda vale. */
    public static boolean velho(double idadeS, int limiarS) {
        return idadeS > limiarS;
    }

    /** Em palavras curtas, como no app: "8 s", "4 min", "3 h", "2 d". */
    public static String formatar(long segundos) {
        long s = Math.max(0, segundos);
        if (s < 60) {
            return s + " s";
        }
        if (s < 3600) {
            return s / 60 + " min";
        }
        if (s < 86_400) {
            return s / 3600 + " h";
        }
        return s / 86_400 + " d";
    }
}
