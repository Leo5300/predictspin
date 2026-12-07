PREDICTSPIN - DEMONSTRAÇÃO POR ATALHOS (DADOS SIMULADOS)
=======================================================

Tudo o que estes atalhos enviam é DADO SIMULADO do dispositivo ps-sim-01. Não é medição do torno.
Prova o encadeamento (envio -> API -> referência -> alerta -> OS -> painel), não a detecção real.


1. PREPARAR (uma vez)
---------------------
- Leve a pasta demo inteira. Precisa de Windows 10 ou 11 e internet; não precisa instalar nada.
- Na pasta, o arquivo demo.env tem de existir (modelo em demo.env.example):
    PS_URL                 endereço da API, sem /api no fim
    DISPOSITIVO_SIM_CHAVE  chave do ps-sim-01
    DEMO_ATRASO_S, DEMO_SAIDA_S, DEMO_OS_S   tempos da regra em vigor na API (só para a tela prever)
    ADMIN_EMAIL, ADMIN_SENHA                 só para o "5 ZERAR TUDO": login de um ADMIN da API
  O demo.env tem a chave e a senha do ADMIN: trate-o como senha. Ele não vai para o Git.
- Os valores dos JSON foram calculados para a referência simulada da produção (versão 1, 1120 rpm).
  Se alguém recalcular a referência simulada, rode "python demo/gerar_json.py" e ensaie de novo.


2. NO DIA (10 minutos antes)
----------------------------
- Dê duplo clique em "1 NORMAL". A API gratuita dorme: hoje ela levou 183 s e 185 s para acordar.
  A janela mostra "Acordando a API... N s" e começa a enviar sozinha. Deixe rodando.
- No painel (ou no app): entre, troque a fonte para SIMULADO (o padrão é Real) e abra a máquina TORNO-01.
  Use UMA aba só e não recarregue a página várias vezes.
- Depois do último ensaio, rode "5 ZERAR TUDO" (item 5): sem isso, uma OS do ensaio que ficou aberta
  impede a OS da apresentação de abrir. Depois dele, abra o "1 NORMAL".


3. ORDEM SUGERIDA NA APRESENTAÇÃO
---------------------------------
Abra um atalho de cada vez. Abrir outro faz o anterior parar e fechar sozinho (em até 1 s).

  1 NORMAL            A, B e C no típico. Fica NORMAL.
  2 ATENCAO           ponto A acima do típico (z de 3,2 a 3,9). A vira ATENÇÃO.
  3 ALARME            A muito acima (z de 6,3 a 7,2) e B acima (z de 3,5 a 4,5). A vira ALARME, B ATENÇÃO,
                      e a OS abre sozinha depois do alarme contínuo.
  4 VOLTAR AO NORMAL  manda janelas normais até o painel voltar a NORMAL (histerese), avisa e para de enviar.
  5 ZERAR TUDO        NÃO é para a apresentação: apaga o dado simulado (item 5).

Uma janela a cada 5 s. Quanto demora (medido em 07/12/2026 na API local com a mesma referência e os mesmos
tempos da produção; o tempo é contado do 1º envio do atalho e a tela mostra a contagem):

                               Produção hoje (10 s / 10 s / 20 s)   Padrão da API (15 s / 15 s / 120 s)
  NORMAL -> ATENÇÃO            5 s (2ª janela)                      10 s (3ª janela)
  NORMAL ou ATENÇÃO -> ALARME  5 s (2ª janela)                      10 s (3ª janela)
  OS automática no ALARME      20 s (5ª janela)                     cerca de 125 s (26ª janela; medido 126,6 s)
  ALARME -> ATENÇÃO            5 s (2ª janela)                      10 s (3ª janela)
  qualquer -> NORMAL (1 ou 4)  5 s (2ª janela)                      10 s (3ª janela)
Os tempos são do estado na API (consultada a cada 1 s: apareceu de 0,2 a 1,2 s depois do envio da janela);
o painel recebe pelo fluxo ao vivo, e o tempo de desenho dele não foi cronometrado. Os tempos em vigor saem de GET /api/v1/alarmes/limites; em 07/12
a produção estava com 10, 10 e 20 (variáveis da apresentação no Render). Se elas forem tiradas, ajuste
DEMO_ATRASO_S, DEMO_SAIDA_S e DEMO_OS_S no demo.env para 15, 15 e 120.

