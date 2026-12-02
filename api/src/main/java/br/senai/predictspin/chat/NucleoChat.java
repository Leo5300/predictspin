package br.senai.predictspin.chat;

import java.text.Normalizer;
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
import org.springframework.stereotype.Service;

import br.senai.predictspin.alarme.AvaliacaoService;
import br.senai.predictspin.alarme.Nivel;
import br.senai.predictspin.alarme.dto.AvaliacaoResposta;
import br.senai.predictspin.alerta.AlertaService;
import br.senai.predictspin.alerta.AlertaSql;
import br.senai.predictspin.alerta.EstadoAlerta;
import br.senai.predictspin.alerta.dto.AlertaResposta;
import br.senai.predictspin.chat.dto.BlocoChat;
import br.senai.predictspin.chat.dto.EstadoChat;
import br.senai.predictspin.chat.dto.RespostaChat;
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
 * O que o chat responde, sem saber como a resposta é entregue. Só lê e usa os mesmos serviços das rotas da API:
 * nenhuma regra de alarme é recalculada aqui nem o banco é consultado por conta própria.
 *
 * <p>Os quatro comandos são /estado [código], /alarmes, /os e /ajuda. No Telegram a barra é obrigatória e o
 * acento conta (regra de antes do núcleo, que não mudou); no painel e no app a barra é opcional e maiúscula e
 * acento não diferenciam.
 */
@Service
public class NucleoChat {

    public static final String NAO_ENTENDI = "Não entendi. Mande /ajuda.";
    public static final String SEM_ALARMES = "Nenhum alarme em aberto.";
    public static final String SEM_ORDENS = "Nenhuma ordem de serviço aberta ou em andamento.";
    public static final int MAXIMO_ITENS = 10;

    /** Primeiro parágrafo da ajuda; o Telegram acrescenta a linha dos avisos automáticos. */
    public static final String APRESENTACAO = "PredictSpin: monitoramento de vibração. Este chat só consulta; não "
            + "reconhece, não assume e não conclui nada.";
    public static final List<String[]> COMANDOS = List.of(
            new String[] {"/estado [código]", "máquina agora (ex.: /estado TORNO-01)"},
            new String[] {"/alarmes", "alarmes em aberto"},
            new String[] {"/os", "ordens de serviço abertas e em andamento"},
            new String[] {"/ajuda", "esta mensagem"});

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

    public NucleoChat(MaquinaService maquinas, AvaliacaoService avaliacoes, AlertaService alertas,
                      OrdemServicoService ordens, ConsultaTelemetriaService telemetria,
                      ModoRapidoService modoRapido, Clock relogio) {
        this.maquinas = maquinas;
        this.avaliacoes = avaliacoes;
        this.alertas = alertas;
        this.ordens = ordens;
        this.telemetria = telemetria;
        this.modoRapido = modoRapido;
        this.relogio = relogio;
    }

    /** Responde ao texto de uma mensagem. Nunca devolve nulo; o que não é comando vira "Não entendi". */
    public RespostaChat responder(String texto, Canal canal) {
        String[] partes = texto.trim().split("\\s+");
        String palavra = partes[0].toLowerCase(Locale.ROOT);
        String argumento = partes.length > 1 ? partes[1] : null;
        ComandoChat comando;
        if (canal == Canal.TELEGRAM) {
            // em grupo o Telegram manda "/estado@nome_do_bot"
            comando = switch (palavra.replaceFirst("@.*$", "")) {
                case "/start", "/ajuda" -> ComandoChat.AJUDA;
                case "/estado" -> ComandoChat.ESTADO;
                case "/alarmes" -> ComandoChat.ALARMES;
                case "/os" -> ComandoChat.OS;
                default -> null;
            };
        } else {
            String limpa = Normalizer.normalize(palavra, Normalizer.Form.NFD).replaceAll("\\p{M}", "")
                    .replaceFirst("^/", "");
            comando = switch (limpa) {
                case "start", "ajuda" -> ComandoChat.AJUDA;
                case "estado" -> ComandoChat.ESTADO;
                case "alarmes" -> ComandoChat.ALARMES;
                case "os" -> ComandoChat.OS;
                default -> null;
            };
        }
        List<BlocoChat> blocos = comando == null ? naoEntendi() : switch (comando) {
            case AJUDA -> ajuda();
            case ESTADO -> estado(argumento);
            case ALARMES -> alarmes();
            case OS -> ordensDeServico();
        };
        return new RespostaChat(comando, blocos, relogio.instant(), blocos.stream().anyMatch(BlocoChat::simulado));
    }

