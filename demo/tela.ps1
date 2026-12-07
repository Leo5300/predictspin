# Tela animada da demonstração por atalhos (dados SIMULADOS). Só apresentação: quem envia é o demo.ps1.
# Usada com ". tela.ps1" pelo demo.ps1. Funciona no Windows PowerShell 5.1 e no PowerShell 7.
#
# Três jeitos de desenhar, escolhidos sozinhos (ou por DEMO_TELA no demo.env):
#   ansi     sequências VT com cor de 24 bits, redesenho no lugar (Windows Terminal e console novo)
#   console  sem VT: posiciona o cursor e usa as 16 cores do console
#   texto    uma linha por acontecimento, sem animação (saída redirecionada ou se a tela falhar)
# Os símbolos (● ▲ ◆ ✕ ► ─ •) só são usados quando a fonte os tem; senão, ASCII (o ^ ! x > - *).

$script:E = [char]27
$script:Tela = @{
    Modo = 'texto'; Unicode = $false; Largura = 80; Altura = 30; Ativa = $false
    Anteriores = @{}; Erro = $null; Fonte = ''
}

# Paleta (a do guia da banca), em RGB, e a cor de console mais próxima para quando não há 24 bits
$script:Rgb = @{
    fundo = '35;39;43'; laranja = '217;105;43'; laranjaEscuro = '180;83;28'; ardosia = '74;91;108'
    ardosiaClara = '157;177;196'; areia = '244;240;230'; areiaEscura = '214;207;193'; vermelho = '179;38;30'
}
$script:CorConsole = @{
    fundo = 'Black'; laranja = 'DarkYellow'; laranjaEscuro = 'DarkYellow'; ardosia = 'DarkGray'
    ardosiaClara = 'Gray'; areia = 'White'; areiaEscura = 'Gray'; vermelho = 'Red'
}

$script:GlifosUnicode = @{
    normal = [string][char]0x25CF; atencao = [string][char]0x25B2; alarme = [string][char]0x25C6
    erro = [string][char]0x2715; seta = [string][char]0x25BA; linha = [string][char]0x2500
    pulso = [string][char]0x2022; cheio = [string][char]0x2588; vazio = [string][char]0x2591
    sep = [string][char]0x00B7; bloco = [string][char]0x25A0
}
$script:GlifosAscii = @{
    normal = 'o'; atencao = '^'; alarme = '!'; erro = 'x'; seta = '>'; linha = '-'; pulso = '*'
    cheio = '#'; vazio = '.'; sep = '-'; bloco = '#'
}
$script:G = $script:GlifosAscii

# Como cada estado aparece: cor de fundo da faixa, cor do texto sobre ela, símbolo e nome
$script:Estilo = @{
    normal  = @{ Fundo = 'ardosiaClara'; Texto = 'fundo'; Simbolo = 'normal'; Nome = 'NORMAL' }
    atencao = @{ Fundo = 'laranja'; Texto = 'fundo'; Simbolo = 'atencao'; Nome = "ATEN$([char]0x00C7)$([char]0x00C3)O" }
    alarme  = @{ Fundo = 'vermelho'; Texto = 'areia'; Simbolo = 'alarme'; Nome = 'ALARME' }
}

function Iniciar-ConsoleNativo {
    if ('PsDemoConsole' -as [type]) { return }
    Add-Type -ErrorAction Stop -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class PsDemoConsole {
    [DllImport("kernel32.dll")] static extern IntPtr GetStdHandle(int n);
    [DllImport("kernel32.dll")] static extern bool GetConsoleMode(IntPtr h, out uint m);
    [DllImport("kernel32.dll")] static extern bool SetConsoleMode(IntPtr h, uint m);
    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    public struct Fonte {
        public int cbSize; public int nFont; public short dx; public short dy; public int familia; public int peso;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string nome;
    }
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern bool GetCurrentConsoleFontEx(IntPtr h, bool max, ref Fonte f);
    [DllImport("kernel32.dll")] static extern IntPtr GetConsoleWindow();
    [DllImport("user32.dll")] static extern IntPtr GetWindow(IntPtr h, uint c);
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h, out uint p);
    // No Windows Terminal a janela do console pertence à janela do terminal (dono); no console antigo não tem dono.
    // Devolve o processo dono (0 se não houver).
    public static int ProcessoDono() {
        IntPtr w = GetConsoleWindow(); if (w == IntPtr.Zero) return 0;
        IntPtr o = GetWindow(w, 4); if (o == IntPtr.Zero) return 0;
        uint p; GetWindowThreadProcessId(o, out p); return (int)p;
    }
    public static bool LigarVt() {
        IntPtr h = GetStdHandle(-11); uint m;
        if (!GetConsoleMode(h, out m)) return false;
        if ((m & 4) != 0) return true;
        return SetConsoleMode(h, m | 4);
    }
    public static string NomeDaFonte() {
        IntPtr h = GetStdHandle(-11); Fonte f = new Fonte(); f.cbSize = Marshal.SizeOf(f);
        return GetCurrentConsoleFontEx(h, false, ref f) ? f.nome : "";
    }
}
'@
}

