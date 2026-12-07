<#
Demonstração por atalhos: envia janelas SIMULADAS do dispositivo ps-sim-01 para a API, uma a cada 5 s,
até fechar a janela (ou Q / Ctrl+C). Os dados são simulados e nunca substituem medição.

    demo.ps1 -Estado normal | atencao | alarme | voltar

  normal   janelas normais sem parar
  atencao  ponto A acima do típico (ATENÇÃO no painel)
  alarme   ponto A muito acima e B acima (ALARME no painel; OS automática depois do alarme contínuo)
  voltar   janelas normais até o painel voltar a NORMAL pela histerese; então para de enviar e avisa

A URL e a chave vêm de demo\demo.env (modelo em demo.env.example). Nada de chave aqui nem nos JSON.
Abrir outro atalho faz este parar de enviar e fechar (só um envia por vez).
#>
param(
    [Parameter(Mandatory = $true)][ValidateSet('normal', 'atencao', 'alarme', 'voltar')][string]$Estado,
    # padrão: demo.env ao lado deste script
    [string]$ArquivoEnv = '',
    # só para teste: para depois de N tentativas de envio (0 = sem limite)
    [int]$MaxEnvios = 0,
    # só para teste: nos erros de configuração, encerra em vez de segurar a janela aberta
    [switch]$Teste
)

$ErrorActionPreference = 'Stop'
if (-not $ArquivoEnv) { $ArquivoEnv = Join-Path $PSScriptRoot 'demo.env' }
. (Join-Path $PSScriptRoot 'tela.ps1')

$INTERVALO_S = 5          # a API trata toda janela de modo "normal" como 5 s (AvaliacaoService)
$DISPOSITIVO = 'ps-sim-01'
$PASTA_LOGS = Join-Path $PSScriptRoot 'logs'
$ARQ_SESSAO = Join-Path $PASTA_LOGS 'sessao.txt'

$enviado = if ($Estado -eq 'voltar') { 'normal' } else { $Estado }
$nomes = @{ normal = 'NORMAL'; atencao = "ATEN$([char]0x00C7)$([char]0x00C3)O"; alarme = 'ALARME'; voltar = 'VOLTAR AO NORMAL' }
$descricoes = @{
    normal  = "A, B e C no t$([char]0x00ED)pico da refer$([char]0x00EA)ncia"
    atencao = "ponto A (acionamento) acima do t$([char]0x00ED)pico; B e C normais"
    alarme  = "ponto A muito acima do t$([char]0x00ED)pico e B (ferramenta) acima; C normal"
    voltar  = "voltando ao normal: A, B e C no t$([char]0x00ED)pico"
}

# ---------------------------------------------------------------------------------------------
# Modelo que a tela desenha
# ---------------------------------------------------------------------------------------------
$m = @{
    EstadoEnviado = $enviado; Descricao = $descricoes[$Estado]; RotuloApi = 'API'
    Status = 'Preparando...'; StatusErro = $false; Pulso = @{ Fase = 'parado'; Inicio = $null }
    Barra = $null; BarraOs = $null; Enviadas = 0; UltimoHttp = $null; UltimoHttpOk = $false
    Inicio = Get-Date; ProximoEnvio = $null; Parado = $false
    Historico = New-Object System.Collections.ArrayList
}

function Registrar([string]$Texto) {
    try {
        if (-not (Test-Path $PASTA_LOGS)) { New-Item -ItemType Directory -Path $PASTA_LOGS | Out-Null }
        $arq = Join-Path $PASTA_LOGS ('demo-{0:yyyyMMdd}.log' -f (Get-Date))
        $linha = '{0:yyyy-MM-dd HH:mm:ss} | {1} | {2}' -f (Get-Date), $nomes[$Estado], $Texto
        [IO.File]::AppendAllText($arq, $linha + [Environment]::NewLine, (New-Object Text.UTF8Encoding($false)))
    } catch { }
}

function Mudar-Status([string]$Texto, [bool]$Erro = $false) {
    if ($m.Status -ne $Texto) {
        $m.Status = $Texto; $m.StatusErro = $Erro
        Escrever-Texto $Texto $(if ($Erro) { 'vermelho' } else { 'areia' })
    }
}

