package br.senai.predictspin.chatbot;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;

import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Component;

import br.senai.predictspin.alarme.AvaliacaoService;
import br.senai.predictspin.alarme.Nivel;
import br.senai.predictspin.alarme.dto.AvaliacaoResposta;
import br.senai.predictspin.alerta.AlertaService;
import br.senai.predictspin.alerta.AlertaSql;
import br.senai.predictspin.alerta.EstadoAlerta;
import br.senai.predictspin.alerta.dto.AlertaResposta;
import br.senai.predictspin.comum.Pagina;
import br.senai.predictspin.comum.RecursoNaoEncontradoException;
import br.senai.predictspin.maquina.MaquinaService;
import br.senai.predictspin.maquina.ModoRapidoService;
import br.senai.predictspin.maquina.dto.MaquinaResposta;
import br.senai.predictspin.ordemservico.OrdemServicoService;
import br.senai.predictspin.ordemservico.OrdemServicoSql;
import br.senai.predictspin.ordemservico.StatusOrdemServico;
import br.senai.predictspin.ordemservico.dto.OrdemServicoResposta;
import br.senai.predictspin.referencia.Medida;
import br.senai.predictspin.telemetria.ConsultaTelemetriaService;
import br.senai.predictspin.telemetria.dto.UltimaJanelaResposta;

/**
 * Os comandos do chat. Todos são só de leitura e usam os mesmos serviços das rotas da API: nenhuma regra de
 * alarme é recalculada aqui.
 */
@Component
class ComandosChatbot {

    static final String NAO_ENTENDI = "Não entendi. Mande /ajuda.";
    static final String AJUDA = """
            PredictSpin: monitoramento de vibração. Este chat só consulta; não reconhece, não assume e não conclui nada.
            Com o chat autorizado, chegam avisos de alarme, de OS aberta e de problema no sensor.

            /estado [código]: máquina agora (ex.: /estado TORNO-01)
            /alarmes: alarmes em aberto
            /os: ordens de serviço abertas e em andamento
            /ajuda: esta mensagem""";
    static final String SEM_ALARMES = "Nenhum alarme em aberto.";
    static final String SEM_ORDENS = "Nenhuma ordem de serviço aberta ou em andamento.";
    static final int MAXIMO_ITENS = 10;

    private static final List<String> PONTOS = List.of("A", "B", "C");
    private static final List<EstadoAlerta> ESTADOS_EM_ABERTO = List.of(EstadoAlerta.ATIVO_NAO_RECONHECIDO,
            EstadoAlerta.ATIVO_RECONHECIDO, EstadoAlerta.NORMALIZADO_NAO_RECONHECIDO, EstadoAlerta.SUPRIMIDO);
    private static final List<String> PRIORIDADES = List.of("alta", "baixa");

    private final MaquinaService maquinas;
    private final AvaliacaoService avaliacoes;
    private final AlertaService alertas;
    private final OrdemServicoService ordens;
    private final ConsultaTelemetriaService telemetria;
    private final ModoRapidoService modoRapido;
    private final Clock relogio;

    ComandosChatbot(MaquinaService maquinas, AvaliacaoService avaliacoes, AlertaService alertas,
                    OrdemServicoService ordens, ConsultaTelemetriaService telemetria, ModoRapidoService modoRapido,
                    Clock relogio) {
        this.maquinas = maquinas;
        this.avaliacoes = avaliacoes;
        this.alertas = alertas;
        this.ordens = ordens;
        this.telemetria = telemetria;
        this.modoRapido = modoRapido;
        this.relogio = relogio;
    }

    /** Resposta para o texto de uma mensagem de chat autorizado. */
    String responder(String texto) {
        String[] partes = texto.trim().split("\\s+");
        // em grupo o Telegram manda "/estado@nome_do_bot"
        String comando = partes[0].toLowerCase(Locale.ROOT).replaceFirst("@.*$", "");
        return switch (comando) {
            case "/start", "/ajuda" -> AJUDA;
            case "/estado" -> estado(partes.length > 1 ? partes[1] : null);
            case "/alarmes" -> alarmes();
            case "/os" -> ordensDeServico();
            default -> NAO_ENTENDI;
        };
    }

    // ------------------------------------------------------------------ /estado

