package br.senai.predictspin.chatbot;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

import br.senai.predictspin.telemetria.ModoJanela;

/** A mesma regra de mobile/src/dominio/idade.ts. */
class IdadeDoDadoTest {

    @Test
    void limiarCurtoSoComModoRapidoAtivoEUltimaJanelaRapida() {
        assertThat(IdadeDoDado.limiarVelhoS(ModoJanela.NORMAL, false)).isEqualTo(15);
        assertThat(IdadeDoDado.limiarVelhoS(ModoJanela.NORMAL, true)).isEqualTo(15);
        assertThat(IdadeDoDado.limiarVelhoS(ModoJanela.RAPIDO, false)).isEqualTo(15);
        assertThat(IdadeDoDado.limiarVelhoS(ModoJanela.RAPIDO, true)).isEqualTo(4);
    }

    @Test
    void velhoSoDepoisDoLimiar() {
        assertThat(IdadeDoDado.velho(0, 15)).isFalse();
        assertThat(IdadeDoDado.velho(15, 15)).isFalse();
        assertThat(IdadeDoDado.velho(15.1, 15)).isTrue();
        assertThat(IdadeDoDado.velho(16, 15)).isTrue();
        assertThat(IdadeDoDado.velho(4, 4)).isFalse();
        assertThat(IdadeDoDado.velho(5, 4)).isTrue();
    }

    @Test
    void idadeEmPalavrasCurtas() {
        assertThat(IdadeDoDado.formatar(-3)).isEqualTo("0 s");
        assertThat(IdadeDoDado.formatar(8)).isEqualTo("8 s");
        assertThat(IdadeDoDado.formatar(59)).isEqualTo("59 s");
        assertThat(IdadeDoDado.formatar(60)).isEqualTo("1 min");
        assertThat(IdadeDoDado.formatar(3599)).isEqualTo("59 min");
        assertThat(IdadeDoDado.formatar(3600)).isEqualTo("1 h");
        assertThat(IdadeDoDado.formatar(86_399)).isEqualTo("23 h");
        assertThat(IdadeDoDado.formatar(86_400 * 2 + 5)).isEqualTo("2 d");
    }
}