# Espera sem prender a janela: anima, lê o teclado e confere se outro atalho assumiu
function Esperar-Ate([datetime]$Fim) {
    while ((Get-Date) -lt $Fim) {
        if (Ler-TeclaDeSaida) { throw 'sair' }
        Conferir-Dono
        Desenhar-Tela $m
        Start-Sleep -Milliseconds 120
    }
}

# Fica com a janela aberta mostrando a mensagem, até Q, Ctrl+C ou fechar (nunca pede digitação)
function Parar-Com-Mensagem([string]$Texto, [bool]$Erro = $true) {
    Mudar-Status $Texto $Erro
    $m.Parado = $true
    if ($script:Tela.Modo -eq 'texto') { Escrever-Texto 'Feche a janela ou aperte Q para sair.' 'ardosiaClara' }
    if ($Teste) { throw 'sair' }
    while ($true) {
        if (Ler-TeclaDeSaida) { throw 'sair' }
        Desenhar-Tela $m
        Start-Sleep -Milliseconds 150
    }
}

# ---------------------------------------------------------------------------------------------
# Sessão: só um atalho envia por vez; guarda o último estado aceito e o último medido_em
# ---------------------------------------------------------------------------------------------
function Ler-Sessao {
    $s = @{}
    try {
        if (Test-Path $ARQ_SESSAO) {
            foreach ($l in [IO.File]::ReadAllLines($ARQ_SESSAO)) { if ($l -match '^(\w+)=(.*)$') { $s[$matches[1]] = $matches[2] } }
        }
    } catch { }
    return $s
}
function Gravar-Sessao($s) {
    try {
        if (-not (Test-Path $PASTA_LOGS)) { New-Item -ItemType Directory -Path $PASTA_LOGS | Out-Null }
        $txt = ($s.Keys | Sort-Object | ForEach-Object { "$_=$($s[$_])" }) -join [Environment]::NewLine
        [IO.File]::WriteAllText($ARQ_SESSAO, $txt, (New-Object Text.UTF8Encoding($false)))
    } catch { }
}
$script:meuId = "$PID-$([guid]::NewGuid().ToString('N').Substring(0, 8))"
function Conferir-Dono {
    $s = Ler-Sessao
    if ($s['dono'] -and $s['dono'] -ne $script:meuId) { throw 'substituido' }
}

# ---------------------------------------------------------------------------------------------
# Configuração (demo.env)
# ---------------------------------------------------------------------------------------------
function Ler-Env([string]$Arquivo) {
    $h = @{}
    foreach ($l in [IO.File]::ReadAllLines($Arquivo)) {
        if ($l -match '^\s*#' -or $l -notmatch '=') { continue }
        if ($l -match '^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$') {
            $v = $matches[2].Trim()
            if ($v.Length -ge 2 -and (($v.StartsWith('"') -and $v.EndsWith('"')) -or ($v.StartsWith("'") -and $v.EndsWith("'")))) { $v = $v.Substring(1, $v.Length - 2) }
            $h[$matches[1]] = $v
        }
    }
    return $h
}
function Numero-Env($cfg, [string]$Nome, [double]$Padrao) {
    $v = $cfg[$Nome]
    if (-not $v) { return $Padrao }
    $n = 0.0
    if ([double]::TryParse($v.Replace(',', '.'), [Globalization.NumberStyles]::Float, [Globalization.CultureInfo]::InvariantCulture, [ref]$n) -and $n -gt 0) { return $n }
    return $Padrao
}

# ---------------------------------------------------------------------------------------------
# Payload: o JSON do estado com medido_em novo e ruído pequeno (1%, limitado a 2,5%)
# ---------------------------------------------------------------------------------------------
function Gauss($rng) {
    $u1 = 1.0 - $rng.NextDouble(); $u2 = $rng.NextDouble()
    return [Math]::Sqrt(-2.0 * [Math]::Log($u1)) * [Math]::Cos(2.0 * [Math]::PI * $u2)
}
function Fator($rng, [double]$Desvio) {
    $f = 1.0 + $Desvio * (Gauss $rng)
    return [Math]::Max(1.0 - 2.5 * $Desvio, [Math]::Min(1.0 + 2.5 * $Desvio, $f))
}
$CASAS = @{ rms_g = 5; pico_g = 5; o1x = 5; o2x = 5; o3x = 5; vel_rms_mm_s = 4; curtose = 4 }

