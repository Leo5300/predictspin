package br.senai.predictspin.comum;

/** Limite de tentativas excedido (login, chat): responde 429 com o cabeçalho Retry-After. */
public class MuitasTentativasException extends RuntimeException {

    private final long segundosParaNovaTentativa;

    public MuitasTentativasException(long segundosParaNovaTentativa) {
        super("Muitas tentativas de login. Tente novamente mais tarde.");
        this.segundosParaNovaTentativa = segundosParaNovaTentativa;
    }

    public MuitasTentativasException(long segundosParaNovaTentativa, String mensagem) {
        super(mensagem);
        this.segundosParaNovaTentativa = segundosParaNovaTentativa;
    }

    public long getSegundosParaNovaTentativa() {
        return segundosParaNovaTentativa;
    }
}