    // ------------------------------------------------------------------ montagem dos blocos

    private static BlocoChat bloco(TipoBloco tipo, String texto) {
        return new BlocoChat(tipo, texto, null, false, null, null, null, null, null, null, null, null, null, null,
                null, null, null);
    }

    private static List<BlocoChat> comandos() {
        return COMANDOS.stream().map(c -> new BlocoChat(TipoBloco.COMANDO, c[1], c[0], false, null, null, null,
                null, null, null, null, null, null, null, null, null, null)).toList();
    }

    private List<BlocoChat> ajuda() {
        List<BlocoChat> blocos = new ArrayList<>();
        blocos.add(bloco(TipoBloco.TEXTO, APRESENTACAO));
        blocos.addAll(comandos());
        return blocos;
    }

    private List<BlocoChat> naoEntendi() {
        List<BlocoChat> blocos = new ArrayList<>();
        blocos.add(bloco(TipoBloco.AVISO, NAO_ENTENDI));
        blocos.addAll(comandos());
        return blocos;
    }

    private static BlocoChat tituloDaMaquina(String maquina, boolean simulado, EstadoChat estado, Instant hora,
                                            Long haSegundos) {
        return new BlocoChat(TipoBloco.TITULO_MAQUINA, null, null, simulado, maquina, null, estado, null, null, null,
                null, null, null, null, null, hora, haSegundos);
    }

    // ------------------------------------------------------------------ /estado

    /** Dado real; só sem nenhuma janela real é que entra o simulado, marcado. */
    private List<BlocoChat> estado(String codigo) {
        List<MaquinaResposta> lista = maquinas.listar(PageRequest.of(0, 200)).conteudo();
        if (lista.isEmpty()) {
            return List.of(bloco(TipoBloco.TEXTO, "Nenhuma máquina cadastrada."));
        }
        Optional<MaquinaResposta> escolhida = codigo == null ? Optional.of(lista.get(0))
                : lista.stream().filter(m -> m.codigo().equalsIgnoreCase(codigo)).findFirst();
        if (escolhida.isEmpty()) {
            return List.of(bloco(TipoBloco.AVISO, "Não encontrei essa máquina. Cadastradas: "
                    + lista.stream().map(MaquinaResposta::codigo).collect(Collectors.joining(", ")) + "."));
        }
        MaquinaResposta maquina = escolhida.get();
        boolean simulado = false;
        Optional<UltimaJanelaResposta> janela = ultimaJanela(maquina.id(), false);
        if (janela.isEmpty()) {
            janela = ultimaJanela(maquina.id(), true);
            simulado = janela.isPresent();
        }
        if (janela.isEmpty()) {
            return List.of(tituloDaMaquina(maquina.codigo(), false,
                    new EstadoChat("sem dados: nenhuma janela recebida.", "sem_dados"), null, null));
        }
        UltimaJanelaResposta ultima = janela.get();
        long idade = ultima.segundosDesdeRecebimento();
        int limiar = IdadeDoDado.limiarVelhoS(ultima.modo(), modoRapido.vigente(maquina.id()) != null);
        if (IdadeDoDado.velho(idade, limiar)) {
            // sem valores: número velho pareceria a máquina de agora
            return List.of(tituloDaMaquina(maquina.codigo(), simulado,
                    new EstadoChat("sem dados há " + IdadeDoDado.formatar(idade), "sem_dados"),
                    ultima.recebidoEm(), idade));
        }
        List<BlocoChat> blocos = new ArrayList<>();
        aoVivo(blocos, maquina.codigo(), maquina.id(), simulado, ultima.recebidoEm(), idade);
        return blocos;
    }