function Montar-Corpo($modelo, [string]$MedidoEm, $rng) {
    $pontos = [ordered]@{}
    foreach ($p in $modelo.pontos.PSObject.Properties) {
        $med = [ordered]@{}
        foreach ($c in $p.Value.PSObject.Properties) {
            $casas = $CASAS[$c.Name]; if ($null -eq $casas) { $casas = 5 }
            $med[$c.Name] = [Math]::Round([double]$c.Value * (Fator $rng 0.01), $casas)
        }
        $pontos[$p.Name] = $med
    }
    $canais = [ordered]@{}
    if ($modelo.canais) {
        foreach ($c in $modelo.canais.PSObject.Properties) { $canais[$c.Name] = [Math]::Round([double]$c.Value * (Fator $rng 0.005), 2) }
    }
    $mapa = { param($o) $h = [ordered]@{}; foreach ($x in $o.PSObject.Properties) { $h[$x.Name] = [string]$x.Value }; $h }
    $esperadas = [int]$modelo.amostras_esperadas
    $corpo = [ordered]@{
        dispositivo        = $DISPOSITIVO
        medido_em          = $MedidoEm
        rotacao_rpm        = [Math]::Round([double]$modelo.rotacao_rpm * (Fator $rng 0.002), 1)
        saturou            = $false
        modo               = 'normal'
        amostras           = $esperadas - $rng.Next(0, 3)
        amostras_esperadas = $esperadas
        firmware_versao    = [string]$modelo.firmware_versao
        calibracao         = (& $mapa $modelo.calibracao)
        eixos              = (& $mapa $modelo.eixos)
        pontos             = $pontos
    }
    if ($canais.Count -gt 0) { $corpo['canais'] = $canais }
    # ConvertTo-Json escreve números com ponto decimal em qualquer idioma do Windows
    return ($corpo | ConvertTo-Json -Depth 6 -Compress)
}

$script:ultimoMedido = [DateTime]::MinValue
function Novo-MedidoEm {
    $t = [DateTime]::UtcNow
    if ($t -le $script:ultimoMedido) { $t = $script:ultimoMedido.AddMilliseconds(1) }
    $script:ultimoMedido = $t
    return $t.ToString("yyyy-MM-dd'T'HH:mm:ss.fff'Z'", [Globalization.CultureInfo]::InvariantCulture)
}

# ---------------------------------------------------------------------------------------------
# Previsão: quantas janelas aceitas até o painel mostrar o estado (regra em docs/alarmes.md e no código:
# a condição dura (t - t0) + 5 s; entra com o atraso, sai com a saída; a OS conta da 1ª janela em ALARME)
# ---------------------------------------------------------------------------------------------
function Janelas-Para([double]$Segundos) { return [int][Math]::Max(1, [Math]::Ceiling($Segundos / $INTERVALO_S - 1e-9)) }

function Prever([string]$Alvo, [string]$Anterior, $t) {
    $r = @{ Janelas = 1; JanelasOs = 0; Como = '' }
    switch ($Alvo) {
        'normal' {
            if ($Anterior -eq 'atencao' -or $Anterior -eq 'alarme') { $r.Janelas = Janelas-Para $t.Saida; $r.Como = "sa$([char]0x00ED)da de $($t.Saida) s abaixo do limite" }
            else { $r.Janelas = 1; $r.Como = "j$([char]0x00E1) estava normal" }
        }
        'atencao' {
            if ($Anterior -eq 'alarme') { $r.Janelas = Janelas-Para $t.Saida; $r.Como = "desce do alarme: $($t.Saida) s abaixo de z 4" }
            elseif ($Anterior -eq 'atencao') { $r.Janelas = 1; $r.Como = "j$([char]0x00E1) estava em aten$([char]0x00E7)$([char]0x00E3)o" }
            else { $r.Janelas = Janelas-Para $t.Atraso; $r.Como = "atraso de $($t.Atraso) s acima de z 3" }
        }
        'alarme' {
            if ($Anterior -eq 'alarme') { $r.Janelas = 1; $r.Como = "j$([char]0x00E1) estava em alarme" }
            else {
                $r.Janelas = Janelas-Para $t.Atraso; $r.Como = "atraso de $($t.Atraso) s acima de z 5"
                $r.JanelasOs = $r.Janelas + (Janelas-Para $t.Os) - 1
            }
        }
    }
    return $r
}

