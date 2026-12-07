<#
Zera o dado SIMULADO da API: janelas, ensaios, alertas, OS, severidade e estado dos pontos simulados.
Nunca apaga usuários nem dado real; a referência e os modelos ficam. Usa o ADMIN do demo.env.

    zerar.ps1

1. faz o atalho que estiver enviando parar (só um atalho por vez);
2. espera a API acordar (/actuator/health);
3. entra como ADMIN e mostra o que vai ser apagado;
4. conta 5 s (Q cancela) e apaga com POST /api/v1/simulados/apagar.
Se essa rota ainda não estiver publicada (404), usa POST /api/v1/demo/zerar, que apaga alertas, OS, estado e
severidade simulados, mas deixa as janelas e os ensaios antigos.
#>
param(
    # padrão: demo.env ao lado deste script
    [string]$ArquivoEnv = '',
    # só para teste: não espera a contagem nem segura a janela no fim
    [switch]$Teste
)

$ErrorActionPreference = 'Stop'
if (-not $ArquivoEnv) { $ArquivoEnv = Join-Path $PSScriptRoot 'demo.env' }
. (Join-Path $PSScriptRoot 'tela.ps1')

$PASTA_LOGS = Join-Path $PSScriptRoot 'logs'
$ARQ_SESSAO = Join-Path $PASTA_LOGS 'sessao.txt'
$CONFIRMACAO = 'APAGAR SIMULADOS'
$Ac = @{ a = [char]0x00E1; e = [char]0x00E9; i = [char]0x00ED; o = [char]0x00F3; u = [char]0x00FA; c = [char]0x00E7; at = [char]0x00E3; ot = [char]0x00F5; ee = [char]0x00EA }

# ---------------------------------------------------------------------------------------------
# Escrita com a paleta da demonstração (24 bits quando o console aceita, senão as cores do console)
# ---------------------------------------------------------------------------------------------
$script:vt = $false
function Preparar-Console {
    try { [Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false) } catch { }
    try { $Host.UI.RawUI.WindowTitle = 'PredictSpin - Demo - ZERAR TUDO' } catch { }
    try { [Console]::TreatControlCAsInput = $true } catch { }
    try {
        if (-not [Console]::IsOutputRedirected) { Iniciar-ConsoleNativo; $script:vt = [PsDemoConsole]::LigarVt() }
    } catch { $script:vt = $false }
}
function Escrever([string]$Texto, [string]$Cor = 'areia', [string]$Fundo = '') {
    if ($script:vt) {
        $f = if ($Fundo) { "$E[48;2;$($script:Rgb[$Fundo])m" } else { '' }
        [Console]::Write("$E[38;2;$($script:Rgb[$Cor])m$f$Texto$E[0m" + [Environment]::NewLine)
    } else {
        $c = $script:CorConsole[$Cor]; if (-not $c) { $c = 'Gray' }
        if ($Fundo) { Write-Host $Texto -ForegroundColor $c -BackgroundColor $script:CorConsole[$Fundo] }
        else { Write-Host $Texto -ForegroundColor $c }
    }
}
function Registrar([string]$Texto) {
    try {
        if (-not (Test-Path $PASTA_LOGS)) { New-Item -ItemType Directory -Path $PASTA_LOGS | Out-Null }
        $arq = Join-Path $PASTA_LOGS ('demo-{0:yyyyMMdd}.log' -f (Get-Date))
        [IO.File]::AppendAllText($arq, ('{0:yyyy-MM-dd HH:mm:ss} | ZERAR | {1}' -f (Get-Date), $Texto) + [Environment]::NewLine,
            (New-Object Text.UTF8Encoding($false)))
    } catch { }
}
function Segurar-Janela {
    if ($Teste) { throw 'sair' }
    Escrever ''
    Escrever "Feche a janela ou aperte Q para sair." 'ardosiaClara'
    while ($true) { if (Ler-TeclaDeSaida) { throw 'sair' }; Start-Sleep -Milliseconds 200 }
}
function Falhar([string]$Texto) {
    Registrar "falha: $Texto"
    Escrever "  $($script:G.erro) $Texto" 'vermelho'
    Segurar-Janela
}