function Iniciar-Tela([string]$Titulo, [string]$Preferencia = 'auto') {
    try { [Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false) } catch { }
    try { $null = & chcp.com 65001 2>$null } catch { }
    try { $Host.UI.RawUI.WindowTitle = $Titulo } catch { }
    try { [Console]::TreatControlCAsInput = $true } catch { }
    $Preferencia = ("$Preferencia").Trim().ToLowerInvariant()
    $redirecionada = $false
    try { $redirecionada = [Console]::IsOutputRedirected } catch { $redirecionada = $true }
    if ($Preferencia -eq 'texto' -or $redirecionada) { $script:Tela.Modo = 'texto'; return }

    $vt = $false; $pseudo = $false
    try {
        Iniciar-ConsoleNativo
        $vt = [PsDemoConsole]::LigarVt(); $script:Tela.Fonte = [PsDemoConsole]::NomeDaFonte(); $dono = [PsDemoConsole]::ProcessoDono()
        if ($dono -gt 0) { $pseudo = ((Get-Process -Id $dono -ErrorAction SilentlyContinue).ProcessName -match 'WindowsTerminal') }
    } catch { $vt = $false }
    $script:Tela.Modo = if ($vt) { 'ansi' } else { 'console' }

    # Windows Terminal (troca de fonte quando falta um símbolo) e a fonte Cascadia mostram todos os símbolos;
    # o console antigo com Consolas não tem o ◆ e o ✕, então lá fica o ASCII
    $temGlifos = [bool]$env:WT_SESSION -or $pseudo -or ($script:Tela.Fonte -match 'Cascadia')
    if ($Preferencia -eq 'unicode') { $temGlifos = $true }
    if ($Preferencia -eq 'ascii') { $temGlifos = $false }
    $script:Tela.Unicode = $temGlifos
    $script:G = if ($temGlifos) { $script:GlifosUnicode } else { $script:GlifosAscii }

    Ajustar-Janela
    try { [Console]::CursorVisible = $false } catch { }
    if ($script:Tela.Modo -eq 'ansi') {
        [Console]::Write("$E[?25l$E[48;2;$($script:Rgb.fundo)m$E[2J$E[H")
    } else {
        try { [Console]::BackgroundColor = 'Black'; [Console]::Clear() } catch { }
    }
    $script:Tela.Ativa = $true
}

function Ajustar-Janela {
    # Console antigo: 92 x 30 sem barra de rolagem. No Windows Terminal o tamanho não muda por aqui (e tudo bem).
    try {
        $l = [Math]::Min(92, [Console]::LargestWindowWidth); $a = [Math]::Min(30, [Console]::LargestWindowHeight)
        if ([Console]::WindowWidth -lt $l -or [Console]::WindowHeight -lt $a) {
            if ([Console]::BufferWidth -lt $l) { [Console]::BufferWidth = $l }
            if ([Console]::BufferHeight -lt $a) { [Console]::BufferHeight = $a }
            [Console]::SetWindowSize([Math]::Max($l, [Console]::WindowWidth), [Math]::Max($a, [Console]::WindowHeight))
        }
        if (-not $env:WT_SESSION) {
            [Console]::SetBufferSize([Console]::WindowWidth, [Console]::WindowHeight)
        }
    } catch { }
}

function Encerrar-Tela([string]$Mensagem) {
    if (-not $script:Tela.Ativa) {
        if ($Mensagem) { Write-Host $Mensagem }
        try { [Console]::TreatControlCAsInput = $false } catch { }
        return
    }
    $script:Tela.Ativa = $false
    try {
        if ($script:Tela.Modo -eq 'ansi') {
            [Console]::Write("$E[0m$E[$($script:Tela.Altura + 1);1H$E[?25h")
        } else {
            [Console]::ResetColor(); [Console]::SetCursorPosition(0, [Math]::Min($script:Tela.Altura, [Console]::BufferHeight - 1))
        }
    } catch { }
    try { [Console]::CursorVisible = $true } catch { }
    try { [Console]::TreatControlCAsInput = $false } catch { }
    if ($Mensagem) { Write-Host $Mensagem }
}