function Atualizar-Barras($prev, $t) {
    $agora = Get-Date
    $restamProx = if ($m.ProximoEnvio) { [Math]::Max(0, ($m.ProximoEnvio - $agora).TotalSeconds) } else { $INTERVALO_S }
    $folga = 1.0   # a avaliação roda logo depois da resposta; o painel recebe pelo fluxo ao vivo
    $nomeAlvo = $nomes[$enviado]

    $total = ($prev.Janelas - 1) * $INTERVALO_S + $folga
    if ($script:aceitas -ge $prev.Janelas -and $script:fimPrevisto -and $agora -ge $script:fimPrevisto) {
        $m.Barra = @{ Completa = $true; Nivel = $enviado; TextoCompleto = 'Estado esperado no painel:'; Detalhe = $prev.Como }
    } else {
        if ($script:aceitas -ge $prev.Janelas) { $restam = [Math]::Max(0, ($script:fimPrevisto - $agora).TotalSeconds) }
        elseif ($script:aceitas -eq 0) { $restam = $total + $restamProx * [int]($null -ne $m.ProximoEnvio -and $script:tentativas -gt 0) }
        else { $restam = $restamProx + ($prev.Janelas - $script:aceitas - 1) * $INTERVALO_S + $folga }
        $fr = if ($total -gt 0) { 1.0 - [Math]::Min(1.0, $restam / $total) } else { 1.0 }
        $m.Barra = @{ Completa = $false; Rotulo = "Painel em $nomeAlvo em"; Fracao = $fr; RestamS = $restam }
    }

    if ($enviado -eq 'alarme') {
        if ($prev.JanelasOs -eq 0) {
            $m.BarraOs = @{ Completa = $true; TextoCompleto = "OS autom$([char]0x00E1)tica: j$([char]0x00E1) contando desde o alarme anterior"; Detalhe = "(abre com $($t.Os) s de ALARME seguido)" }
        } else {
            $totalOs = ($prev.JanelasOs - 1) * $INTERVALO_S + $folga
            if ($script:aceitas -ge $prev.JanelasOs -and $script:fimOs -and $agora -ge $script:fimOs) {
                $m.BarraOs = @{ Completa = $true; TextoCompleto = "OS autom$([char]0x00E1)tica deve ter aberto: veja Ordens de servi$([char]0x00E7)o"; Detalhe = "($($t.Os) s de ALARME seguido)" }
            } else {
                if ($script:aceitas -ge $prev.JanelasOs) { $restamOs = [Math]::Max(0, ($script:fimOs - $agora).TotalSeconds) }
                elseif ($script:aceitas -eq 0) { $restamOs = $totalOs }
                else { $restamOs = $restamProx + ($prev.JanelasOs - $script:aceitas - 1) * $INTERVALO_S + $folga }
                $m.BarraOs = @{ Completa = $false; Rotulo = "OS autom$([char]0x00E1)tica em"; Fracao = (1.0 - [Math]::Min(1.0, $restamOs / $totalOs)); RestamS = $restamOs }
            }
        }
    } else { $m.BarraOs = $null }
}

# ---------------------------------------------------------------------------------------------
# Respostas da API em português
# ---------------------------------------------------------------------------------------------
function Explicar([int]$Codigo, [string]$Corpo) {
    $msg = ''
    try { $j = $Corpo | ConvertFrom-Json; if ($j.mensagem) { $msg = [string]$j.mensagem } } catch { }
    switch ($Codigo) {
        400 { return "Dados recusados (400): $msg" }
        401 { return 'Chave do ps-sim-01 recusada (401): confira DISPOSITIVO_SIM_CHAVE no demo.env.' }
        403 { return "Dispositivo recusado (403): o corpo e o cabe$([char]0x00E7)alho n$([char]0x00E3)o batem." }
        404 { return "Endere$([char]0x00E7)o n$([char]0x00E3)o encontrado (404): confira PS_URL no demo.env (s$([char]0x00F3) o in$([char]0x00ED)cio, sem /api)." }
        429 { return "Muitas requisi$([char]0x00E7)$([char]0x00F5)es (429): o servidor pediu para esperar; tentando de novo." }
    }
    if ($Codigo -ge 500) { return "Erro no servidor ($Codigo): a API pode estar reiniciando ou acordando; tentando de novo." }
    return "Resposta inesperada ($Codigo); tentando de novo."
}