    /** Dado real; só sem nenhuma janela real é que entra o simulado, marcado. */
    private String estado(String codigo) {
        List<MaquinaResposta> lista = maquinas.listar(PageRequest.of(0, 200)).conteudo();
        if (lista.isEmpty()) {
            return "Nenhuma máquina cadastrada.";
        }
        Optional<MaquinaResposta> escolhida = codigo == null ? Optional.of(lista.get(0))
                : lista.stream().filter(m -> m.codigo().equalsIgnoreCase(codigo)).findFirst();
        if (escolhida.isEmpty()) {
            return "Não encontrei essa máquina. Cadastradas: "
                    + lista.stream().map(MaquinaResposta::codigo).collect(Collectors.joining(", ")) + ".";
        }
        MaquinaResposta maquina = escolhida.get();
        boolean simulado = false;
        Optional<UltimaJanelaResposta> janela = ultimaJanela(maquina.id(), false);
        if (janela.isEmpty()) {
            janela = ultimaJanela(maquina.id(), true);
            simulado = janela.isPresent();
        }
        if (janela.isEmpty()) {
            return maquina.codigo() + " · sem dados: nenhuma janela recebida.";
        }
        UltimaJanelaResposta ultima = janela.get();
        long idade = ultima.segundosDesdeRecebimento();
        int limiar = IdadeDoDado.limiarVelhoS(ultima.modo(), modoRapido.vigente(maquina.id()) != null);
        String titulo = TextosChatbot.prefixo(simulado) + maquina.codigo() + " · ";
        if (IdadeDoDado.velho(idade, limiar)) {
            // sem valores: número velho pareceria a máquina de agora
            return titulo + "sem dados há " + IdadeDoDado.formatar(idade);
        }
        return titulo + aoVivo(maquina.id(), simulado) + "\nhá " + IdadeDoDado.formatar(idade);
    }

    private Optional<UltimaJanelaResposta> ultimaJanela(long maquinaId, boolean simulado) {
        try {
            return Optional.of(telemetria.ultimaJanela(maquinaId, simulado));
        } catch (RecursoNaoEncontradoException e) {
            return Optional.empty();
        }
    }

    private String aoVivo(long maquinaId, boolean simulado) {
        AvaliacaoResposta a = avaliacoes.atual(maquinaId, simulado);
        Set<String> sensorComProblema = sensoresComProblema(maquinaId, simulado);
        StringBuilder t = new StringBuilder(a.estado() == null ? "SEM AVALIAÇÃO" : TextosChatbot.nivel(a.estado()));
        if (a.rotacaoRpm() != null) {
            t.append('\n').append("Rotação ").append(TextosChatbot.rpm(a.rotacaoRpm())).append(" · ")
                    .append(a.marchaRpm() == null || a.marchaRpm() == 0 ? "torno parado"
                            : "marcha " + a.marchaRpm() + " rpm");
        }
        for (String codigo : PONTOS) {
            t.append('\n').append(codigo).append(": ").append(a.pontos().stream()
                    .filter(p -> p.ponto().equals(codigo)).findFirst()
                    .map(p -> linhaDoPonto(p, sensorComProblema.contains(codigo)))
                    .orElse(sensorComProblema.contains(codigo) ? "PROBLEMA NO SENSOR" : "sem leitura nesta janela"));
        }
        return t.toString();
    }

    private static String linhaDoPonto(AvaliacaoResposta.PontoAvaliado ponto, boolean sensorComProblema) {
        // como no app, o alerta de instrumento vale mais que o estado: o número daquele sensor não é confiável
        String estado = sensorComProblema ? "PROBLEMA NO SENSOR"
                : ponto.estado() != null ? TextosChatbot.nivel(ponto.estado()) : TextosChatbot.situacao(ponto.situacao());
        return estado + ponto.medidas().stream().filter(m -> m.medida() == Medida.RMS_G).findFirst()
                .map(m -> " · RMS " + TextosChatbot.g(m.valor())).orElse("");
    }