# Lê o teclado sem esperar. Devolve $true quando é para sair (Q ou Ctrl+C); outras teclas não fazem nada.
function Ler-TeclaDeSaida {
    try {
        while ([Console]::KeyAvailable) {
            $k = [Console]::ReadKey($true)
            if ($k.Key -eq 'Q') { return $true }
            if ($k.Key -eq 'C' -and ($k.Modifiers -band [ConsoleModifiers]::Control)) { return $true }
        }
    } catch { }
    return $false
}

# ---------------------------------------------------------------------------------------------
# Montagem da tela: uma lista de linhas; cada linha é uma lista de pedaços (texto, cor do texto, cor de fundo)
# ---------------------------------------------------------------------------------------------

function P([string]$Texto, [string]$Cor = 'areia', [string]$Fundo = 'fundo') {
    [pscustomobject]@{ T = $Texto; C = $Cor; F = $Fundo }
}

function Linha { param([Parameter(ValueFromRemainingArguments = $true)]$Pedacos) , @($Pedacos) }

function Barra([double]$Fracao, [int]$Largura) {
    $f = [Math]::Max(0.0, [Math]::Min(1.0, $Fracao))
    $n = [int][Math]::Round($f * $Largura)
    return @(
        (P ($script:G.cheio * $n) 'laranja'),
        (P ($script:G.vazio * ($Largura - $n)) 'areiaEscura')
    )
}

function Texto-Segundos([double]$s) {
    $s = [Math]::Max(0, [Math]::Ceiling($s))
    if ($s -ge 60) { return ('{0}min{1:00}s' -f [Math]::Floor($s / 60), ($s % 60)) }
    return "$s s"
}