# =============================================================================================
$saida = 0
try {
    $preferenciaTela = 'auto'
    $cfg = $null
    if (Test-Path $ArquivoEnv) { try { $cfg = Ler-Env $ArquivoEnv; if ($cfg['DEMO_TELA']) { $preferenciaTela = $cfg['DEMO_TELA'] } } catch { $cfg = $null } }
    Iniciar-Tela "PredictSpin - Demo - $($nomes[$Estado])" $preferenciaTela
    Escrever-Texto "PredictSpin - demonstra$([char]0x00E7)$([char]0x00E3)o ao vivo - DADOS SIMULADOS (ps-sim-01, n$([char]0x00E3)o $([char]0x00E9) medi$([char]0x00E7)$([char]0x00E3)o)" 'laranja'
    Escrever-Texto "Estado enviado: $($nomes[$Estado]) - $($descricoes[$Estado])" 'areia'
    Registrar "in$([char]0x00ED)cio (tela: $($script:Tela.Modo))"

    # --- configuração
    if (-not (Test-Path $ArquivoEnv)) {
        Registrar 'falta demo.env'
        Parar-Com-Mensagem "Falta o arquivo demo\demo.env. Copie demo.env.example para demo.env e preencha PS_URL e DISPOSITIVO_SIM_CHAVE."
    }
    if ($null -eq $cfg) { Parar-Com-Mensagem "N$([char]0x00E3)o consegui ler demo\demo.env." }
    $url = ("$($cfg['PS_URL'])").Trim().TrimEnd('/')
    $chave = ("$($cfg['DISPOSITIVO_SIM_CHAVE'])").Trim()
    if (-not $url) { Registrar 'PS_URL vazio'; Parar-Com-Mensagem "PS_URL est$([char]0x00E1) vazio em demo\demo.env (ex.: https://seu-servico.onrender.com)." }
    if ($url -notmatch '^https?://[^/\s]+$') { Registrar 'PS_URL em formato estranho'; Parar-Com-Mensagem "PS_URL em demo\demo.env deve ser s$([char]0x00F3) o endere$([char]0x00E7)o, como https://seu-servico.onrender.com (sem /api no fim)." }
    if (-not $chave) { Registrar 'DISPOSITIVO_SIM_CHAVE vazio'; Parar-Com-Mensagem "DISPOSITIVO_SIM_CHAVE est$([char]0x00E1) vazio em demo\demo.env." }
    $tempos = @{
        Atraso = Numero-Env $cfg 'DEMO_ATRASO_S' 15
        Saida  = Numero-Env $cfg 'DEMO_SAIDA_S' 15
        Os     = Numero-Env $cfg 'DEMO_OS_S' 120
    }
    $m.RotuloApi = if ($url -match '^https?://(localhost|127\.0\.0\.1)(:|$)') { 'API local' } else { 'API na nuvem' }

    $arqModelo = Join-Path $PSScriptRoot "$enviado.json"
    $modelo = [IO.File]::ReadAllText($arqModelo, [Text.Encoding]::UTF8) | ConvertFrom-Json
    if ($modelo.dispositivo -ne $DISPOSITIVO) { Parar-Com-Mensagem "$enviado.json n$([char]0x00E3)o $([char]0x00E9) do $DISPOSITIVO." }
    $semente = [int](Numero-Env $cfg 'DEMO_SEMENTE' 0)
    $rng = if ($semente -gt 0) { New-Object System.Random($semente) } else { New-Object System.Random }

    # --- sessão: este atalho passa a ser o único que envia
    # o estado anterior só vale para o mesmo destino (resumo do endereço; a URL não é gravada)
    $sha = [Security.Cryptography.SHA256]::Create()
    $alvo = -join ($sha.ComputeHash([Text.Encoding]::UTF8.GetBytes($url.ToLowerInvariant())) | Select-Object -First 6 | ForEach-Object { $_.ToString('x2') })
    $sessao = Ler-Sessao
    if ($sessao['alvo'] -ne $alvo) { $sessao = @{ alvo = $alvo } }
    $anterior = "$($sessao['estado'])"
    if ($sessao['medido_em']) {
        try { $script:ultimoMedido = [DateTime]::Parse($sessao['medido_em'], [Globalization.CultureInfo]::InvariantCulture, [Globalization.DateTimeStyles]::AdjustToUniversal -bor [Globalization.DateTimeStyles]::AssumeUniversal) } catch { }
    }
    $sessao['dono'] = $script:meuId
    Gravar-Sessao $sessao
    $prev = Prever $enviado $anterior $tempos
    Registrar ("anterior={0}; janelas at$([char]0x00E9) o estado={1}; tempos atraso={2} sa$([char]0x00ED)da={3} os={4}" -f $(if ($anterior) { $anterior } else { '?' }), $prev.Janelas, $tempos.Atraso, $tempos.Saida, $tempos.Os)

    # --- HTTP (o mesmo no 5.1 e no 7)
    Add-Type -AssemblyName System.Net.Http
    try { [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12 } catch { }
    $cliente = New-Object System.Net.Http.HttpClient
    $cliente.Timeout = [TimeSpan]::FromSeconds(30)

    # --- 1. acordar a API: /actuator/health até 200
    $m.Pulso = @{ Fase = 'acordando'; Inicio = Get-Date }
    $inicioSaude = Get-Date
    $tentativaSaude = 0
    $script:ultimoAviso = -1
    while ($true) {
        $tentativaSaude++
        $tarefa = $cliente.GetAsync("$url/actuator/health")
        while (-not $tarefa.IsCompleted) {
            $seg = [int]((Get-Date) - $inicioSaude).TotalSeconds
            $m.Status = "Acordando a API... $seg s (o servi$([char]0x00E7)o gratuito leva de 1 a 3 min depois de dormir)"; $m.StatusErro = $false
            if ($seg -ne $script:ultimoAviso -and $seg % 15 -eq 0) { $script:ultimoAviso = $seg; Escrever-Texto $m.Status 'areia' }
            if (Ler-TeclaDeSaida) { throw 'sair' }
            Conferir-Dono
            Desenhar-Tela $m
            Start-Sleep -Milliseconds 120
        }
        $cod = 0
        if (-not $tarefa.IsFaulted -and -not $tarefa.IsCanceled) { $cod = [int]$tarefa.Result.StatusCode; $tarefa.Result.Dispose() }
        if ($cod -eq 200) { break }
        $motivo = if ($cod -gt 0) { "respondeu $cod" } elseif ($tarefa.IsCanceled) { "sem resposta em 30 s" } else { "sem conex$([char]0x00E3)o (confira a internet e PS_URL)" }
        if ($tentativaSaude -eq 1 -or $tentativaSaude % 5 -eq 0) { Registrar "sa$([char]0x00FA)de: $motivo" }
        Escrever-Texto "A API ainda n$([char]0x00E3)o respondeu 200 ($motivo); tentando de novo." 'ardosiaClara'
        if ($cod -eq 0 -and -not $tarefa.IsCanceled) {
            Mudar-Status "Sem conex$([char]0x00E3)o com a API: confira a internet e PS_URL. Tentando de novo..." $true
        }
        Esperar-Ate ((Get-Date).AddSeconds(3))
    }
    $segSaude = [int]((Get-Date) - $inicioSaude).TotalSeconds
    Registrar "API respondeu 200 em $segSaude s"
    Mudar-Status "API acordada (respondeu em $segSaude s). Enviando dados..."
    $m.Pulso = @{ Fase = 'parado'; Inicio = Get-Date }

    # --- 2. envio a cada 5 s
    $script:aceitas = 0; $script:tentativas = 0
    $script:fimPrevisto = $null; $script:fimOs = $null
    $ultimaAceita = $null
    $lacunaMax = [Math]::Max($tempos.Atraso, $tempos.Saida) + 2 * $INTERVALO_S
    $concluido = $false
    $m.ProximoEnvio = Get-Date
    $tarefa = $null

    $ultimaConferencia = Get-Date
    while ($true) {
        if (Ler-TeclaDeSaida) { throw 'sair' }
        $agora = Get-Date
        if (($agora - $ultimaConferencia).TotalSeconds -ge 1) { Conferir-Dono; $ultimaConferencia = $agora }

        if ($null -eq $tarefa -and -not $concluido -and $agora -ge $m.ProximoEnvio) {
            if ($MaxEnvios -gt 0 -and $script:tentativas -ge $MaxEnvios) { throw 'sair' }
            Conferir-Dono
            $medidoEm = Novo-MedidoEm
            $corpo = Montar-Corpo $modelo $medidoEm $rng
            $req = New-Object System.Net.Http.HttpRequestMessage([System.Net.Http.HttpMethod]::Post, "$url/api/v1/telemetria")
            [void]$req.Headers.TryAddWithoutValidation('X-Dispositivo-Id', $DISPOSITIVO)
            [void]$req.Headers.TryAddWithoutValidation('X-Dispositivo-Chave', $chave)
            $bytes = (New-Object Text.UTF8Encoding($false)).GetBytes($corpo)
            $conteudo = New-Object System.Net.Http.ByteArrayContent(, $bytes)
            $conteudo.Headers.ContentType = [System.Net.Http.Headers.MediaTypeHeaderValue]::Parse('application/json; charset=utf-8')
            $req.Content = $conteudo
            $tarefa = $cliente.SendAsync($req)
            $script:tentativas++
            $m.ProximoEnvio = $agora.AddSeconds($INTERVALO_S)
            $m.Pulso = @{ Fase = 'ida'; Inicio = $agora }
            Mudar-Status 'Enviando dados...'
        }

        if ($null -ne $tarefa -and $tarefa.IsCompleted) {
            $hora = '{0:HH:mm:ss}' -f (Get-Date)
            $cod = 0; $texto = ''
            if ($tarefa.IsCanceled) { $texto = "A API n$([char]0x00E3)o respondeu em 30 s; tentando de novo." }
            elseif ($tarefa.IsFaulted) { $texto = "Sem conex$([char]0x00E3)o com a API: confira a internet e PS_URL; tentando de novo." }
            else {
                $resp = $tarefa.Result
                $cod = [int]$resp.StatusCode
                $corpoResp = ''
                try { $corpoResp = $resp.Content.ReadAsStringAsync().Result } catch { }
                if ($cod -eq 429 -and $resp.Headers.RetryAfter -and $resp.Headers.RetryAfter.Delta) {
                    $m.ProximoEnvio = (Get-Date).Add($resp.Headers.RetryAfter.Delta)
                }
                $resp.Dispose()
            }
            $tarefa.Dispose(); $tarefa = $null
            $m.UltimoHttp = if ($cod -gt 0) { $cod } else { 'sem resposta' }

            if ($cod -ge 200 -and $cod -lt 300) {
                $agoraOk = Get-Date
                if ($ultimaAceita -and ($agoraOk - $ultimaAceita).TotalSeconds -gt $lacunaMax -and $script:aceitas -lt $prev.Janelas) {
                    # a API zera os temporizadores depois de uma lacuna grande: a contagem recomeça
                    $script:aceitas = 0
                }
                $ultimaAceita = $agoraOk
                $script:aceitas++
                $m.Enviadas++
                $m.UltimoHttpOk = $true
                $janelaId = ''
                try { $janelaId = ($corpoResp | ConvertFrom-Json).janela_id } catch { }
                if ($script:aceitas -eq $prev.Janelas) { $script:fimPrevisto = $agoraOk.AddSeconds(1) }
                if ($prev.JanelasOs -gt 0 -and $script:aceitas -eq $prev.JanelasOs) { $script:fimOs = $agoraOk.AddSeconds(1) }
                $m.Pulso = @{ Fase = 'volta'; Inicio = $agoraOk }
                Mudar-Status "Dados enviados (HTTP $cod)"
                [void]$m.Historico.Add(@{ Hora = $hora; Codigo = $cod; Ok = $true; Estado = $enviado; Texto = "janela $janelaId" })
                Registrar "HTTP $cod | medido_em=$medidoEm | janela_id=$janelaId"
                Escrever-Texto "HTTP $cod - janela $janelaId enviada ($($nomes[$enviado]), medido_em $medidoEm)" 'laranja'
                $s = Ler-Sessao
                if ($s['dono'] -eq $script:meuId) { $s['alvo'] = $alvo; $s['estado'] = $enviado; $s['medido_em'] = $medidoEm; Gravar-Sessao $s }
            } else {
                $m.UltimoHttpOk = $false
                if ($cod -gt 0) { $texto = Explicar $cod $corpoResp }
                $m.Pulso = @{ Fase = 'erro'; Inicio = Get-Date; Codigo = $(if ($cod -gt 0) { $cod } else { '---' }) }
                Mudar-Status $texto $true
                [void]$m.Historico.Add(@{ Hora = $hora; Codigo = $(if ($cod -gt 0) { $cod } else { '---' }); Ok = $false; Texto = $texto })
                Registrar "HTTP $(if ($cod -gt 0) { $cod } else { 'sem resposta' }) | $texto"
            }
            while ($m.Historico.Count -gt 5) { $m.Historico.RemoveAt(0) }
        }

        # depois do pulso chegar ao painel: aceso por um instante, e então "aguardando"
        if ($m.Pulso.Fase -eq 'volta' -and ((Get-Date) - $m.Pulso.Inicio).TotalSeconds -ge 0.7) { $m.Pulso = @{ Fase = 'acesa'; Inicio = Get-Date } }
        if ($m.Pulso.Fase -eq 'acesa' -and ((Get-Date) - $m.Pulso.Inicio).TotalSeconds -ge 1.2) {
            $m.Pulso = @{ Fase = 'parado'; Inicio = Get-Date }
            if (-not $concluido) {
                if ($m.Barra -and $m.Barra.Completa) { Mudar-Status "Dados enviados (HTTP $($m.UltimoHttp)). Pr$([char]0x00F3)xima janela em instantes." }
                else { Mudar-Status 'Aguardando o painel reagir...' }
            }
        }

        Atualizar-Barras $prev $tempos

        # 4 VOLTAR AO NORMAL: depois da histerese (mais uma janela de folga), para de enviar e avisa
        if ($Estado -eq 'voltar' -and -not $concluido -and $script:aceitas -ge ($prev.Janelas + 1) -and $null -eq $tarefa) {
            $concluido = $true; $m.Parado = $true
            Registrar "voltar: conclu$([char]0x00ED)do com $($script:aceitas) janelas normais"
            $m.Pulso = @{ Fase = 'parado'; Inicio = Get-Date }
            Mudar-Status "Pronto: o painel deve estar NORMAL. Envio encerrado; pode fechar a janela (ou Q)."
        }

        Desenhar-Tela $m
        Start-Sleep -Milliseconds 120
    }
} catch {
    $motivo = "$($_.Exception.Message)"
    if ($motivo -eq 'sair') {
        Registrar 'encerrado pelo teclado'
    } elseif ($motivo -eq 'substituido') {
        Registrar 'outro atalho assumiu; parando'
        $m.Parado = $true
        $m.Pulso = @{ Fase = 'parado'; Inicio = Get-Date }
        $m.Status = "Outro atalho foi aberto e assumiu o envio. Esta janela fecha em 3 s."; $m.StatusErro = $false
        Escrever-Texto $m.Status 'ardosiaClara'
        $fim = (Get-Date).AddSeconds(3)
        while ((Get-Date) -lt $fim) { Desenhar-Tela $m; Start-Sleep -Milliseconds 150 }
    } else {
        Registrar "erro: $motivo"
        try { Encerrar-Tela "Erro inesperado: $motivo" } catch { Write-Host "Erro inesperado: $motivo" }
        Write-Host 'Feche a janela para sair.'
        try { while ($true) { if (Ler-TeclaDeSaida) { break }; Start-Sleep -Milliseconds 200 } } catch { }
    }
} finally {
    try { if ($cliente) { $cliente.Dispose() } } catch { }
    Encerrar-Tela ''
}
exit $saida