    private Set<String> sensoresComProblema(long maquinaId, boolean simulado) {
        return List.of(EstadoAlerta.ATIVO_NAO_RECONHECIDO, EstadoAlerta.ATIVO_RECONHECIDO).stream()
                .flatMap(estado -> alertas.listar(new AlertaSql.Filtro(maquinaId, estado, null, null, "instrumento",
                        simulado, null, null), 0, 50).conteudo().stream())
                .map(AlertaResposta::ponto).collect(Collectors.toSet());
    }

    // ------------------------------------------------------------------ /alarmes

    /**
     * Consulta cada estado em aberto e cada prioridade em separado: a listagem da API põe os não reconhecidos
     * primeiro, e um alarme reconhecido antigo poderia ficar fora da primeira página. Dentro de um estado ela
     * vem do mais novo para o mais antigo, então os 10 primeiros de cada consulta bastam.
     */
    private String alarmes() {
        List<AlertaResposta> candidatos = new ArrayList<>();
        long total = 0;
        for (EstadoAlerta estado : ESTADOS_EM_ABERTO) {
            for (String prioridade : PRIORIDADES) {
                Pagina<AlertaResposta> pagina = alertas.listar(new AlertaSql.Filtro(null, estado, null, prioridade,
                        null, null, null, null), 0, MAXIMO_ITENS);
                candidatos.addAll(pagina.conteudo());
                total += pagina.totalElementos();
            }
        }
        if (total == 0) {
            return SEM_ALARMES;
        }
        Instant agora = relogio.instant();
        List<String> itens = candidatos.stream()
                .sorted(Comparator.comparing((AlertaResposta a) -> !"alta".equals(a.prioridade()))
                        .thenComparing(AlertaResposta::criadoEm, Comparator.reverseOrder())
                        .thenComparing(AlertaResposta::id, Comparator.reverseOrder()))
                .limit(MAXIMO_ITENS)
                .map(a -> itemDeAlarme(a, agora))
                .toList();
        return lista("Alarmes em aberto: " + total, itens, total);
    }

    private static String itemDeAlarme(AlertaResposta a, Instant agora) {
        String classe = "instrumento".equals(a.tipo()) ? "SENSOR"
                : TextosChatbot.nivel(a.nivel() == Nivel.NORMAL ? a.piorNivel() : a.nivel());
        String motivo = TextosChatbot.motivo(a);
        return TextosChatbot.prefixo(a.simulado()) + a.maquina() + " · ponto " + a.ponto() + " · " + classe
                + "\n" + TextosChatbot.estado(a.estado()) + " · há "
                + IdadeDoDado.formatar(Duration.between(a.criadoEm(), agora).toSeconds())
                + (motivo == null ? "" : "\n" + motivo);
    }

    // ------------------------------------------------------------------ /os

    /** Abertas (ainda sem responsável) primeiro, depois em andamento; em cada grupo, a mais nova primeiro. */
    private String ordensDeServico() {
        List<OrdemServicoResposta> candidatas = new ArrayList<>();
        long total = 0;
        for (StatusOrdemServico status : List.of(StatusOrdemServico.ABERTA, StatusOrdemServico.EM_ANDAMENTO)) {
            Pagina<OrdemServicoResposta> pagina = ordens.listar(
                    new OrdemServicoSql.Filtro(null, status, null, null), 0, MAXIMO_ITENS);
            candidatas.addAll(pagina.conteudo());
            total += pagina.totalElementos();
        }
        if (total == 0) {
            return SEM_ORDENS;
        }
        List<String> itens = candidatas.stream().limit(MAXIMO_ITENS)
                .map(os -> TextosChatbot.prefixo(os.simulado()) + os.numero() + " · " + os.maquina() + " · ponto "
                        + os.ponto() + " · " + TextosChatbot.status(os.status())
                        + "\n" + TextosChatbot.cortar(os.acaoRecomendada(), 100))
                .toList();
        return lista("Ordens abertas e em andamento: " + total, itens, total);
    }

    private static String lista(String titulo, List<String> itens, long total) {
        StringBuilder t = new StringBuilder(titulo);
        for (int i = 0; i < itens.size(); i++) {
            t.append("\n\n").append(i + 1).append(". ").append(itens.get(i));
        }
        if (total > itens.size()) {
            t.append("\n\nMostrando ").append(itens.size()).append(" de ").append(total)
                    .append(". Veja todos no painel.");
        }
        return t.toString();
    }
}