# ---------------------------------------------------------------------------------------------
# HTTP
# ---------------------------------------------------------------------------------------------
function Chamar([string]$Metodo, [string]$Rota, [string]$Corpo, [string]$Token, [int]$PrazoS = 60) {
    $req = New-Object System.Net.Http.HttpRequestMessage((New-Object System.Net.Http.HttpMethod($Metodo)), "$script:url$Rota")
    if ($Token) { [void]$req.Headers.TryAddWithoutValidation('Authorization', "Bearer $Token") }
    # sem corpo quando vazio (o PowerShell transforma $null em '' num parâmetro [string]; GET com corpo falha)
    if ($Corpo) {
        $bytes = (New-Object Text.UTF8Encoding($false)).GetBytes($Corpo)
        $conteudo = New-Object System.Net.Http.ByteArrayContent(, $bytes)
        $conteudo.Headers.ContentType = [System.Net.Http.Headers.MediaTypeHeaderValue]::Parse('application/json; charset=utf-8')
        $req.Content = $conteudo
    }
    $tarefa = $script:cliente.SendAsync($req)
    $inicio = Get-Date
    while (-not $tarefa.IsCompleted) {
        if (Ler-TeclaDeSaida) { throw 'sair' }
        Start-Sleep -Milliseconds 100
        if (((Get-Date) - $inicio).TotalSeconds -gt $PrazoS) { break }
    }
    if (-not $tarefa.IsCompleted -or $tarefa.IsCanceled) { return @{ Codigo = 0; Corpo = ''; Erro = "sem resposta em $PrazoS s" } }
    if ($tarefa.IsFaulted) {
        Registrar "sem conex$($Ac.at)o: $($tarefa.Exception.GetBaseException().Message)"
        return @{ Codigo = 0; Corpo = ''; Erro = "sem conex$($Ac.at)o (confira a internet e PS_URL)" }
    }
    $r = $tarefa.Result
    $texto = ''
    try { $texto = $r.Content.ReadAsStringAsync().Result } catch { }
    $cod = [int]$r.StatusCode
    $r.Dispose()
    return @{ Codigo = $cod; Corpo = $texto; Erro = '' }
}
function Json([string]$Texto) { try { return $Texto | ConvertFrom-Json } catch { return $null } }