function Compor-Tela($m) {
    $W = $script:Tela.Largura
    $agora = Get-Date
    $linhas = New-Object System.Collections.ArrayList
    $vazia = Linha (P '')
    $est = $script:Estilo[$m.EstadoEnviado]
    $sep = " $($script:G.sep) "

    # Cabeçalho
    [void]$linhas.Add($vazia)
    $titulo = "$($script:G.bloco)$($script:G.bloco)$($script:G.bloco)  P R E D I C T   S P I N   5 . 0"
    $lado = "Demonstra$([char]0x00E7)$([char]0x00E3)o ao vivo"
    $espaco = [Math]::Max(2, $W - 4 - $titulo.Length - $lado.Length)
    [void]$linhas.Add((Linha (P '  ') (P $titulo 'laranja') (P (' ' * $espaco)) (P $lado 'ardosiaClara')))
    [void]$linhas.Add((Linha (P '  ') (P ($script:G.linha * ($W - 4)) 'laranjaEscuro')))
    [void]$linhas.Add($vazia)

    # Faixa fixa de dado simulado
    $sim = "DADOS SIMULADOS$($sep)dispositivo ps-sim-01$($sep)n$([char]0x00E3)o $([char]0x00E9) medi$([char]0x00E7)$([char]0x00E3)o do torno"
    $pad = [Math]::Max(0, [int](($W - 4 - $sim.Length) / 2))
    [void]$linhas.Add((Linha (P '  ') (P ((' ' * $pad) + $sim).PadRight($W - 4) 'fundo' 'areia')))
    [void]$linhas.Add($vazia)

    # Faixa do estado enviado (três linhas de fundo colorido)
    $nomeEstado = "$($script:G[$est.Simbolo])  $($est.Nome)"
    $desc = $m.Descricao
    $faixa = "   $nomeEstado$sep$desc"
    [void]$linhas.Add((Linha (P '  ') (P (' ' * ($W - 4)) $est.Texto $est.Fundo)))
    [void]$linhas.Add((Linha (P '  ') (P ("   enviando agora:".PadRight($W - 4)) $est.Texto $est.Fundo)))
    [void]$linhas.Add((Linha (P '  ') (P ($faixa.PadRight($W - 4)) $est.Texto $est.Fundo)))
    [void]$linhas.Add((Linha (P '  ') (P (' ' * ($W - 4)) $est.Texto $est.Fundo)))
    [void]$linhas.Add($vazia)

    # Fluxo ESP32 -> API -> PAINEL com o pulso do envio real
    $caixa1 = "[ ESP32 $($script:G.sep) SIM ]"; $caixa2 = '[ API ]'; $caixa3 = '[ PAINEL ]'
    $livre = [Math]::Max(10, $W - 4 - $caixa1.Length - $caixa2.Length - $caixa3.Length - 4)
    $t1 = [int][Math]::Floor($livre / 2); $t2 = $livre - $t1
    [void]$linhas.Add((Compor-Fluxo $m $caixa1 $caixa2 $caixa3 $t1 $t2 $agora))
    $r1 = 'ps-sim-01 (simulado)'; $r2 = $m.RotuloApi; $r3 = 'fonte: Simulado'
    $col2 = 2 + $caixa1.Length + 1 + $t1 + 1
    $fim3 = $col2 + $caixa2.Length + 1 + $t2 + 1 + $caixa3.Length
    $rot = (' ' * 2) + $r1
    $rot = $rot.PadRight([Math]::Max($rot.Length + 1, $col2)) + $r2
    $rot = $rot.PadRight([Math]::Max($rot.Length + 1, $fim3 - $r3.Length)) + $r3
    [void]$linhas.Add((Linha (P $rot 'ardosia')))
    [void]$linhas.Add($vazia)

    # Status
    $corStatus = if ($m.StatusErro) { 'vermelho' } else { 'areia' }
    $marca = if ($m.StatusErro) { "$($script:G.erro) " } else { "$($script:G.pulso) " }
    $corMarca = if ($m.StatusErro) { 'vermelho' } else { 'laranja' }
    [void]$linhas.Add((Linha (P '  ') (P $marca $corMarca) (P $m.Status $corStatus)))
    [void]$linhas.Add($vazia)

    # Barras
    $lb = [Math]::Min(36, $W - 46)
    foreach ($b in @($m.Barra, $m.BarraOs)) {
        if ($null -eq $b) { [void]$linhas.Add($vazia); continue }
        if ($b.Completa) {
            $eb = $null
            if ($b.Nivel) { $eb = $script:Estilo[[string]$b.Nivel] }
            if ($eb) {
                [void]$linhas.Add((Linha (P '  ') (P $b.TextoCompleto 'areia') (P ' ') (P " $($script:G[$eb.Simbolo]) $($eb.Nome) " $eb.Texto $eb.Fundo) (P "  $($b.Detalhe)" 'ardosiaClara')))
            } else {
                [void]$linhas.Add((Linha (P '  ') (P $b.TextoCompleto 'laranja') (P "  $($b.Detalhe)" 'ardosiaClara')))
            }
        } else {
            $pedacos = @((P '  '), (P ($b.Rotulo.PadRight(30)) 'ardosiaClara'), (P '[' 'ardosia'))
            $pedacos += Barra $b.Fracao $lb
            $pedacos += @((P ']' 'ardosia'), (P "  faltam ~$(Texto-Segundos $b.RestamS)" 'areia'))
            [void]$linhas.Add($pedacos)
        }
    }
    [void]$linhas.Add($vazia)

    # Contadores
    $tempo = $agora - $m.Inicio
    $prox = if ($m.ProximoEnvio -and -not $m.Parado) { Texto-Segundos ([Math]::Max(0, ($m.ProximoEnvio - $agora).TotalSeconds)) } else { '-' }
    $http = if ($m.UltimoHttp) { "$($m.UltimoHttp)" } else { '-' }
    $corHttp = if ($m.UltimoHttpOk) { 'laranja' } elseif ($m.UltimoHttp) { 'vermelho' } else { 'areia' }
    [void]$linhas.Add((Linha (P '  Janelas enviadas ' 'ardosiaClara') (P "$($m.Enviadas)" 'areia') `
        (P '   ' ) (P "$([char]0x00DA)ltimo HTTP " 'ardosiaClara') (P $http $corHttp) `
        (P '   Tempo ' 'ardosiaClara') (P ('{0:00}:{1:00}' -f [Math]::Floor($tempo.TotalMinutes), $tempo.Seconds) 'areia') `
        (P "   Pr$([char]0x00F3)ximo envio em " 'ardosiaClara') (P $prox 'areia')))
    [void]$linhas.Add($vazia)

    # Últimos envios
    [void]$linhas.Add((Linha (P "  $([char]0x00DA)ltimos envios (hor$([char]0x00E1)rio local)" 'ardosiaClara')))
    $hist = @($m.Historico)
    for ($i = 0; $i -lt 5; $i++) {
        if ($i -lt $hist.Count) {
            $h = $hist[$hist.Count - 1 - $i]
            if ($h.Ok) {
                $eh = $script:Estilo[$h.Estado]
                [void]$linhas.Add((Linha (P "  $($h.Hora)   " 'areiaEscura') (P "HTTP $($h.Codigo)" 'laranja') (P '   ') `
                    (P "$($script:G[$eh.Simbolo]) $($eh.Nome)" 'areia') (P "   $($h.Texto)" 'ardosiaClara')))
            } else {
                [void]$linhas.Add((Linha (P "  $($h.Hora)   " 'areiaEscura') (P "$($script:G.erro) HTTP $($h.Codigo)" 'vermelho') (P "   $($h.Texto)" 'vermelho')))
            }
        } else { [void]$linhas.Add($vazia) }
    }
    [void]$linhas.Add($vazia)
    $modo = if ($script:Tela.Modo -eq 'ansi') { '24 bits' } else { '16 cores' }
    [void]$linhas.Add((Linha (P "  Q ou Ctrl+C: sair$($sep)fechar a janela tamb$([char]0x00E9)m para$($sep)log em demo\logs" 'ardosia') (P "   (tela $modo)" 'ardosia')))
    return , $linhas
}

