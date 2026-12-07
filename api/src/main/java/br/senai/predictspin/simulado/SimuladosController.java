package br.senai.predictspin.simulado;

import jakarta.validation.Valid;

import org.springframework.security.core.Authentication;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import br.senai.predictspin.simulado.dto.ApagarSimuladosRequisicao;
import br.senai.predictspin.simulado.dto.ContagemSimuladosResposta;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;

/** Limpeza do dado simulado (demonstrações, simulador). Só ADMIN. Dado real e usuários nunca são tocados. */
@RestController
@RequestMapping("/api/v1/simulados")
@Tag(name = "Dado simulado", description = "Contar e apagar todo o dado simulado lançado")
public class SimuladosController {

    private final LimpezaSimuladosService limpeza;

    public SimuladosController(LimpezaSimuladosService limpeza) {
        this.limpeza = limpeza;
    }

    @GetMapping("/contagem")
    @Operation(summary = "Quanto dado simulado existe",
            description = "O que POST /simulados/apagar apagaria agora. Nada é apagado. Só ADMIN.")
    @ApiResponse(responseCode = "200", description = "Contagem do dado simulado")
    public ContagemSimuladosResposta contagem() {
        return limpeza.contar();
    }

    @PostMapping("/apagar")
    @Operation(summary = "Apaga todo o dado simulado",
            description = "Apaga janelas dos dispositivos simulados (com telemetria, leituras, avaliações e "
                    + "inferências), ensaios, alertas, OS, severidade acumulada e estado dos pontos simulados, e para a "
                    + "barra de demonstração. Usuários, dado real, máquinas, dispositivos, catálogos, referência e "
                    + "modelos ficam. Não se desfaz: exige confirmacao = \"APAGAR SIMULADOS\". Só ADMIN.")
    @ApiResponse(responseCode = "200", description = "O que foi apagado")
    @ApiResponse(responseCode = "400", description = "Confirmação ausente ou diferente; nada foi apagado")
    public ContagemSimuladosResposta apagar(@Valid @RequestBody ApagarSimuladosRequisicao requisicao,
                                            Authentication autenticacao) {
        return limpeza.apagar(requisicao.confirmacao(), quem(autenticacao));
    }

    /** "id 1 (Nome)": só o necessário para o log, nunca o e-mail nem o token. */
    private static String quem(Authentication autenticacao) {
        if (autenticacao != null && autenticacao.getPrincipal() instanceof Jwt jwt) {
            String nome = jwt.getClaimAsString("nome");
            return "id " + jwt.getSubject() + (nome == null ? "" : " (" + nome + ")");
        }
        return autenticacao == null ? "desconhecido" : autenticacao.getName();
    }
}