    private Optional<UltimaJanelaResposta> ultimaJanela(long maquinaId, boolean simulado) {
        try {
            return Optional.of(telemetria.ultimaJanela(maquinaId, simulado));
        } catch (RecursoNaoEncontradoException e) {
            return Optional.empty();
        }
    }

    private void aoVivo(List<BlocoChat> blocos, String codigoMaquina, long maquinaId, boolean simulado,
                        Instant recebidoEm, long idade) {
        AvaliacaoResposta a = avaliacoes.atual(maquinaId, simulado);
        Set<String> sensorComProblema = sensoresComProblema(maquinaId, simulado);
        EstadoChat estado = a.estado() == null ? new EstadoChat("SEM AVALIAÇÃO", "sem_avaliacao")
                : new EstadoChat(TextosChat.nivel(a.estado()), codigoDoNivel(a.estado()));
        blocos.add(tituloDaMaquina(codigoMaquina, simulado, estado, recebidoEm, idade));
        if (a.rotacaoRpm() != null) {
            String texto = "Rotação " + TextosChat.rpm(a.rotacaoRpm()) + " · "
                    + (a.marchaRpm() == null || a.marchaRpm() == 0 ? "torno parado"
                            : "marcha " + a.marchaRpm() + " rpm");
            blocos.add(new BlocoChat(TipoBloco.ROTACAO, texto, null, simulado, codigoMaquina, null, null, null, null,
                    null, a.rotacaoRpm(), a.marchaRpm(), null, null, null, null, null));
        }
        for (String ponto : PONTOS) {
            blocos.add(linhaDoPonto(codigoMaquina, simulado, ponto, a.pontos().stream()
                    .filter(p -> p.ponto().equals(ponto)).findFirst().orElse(null), sensorComProblema.contains(ponto)));
        }
        blocos.add(new BlocoChat(TipoBloco.IDADE, "há " + IdadeDoDado.formatar(idade), null, simulado, codigoMaquina,
                null, null, null, null, null, null, null, null, null, null, recebidoEm, idade));
    }

    private static BlocoChat linhaDoPonto(String maquina, boolean simulado, String codigo,
                                         AvaliacaoResposta.PontoAvaliado ponto, boolean sensorComProblema) {
        EstadoChat estado;
        Double rms = null;
        Double z = null;
        if (ponto == null) {
            estado = sensorComProblema ? new EstadoChat("PROBLEMA NO SENSOR", "sensor")
                    : new EstadoChat("sem leitura nesta janela", "sem_leitura");
        } else {
            // como no app, o alerta de instrumento vale mais que o estado: o número daquele sensor não é confiável
            estado = sensorComProblema ? new EstadoChat("PROBLEMA NO SENSOR", "sensor")
                    : ponto.estado() != null
                            ? new EstadoChat(TextosChat.nivel(ponto.estado()), codigoDoNivel(ponto.estado()))
                            : new EstadoChat(TextosChat.situacao(ponto.situacao()),
                                    TextosChat.codigoDaSituacao(ponto.situacao()));
            rms = ponto.medidas().stream().filter(m -> m.medida() == Medida.RMS_G).findFirst()
                    .map(AvaliacaoResposta.MedidaAvaliada::valor).orElse(null);
            z = ponto.zMax();
        }
        return new BlocoChat(TipoBloco.PONTO, null, null, simulado, maquina, codigo, estado, null, rms, z, null, null,
                null, null, null, null, null);
    }

    private Set<String> sensoresComProblema(long maquinaId, boolean simulado) {
        return List.of(EstadoAlerta.ATIVO_NAO_RECONHECIDO, EstadoAlerta.ATIVO_RECONHECIDO).stream()
                .flatMap(estado -> alertas.listar(new AlertaSql.Filtro(maquinaId, estado, null, null, "instrumento",
                        simulado, null, null), 0, 50).conteudo().stream())
                .map(AlertaResposta::ponto).collect(Collectors.toSet());
    }