function Compor-Fluxo($m, $caixa1, $caixa2, $caixa3, [int]$t1, [int]$t2, [datetime]$agora) {
    $p = $m.Pulso
    $fase = if ($p) { $p.Fase } else { 'parado' }
    $dt = if ($p -and $p.Inicio) { ($agora - $p.Inicio).TotalSeconds } else { 0 }
    $L = $script:G.linha; $S = $script:G.seta; $pu = $script:G.pulso

    # cor de cada trecho: ardósia apagado, laranja aceso, vermelho no erro
    $c1 = 'ardosia'; $c2 = 'ardosia'; $pos1 = -1; $pos2 = -1; $rotErro = $null
    $corApi = 'areia'; $corPainel = 'areia'; $corEsp = 'areia'
    switch ($fase) {
        'acordando' {
            $piscar = ([int]($dt * 2)) % 2 -eq 0
            $corApi = if ($piscar) { 'laranja' } else { 'ardosia' }
        }
        'ida' {
            # o pulso anda até perto da API e espera lá a resposta de verdade
            $pos1 = [int][Math]::Min($t1 - 2, [Math]::Floor(($dt / 0.6) * ($t1 - 1)))
            $corEsp = 'laranja'
        }
        'volta' {
            $c1 = 'laranja'; $corApi = 'laranja'
            $pos2 = [int][Math]::Floor(($dt / 0.6) * ($t2 - 1))
            if ($pos2 -ge $t2 - 1) { $pos2 = -1; $c2 = 'laranja'; $corPainel = 'laranja' }
        }
        'acesa' { $c1 = 'laranja'; $c2 = 'laranja'; $corApi = 'laranja'; $corPainel = 'laranja' }
        'erro' { $c1 = 'laranja'; $c2 = 'vermelho'; $corApi = 'vermelho'; $rotErro = " $($script:G.erro) $($p.Codigo) " }
    }

    $pedacos = @((P '  '), (P $caixa1 $corEsp), (P ' '))
    $pedacos += Trecho $t1 $c1 $pos1 $null
    $pedacos += @((P ' '), (P $caixa2 $corApi), (P ' '))
    $pedacos += Trecho $t2 $c2 $pos2 $rotErro
    $pedacos += @((P ' '), (P $caixa3 $corPainel))
    return , $pedacos
}

function Trecho([int]$n, [string]$cor, [int]$pos, $rotulo) {
    $L = $script:G.linha; $S = $script:G.seta
    if ($rotulo) {
        $a = [int][Math]::Floor(($n - 1 - $rotulo.Length) / 2); if ($a -lt 0) { $a = 0 }
        $b = [Math]::Max(0, $n - 1 - $a - $rotulo.Length)
        return @((P ($L * $a) $cor), (P $rotulo 'areia' 'vermelho'), (P ($L * $b) $cor), (P $S $cor))
    }
    if ($pos -lt 0 -or $pos -ge $n - 1) { return @((P (($L * ($n - 1)) + $S) $cor)) }
    return @((P ($L * $pos) 'laranja'), (P $script:G.pulso 'laranja'), (P (($L * ($n - 2 - $pos)) + $S) $cor))
}