# =============================================================================================
try {
    Preparar-Console
    $script:G = $script:GlifosAscii
    try {
        $dono = [PsDemoConsole]::ProcessoDono()
        $wt = [bool]$env:WT_SESSION -or ($dono -gt 0 -and (Get-Process -Id $dono -ErrorAction SilentlyContinue).ProcessName -match 'WindowsTerminal')
        if ($wt -or [PsDemoConsole]::NomeDaFonte() -match 'Cascadia') { $script:G = $script:GlifosUnicode }
    } catch { }

    Escrever ''
    Escrever "  $($script:G.bloco)$($script:G.bloco)$($script:G.bloco)  P R E D I C T   S P I N   5 . 0      Demonstra$($Ac.c)$($Ac.at)o ao vivo" 'laranja'
    Escrever ('  ' + ($script:G.linha * 72)) 'laranjaEscuro'
    Escrever ''
    Escrever ("  ZERAR TUDO $($script:G.sep) apaga o dado SIMULADO da API $($script:G.sep) nunca usu$($Ac.a)rios nem dado real  ").PadRight(76) 'areia' 'vermelho'
    Escrever ''
    Registrar "in$($Ac.i)cio"

    # --- configuração
    if (-not (Test-Path $ArquivoEnv)) { Falhar "Falta o arquivo demo\demo.env (modelo em demo.env.example)." }
    $cfg = @{}
    foreach ($l in [IO.File]::ReadAllLines($ArquivoEnv)) {
        if ($l -match '^\s*#') { continue }
        if ($l -match '^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$') {
            $v = $matches[2].Trim()
            if ($v.Length -ge 2 -and (($v.StartsWith('"') -and $v.EndsWith('"')) -or ($v.StartsWith("'") -and $v.EndsWith("'")))) { $v = $v.Substring(1, $v.Length - 2) }
            $cfg[$matches[1]] = $v
        }
    }
    $script:url = ("$($cfg['PS_URL'])").Trim().TrimEnd('/')
    if ($script:url -notmatch '^https?://[^/\s]+$') { Falhar "PS_URL vazio ou em formato estranho no demo.env (s$($Ac.o) o endere$($Ac.c)o, sem /api)." }
    foreach ($n in 'ADMIN_EMAIL', 'ADMIN_SENHA') {
        if (-not $cfg[$n]) { Falhar "$n est$($Ac.a) vazio no demo.env: o ZERAR precisa do e-mail e da senha do ADMIN." }
    }

    # --- 1. o atalho que estiver enviando para (ele confere a sessão a cada 1 s)
    $sha = [Security.Cryptography.SHA256]::Create()
    $alvo = -join ($sha.ComputeHash([Text.Encoding]::UTF8.GetBytes($script:url.ToLowerInvariant())) | Select-Object -First 6 | ForEach-Object { $_.ToString('x2') })
    $sessao = @{}
    try { if (Test-Path $ARQ_SESSAO) { foreach ($l in [IO.File]::ReadAllLines($ARQ_SESSAO)) { if ($l -match '^(\w+)=(.*)$') { $sessao[$matches[1]] = $matches[2] } } } } catch { }
    if ($sessao['alvo'] -ne $alvo) { $sessao = @{ alvo = $alvo } }
    $sessao['dono'] = "$PID-zerar"
    if (-not (Test-Path $PASTA_LOGS)) { New-Item -ItemType Directory -Path $PASTA_LOGS | Out-Null }
    [IO.File]::WriteAllText($ARQ_SESSAO, (($sessao.Keys | Sort-Object | ForEach-Object { "$_=$($sessao[$_])" }) -join [Environment]::NewLine), (New-Object Text.UTF8Encoding($false)))
    Escrever "  $($script:G.pulso) Parando o atalho que estiver enviando..." 'areia'
    Start-Sleep -Seconds 2

    Add-Type -AssemblyName System.Net.Http
    try { [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12 } catch { }
    $script:cliente = New-Object System.Net.Http.HttpClient
    $script:cliente.Timeout = [TimeSpan]::FromSeconds(90)

    # --- 2. acordar a API
    Escrever "  $($script:G.pulso) Acordando a API (o servi$($Ac.c)o gratuito leva de 1 a 3 min depois de dormir)..." 'areia'
    $inicio = Get-Date
    while ($true) {
        $r = Chamar 'GET' '/actuator/health' $null '' 30
        if ($r.Codigo -eq 200) { break }
        $seg = [int]((Get-Date) - $inicio).TotalSeconds
        $motivo = if ($r.Codigo -gt 0) { "respondeu $($r.Codigo)" } else { $r.Erro }
        Escrever "    ainda n$($Ac.at)o ($motivo; $seg s); tentando de novo" 'ardosiaClara'
        $fim = (Get-Date).AddSeconds(3)
        while ((Get-Date) -lt $fim) { if (Ler-TeclaDeSaida) { throw 'sair' }; Start-Sleep -Milliseconds 150 }
    }
    Escrever "  $($script:G.pulso) API acordada em $([int]((Get-Date) - $inicio).TotalSeconds) s." 'laranja'

    # --- 3. login do ADMIN
    $login = Chamar 'POST' '/api/v1/auth/login' (@{ email = $cfg['ADMIN_EMAIL']; senha = $cfg['ADMIN_SENHA'] } | ConvertTo-Json -Compress) ''
    if ($login.Codigo -eq 401) { Falhar "E-mail ou senha do ADMIN recusados (401): confira ADMIN_EMAIL e ADMIN_SENHA no demo.env." }
    if ($login.Codigo -eq 429) { Falhar "Muitas tentativas de login (429): espere alguns minutos e tente de novo." }
    if ($login.Codigo -ne 200) { Falhar "Login falhou ($(if ($login.Codigo) { $login.Codigo } else { $login.Erro }))." }
    $token = (Json $login.Corpo).token
    $papel = (Json $login.Corpo).usuario.papel
    if ($papel -and $papel -ne 'ADMIN') { Falhar "O usu$($Ac.a)rio do demo.env $($Ac.e) $papel; s$($Ac.o) ADMIN pode zerar." }
    Escrever "  $($script:G.pulso) Entrou como ADMIN." 'laranja'

    # --- 4. o que vai sair
    $completo = $true
    $cont = Chamar 'GET' '/api/v1/simulados/contagem' $null $token
    if ($cont.Codigo -eq 404) {
        $completo = $false
        Escrever ''
        Escrever "  Esta vers$($Ac.at)o da API ainda n$($Ac.at)o tem a limpeza completa (rota /simulados ausente)." 'laranja'
        Escrever "  Vou usar a zeragem da demonstra$($Ac.c)$($Ac.at)o: apaga alertas, OS, estado e severidade simulados;" 'areia'
        Escrever "  as janelas e os ensaios simulados antigos ficam at$($Ac.e) a vers$($Ac.at)o nova ser publicada." 'areia'
    } elseif ($cont.Codigo -eq 200) {
        $qtd = Json $cont.Corpo
        Escrever ''
        Escrever "  Vai apagar (s$($Ac.o) dado SIMULADO):" 'ardosiaClara'
        Escrever ("    janelas {0,8}    ensaios {1,5}    alertas {2,5}    OS {3,5}" -f $qtd.janelas, $qtd.ensaios, $qtd.alertas, $qtd.ordens_servico) 'areia'
        Escrever "  Ficam: usu$($Ac.a)rios, dado real, m$($Ac.a)quinas, dispositivos, cat$($Ac.a)logos, refer$($Ac.ee)ncia e modelos." 'ardosiaClara'
    } else {
        Falhar "A API respondeu $(if ($cont.Codigo) { $cont.Codigo } else { $cont.Erro }) ao contar o dado simulado."
    }

    # --- 5. 5 s para desistir
    Escrever ''
    if (-not $Teste) {
        for ($s = 5; $s -ge 1; $s--) {
            [Console]::Write("`r")
            if ($script:vt) { [Console]::Write("$E[38;2;$($script:Rgb.vermelho)m") }
            [Console]::Write("  $($script:G.alarme) Apagando em $s s... aperte Q para CANCELAR   ")
            if ($script:vt) { [Console]::Write("$E[0m") }
            $fim = (Get-Date).AddSeconds(1)
            while ((Get-Date) -lt $fim) {
                if (Ler-TeclaDeSaida) { Escrever ''; Escrever "  Cancelado. Nada foi apagado." 'laranja'; Registrar 'cancelado'; Segurar-Janela }
                Start-Sleep -Milliseconds 100
            }
        }
        Escrever ''
    }

    # --- 6. apagar
    Escrever "  $($script:G.pulso) Apagando..." 'areia'
    if ($completo) {
        $r = Chamar 'POST' '/api/v1/simulados/apagar' "{`"confirmacao`":`"$CONFIRMACAO`"}" $token 120
    } else {
        $r = Chamar 'POST' '/api/v1/demo/zerar' '' $token 120
        if ($r.Codigo -eq 404) { Falhar "Nem a limpeza completa nem a zeragem da demonstra$($Ac.c)$($Ac.at)o est$($Ac.at)o dispon$($Ac.i)veis nesta API (PS_DEMO_HABILITADO desligado?)." }
    }
    if ($r.Codigo -ne 200) { Falhar "A API respondeu $(if ($r.Codigo) { $r.Codigo } else { $r.Erro }) ao apagar. Nada garantido: rode de novo." }
    $resp = Json $r.Corpo
    # /demo/zerar devolve o estado da demonstração, sem mensagem
    $mensagem = if ($resp.mensagem) { "$($resp.mensagem)" } else { "Apagados os alertas, as OS, o estado e a severidade simulados." }
    Registrar "HTTP 200 | $mensagem"
    Escrever ''
    Escrever ("  $($script:G.normal) PRONTO  ").PadRight(76) 'fundo' 'ardosiaClara'
    Escrever "  $mensagem" 'areia'
    if (-not $completo) { Escrever "  Janelas e ensaios simulados antigos ficaram (falta publicar a vers$($Ac.at)o nova da API)." 'laranja' }
    Escrever "  No painel e no app: recarregue a tela (F5) para ver tudo zerado." 'ardosiaClara'

    # o próximo atalho começa do NORMAL (a API recria o estado dos pontos na próxima janela)
    $sessao['estado'] = 'normal'
    [IO.File]::WriteAllText($ARQ_SESSAO, (($sessao.Keys | Sort-Object | ForEach-Object { "$_=$($sessao[$_])" }) -join [Environment]::NewLine), (New-Object Text.UTF8Encoding($false)))
    Segurar-Janela
} catch {
    if ("$($_.Exception.Message)" -ne 'sair') {
        Registrar "erro: $($_.Exception.Message)"
        Write-Host "Erro inesperado: $($_.Exception.Message)"
        if (-not $Teste) { Write-Host 'Feche a janela para sair.'; try { while ($true) { if (Ler-TeclaDeSaida) { break }; Start-Sleep -Milliseconds 200 } } catch { } }
    }
} finally {
    try { if ($script:cliente) { $script:cliente.Dispose() } } catch { }
    try { [Console]::TreatControlCAsInput = $false } catch { }
}
exit 0