    private static String codigoDoNivel(Nivel nivel) {
        return switch (nivel) {
            case NORMAL -> "normal";
            case ATENCAO -> "atencao";
            case ALARME -> "alarme";
        };
    }

    // ------------------------------------------------------------------ /alarmes

    /**
     * Consulta cada estado em aberto e cada prioridade em separado: a listagem da API põe os não reconhecidos
     * primeiro, e um alarme reconhecido antigo poderia ficar fora da primeira página. Dentro de um estado ela
     * vem do mais novo para o mais antigo, então os 10 primeiros de cada consulta bastam.
     */
    private List<BlocoChat> alarmes() {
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
            return List.of(bloco(TipoBloco.TEXTO, SEM_ALARMES));
        }
        Instant agora = relogio.instant();
        List<BlocoChat> itens = candidatos.stream()
                .sorted(Comparator.comparing((AlertaResposta a) -> !"alta".equals(a.prioridade()))
                        .thenComparing(AlertaResposta::criadoEm, Comparator.reverseOrder())
                        .thenComparing(AlertaResposta::id, Comparator.reverseOrder()))
                .limit(MAXIMO_ITENS)
                .map(a -> itemDeAlarme(a, agora))
                .toList();
        return lista("Alarmes em aberto: " + total, itens, total);
    }

    private static BlocoChat itemDeAlarme(AlertaResposta a, Instant agora) {
        boolean instrumento = "instrumento".equals(a.tipo());
        Nivel nivel = a.nivel() == Nivel.NORMAL ? a.piorNivel() : a.nivel();
        EstadoChat classe = instrumento ? new EstadoChat("SENSOR", "sensor")
                : new EstadoChat(TextosChat.nivel(nivel), codigoDoNivel(nivel));
        return new BlocoChat(TipoBloco.ALARME, null, null, a.simulado(), a.maquina(), a.ponto(),
                new EstadoChat(TextosChat.estado(a.estado()), a.estado().name().toLowerCase(Locale.ROOT)), classe,
                null, null, null, null, a.id(), null, TextosChat.motivo(a), a.criadoEm(),
                Duration.between(a.criadoEm(), agora).toSeconds());
    }

    // ------------------------------------------------------------------ /os

    /** Abertas (ainda sem responsável) primeiro, depois em andamento; em cada grupo, a mais nova primeiro. */
    private List<BlocoChat> ordensDeServico() {
        List<OrdemServicoResposta> candidatas = new ArrayList<>();
        long total = 0;
        for (StatusOrdemServico status : List.of(StatusOrdemServico.ABERTA, StatusOrdemServico.EM_ANDAMENTO)) {
            Pagina<OrdemServicoResposta> pagina = ordens.listar(
                    new OrdemServicoSql.Filtro(null, status, null, null), 0, MAXIMO_ITENS);
            candidatas.addAll(pagina.conteudo());
            total += pagina.totalElementos();
        }
        if (total == 0) {
            return List.of(bloco(TipoBloco.TEXTO, SEM_ORDENS));
        }
        Instant agora = relogio.instant();
        List<BlocoChat> itens = candidatas.stream().limit(MAXIMO_ITENS)
                .map(os -> new BlocoChat(TipoBloco.OS, null, null, os.simulado(), os.maquina(), os.ponto(),
                        new EstadoChat(TextosChat.status(os.status()), os.status().name().toLowerCase(Locale.ROOT)),
                        null, null, null, null, null, os.id(), os.numero(),
                        TextosChat.cortar(os.acaoRecomendada(), 100), os.abertaEm(),
                        Duration.between(os.abertaEm(), agora).toSeconds()))
                .toList();
        return lista("Ordens abertas e em andamento: " + total, itens, total);
    }

    private static List<BlocoChat> lista(String titulo, List<BlocoChat> itens, long total) {
        List<BlocoChat> blocos = new ArrayList<>();
        blocos.add(bloco(TipoBloco.TITULO, titulo));
        blocos.addAll(itens);
        if (total > itens.size()) {
            blocos.add(bloco(TipoBloco.AVISO, "Mostrando " + itens.size() + " de " + total + "."));
        }
        return blocos;
    }
}