# ---------------------------------------------------------------------------------------------
# Desenho
# ---------------------------------------------------------------------------------------------

function Desenhar-Tela($m) {
    if (-not $script:Tela.Ativa -or $script:Tela.Modo -eq 'texto') { return }
    try {
        $w = 80
        try { $w = [Console]::WindowWidth } catch { }
        $w = [Math]::Max(80, [Math]::Min(100, $w))
        if ($w -ne $script:Tela.Largura) { $script:Tela.Largura = $w; $script:Tela.Anteriores = @{}; Limpar-Tela }
        $linhas = Compor-Tela $m
        $script:Tela.Altura = $linhas.Count
        if ($script:Tela.Modo -eq 'ansi') { Desenhar-Ansi $linhas } else { Desenhar-Console $linhas }
    } catch {
        # A tela nunca derruba o envio: passa para texto simples e segue
        $script:Tela.Erro = $_.Exception.Message
        Encerrar-Tela "A tela animada falhou ($($script:Tela.Erro)). Seguindo em texto simples."
        $script:Tela.Modo = 'texto'
    }
}

function Limpar-Tela {
    if ($script:Tela.Modo -eq 'ansi') { [Console]::Write("$E[48;2;$($script:Rgb.fundo)m$E[2J$E[H") }
    else { try { [Console]::Clear() } catch { } }
}

function Desenhar-Ansi($linhas) {
    $W = $script:Tela.Largura
    $sb = New-Object System.Text.StringBuilder
    for ($i = 0; $i -lt $linhas.Count; $i++) {
        $chave = New-Object System.Text.StringBuilder
        $usado = 0
        $conteudo = New-Object System.Text.StringBuilder
        foreach ($pd in $linhas[$i]) {
            $txt = [string]$pd.T
            if ($usado + $txt.Length -gt $W) { $txt = $txt.Substring(0, [Math]::Max(0, $W - $usado)) }
            if ($txt.Length -eq 0) { continue }
            [void]$conteudo.Append("$E[38;2;$($script:Rgb[$pd.C])m$E[48;2;$($script:Rgb[$pd.F])m").Append($txt)
            $usado += $txt.Length
        }
        if ($usado -lt $W) { [void]$conteudo.Append("$E[48;2;$($script:Rgb.fundo)m").Append(' ' * ($W - $usado)) }
        $texto = $conteudo.ToString()
        if ($script:Tela.Anteriores[$i] -ne $texto) {
            [void]$sb.Append("$E[$($i + 1);1H").Append($texto)
            $script:Tela.Anteriores[$i] = $texto
        }
    }
    if ($sb.Length -gt 0) { [Console]::Write($sb.ToString() + "$E[$($linhas.Count + 1);1H") }
}

function Desenhar-Console($linhas) {
    $W = $script:Tela.Largura
    for ($i = 0; $i -lt $linhas.Count; $i++) {
        if ($i -ge [Console]::BufferHeight) { break }
        $assin = ($linhas[$i] | ForEach-Object { "$($_.T)|$($_.C)|$($_.F)" }) -join '~'
        if ($script:Tela.Anteriores[$i] -eq $assin) { continue }
        $script:Tela.Anteriores[$i] = $assin
        [Console]::SetCursorPosition(0, $i)
        $usado = 0
        foreach ($pd in $linhas[$i]) {
            $txt = [string]$pd.T
            if ($usado + $txt.Length -gt $W - 1) { $txt = $txt.Substring(0, [Math]::Max(0, $W - 1 - $usado)) }
            if ($txt.Length -eq 0) { continue }
            [Console]::ForegroundColor = $script:CorConsole[$pd.C]
            [Console]::BackgroundColor = $script:CorConsole[$pd.F]
            [Console]::Write($txt)
            $usado += $txt.Length
        }
        [Console]::BackgroundColor = 'Black'
        if ($usado -lt $W - 1) { [Console]::Write(' ' * ($W - 1 - $usado)) }
    }
}

# Modo texto: uma linha por acontecimento, com horário
function Escrever-Texto([string]$Texto, [string]$Cor = 'areia') {
    if ($script:Tela.Modo -ne 'texto') { return }
    $c = $script:CorConsole[$Cor]; if (-not $c) { $c = 'Gray' }
    try { Write-Host ("[{0:HH:mm:ss}] {1}" -f (Get-Date), $Texto) -ForegroundColor $c } catch { Write-Output $Texto }
}