Atenção: deixar a ATENÇÃO rodando por cerca de 18 min também abre OS (pela severidade acumulada, 600 z·s).

Para sair: Q, Ctrl+C ou fechar a janela. Se o computador bloquear a tela, o atalho CONTINUA enviando
até a janela ser fechada.


4. SE ALGO FALHAR
-----------------
- "Falta o arquivo demo\demo.env" ou "PS_URL está vazio": crie ou preencha o demo.env (item 1).
- "Acordando a API..." por mais de 4 min: abra a URL /actuator/health no navegador; se não abrir, o Render
  está fora. A janela segue tentando sozinha.
- "Sem conexão com a API": sem internet ou PS_URL errado. A janela segue tentando.
- "HTTP 401 - chave recusada": DISPOSITIVO_SIM_CHAVE errada no demo.env.
- "HTTP 404": PS_URL com caminho a mais (deixe só https://...onrender.com).
- "HTTP 5xx" ou "429": servidor reiniciando ou ocupado. A janela segue tentando a cada 5 s.
- O painel não muda: fonte em SIMULADO? máquina TORNO-01? Feche as outras abas do painel e recarregue
  uma vez. O que a janela mostra é o envio e a previsão; quem confirma o estado é o painel.
- A janela abre e fecha na hora: abra o PowerShell na pasta e rode
    powershell -NoProfile -ExecutionPolicy Bypass -File .\demo.ps1 -Estado normal
  para ler o erro. Se aparecer "Pressione qualquer tecla", foi o PowerShell que falhou antes do script.
- Os símbolos viraram letras (o ^ !): é o console antigo sem a fonte com os símbolos. Funciona igual.
  Para forçar, use DEMO_TELA=unicode, ascii ou texto no demo.env.
- O registro de cada envio (horário, estado, HTTP) fica em demo\logs\.


5. ZERAR TUDO (antes da apresentação ou depois do ensaio)
---------------------------------------------------------
Duplo clique em "5 ZERAR TUDO". Ele:
- faz parar o atalho que estiver enviando;
- espera a API acordar e entra com ADMIN_EMAIL e ADMIN_SENHA do demo.env;
- mostra quanto vai sair e conta 5 s: aperte Q nesse tempo para CANCELAR (nada é apagado);
- apaga, de uma vez, tudo o que é SIMULADO: janelas (com leituras, avaliações e inferências), ensaios,
  alertas, ordens de serviço, estado dos pontos e severidade acumulada.
Nunca apaga: usuários, dado real, máquinas, dispositivos, catálogos, a referência e os modelos de IA.
Não se desfaz.

Depois de zerar:
- Recarregue o painel e o app (F5). O próximo atalho começa do zero, com o ponto em NORMAL.
- NÃO clique em "Recalcular referência" com a fonte SIMULADO: as janelas simuladas que formaram a
  referência foram apagadas, e o recálculo grava uma versão nova SEM células, que passa a valer; aí todo
  ponto fica SEM REFERÊNCIA e nada vira atenção ou alarme. A referência atual continua valendo enquanto
  ninguém recalcular; os JSON da demo foram calculados para ela.

Enquanto a versão nova da API (rota /api/v1/simulados) não estiver publicada no Render, o atalho avisa
e usa a zeragem da demonstração que já está lá (/api/v1/demo/zerar): apaga alertas, OS, estado e
severidade simulados, mas as janelas e os ensaios simulados antigos ficam no histórico.

Erros do ZERAR:
- "E-mail ou senha do ADMIN recusados (401)": confira ADMIN_EMAIL e ADMIN_SENHA no demo.env.
- "Muitas tentativas de login (429)": espere alguns minutos.
- "Nem a limpeza completa nem a zeragem da demonstração estão disponíveis": a API é antiga e está sem
  PS_DEMO_HABILITADO. Feche as OS à mão: conclua como CONFIRMADA com condição encontrada "outra" (não
  use "rejeitada": ela põe as janelas do alarme no treino simulado como se fossem normais).
