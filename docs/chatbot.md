# Chat do Telegram

Um chat para consultar a máquina e receber os avisos de alarme sem abrir o painel nem o app. Fica dentro da API
(pacote `br.senai.predictspin.chatbot`) e usa os mesmos serviços das rotas: nenhuma regra de alarme é recalculada
nele. **Só lê**: não reconhece alarme, não assume nem conclui OS.

**Desde 02/12/2026 o que responder vem do núcleo do chat** (pacote `br.senai.predictspin.chat`, [`chat.md`](chat.md)),
que o painel e o app também usam. O adaptador do Telegram (`TextoTelegram`) só converte os blocos do núcleo em texto,
e o texto que o Telegram recebe é o mesmo de antes: `TextoDoTelegramRegressaoTest` o trava em cada comando e situação.
Rota, variáveis e autorização por `CHATBOT_CHATS` não mudaram.

**Situação (01/12/2026):** testado só com um servidor HTTP falso no lugar do Telegram. **Nunca falou com o Telegram
de verdade e nunca rodou no Render.** Desligado por padrão.

## Como funciona

- **Entrada por webhook** (`POST /api/v1/chatbot/telegram`), não por polling. O POST do Telegram é tráfego de
  entrada, que é o que acorda o serviço gratuito do Render.
- **Segurança própria:** o cabeçalho `X-Telegram-Bot-Api-Secret-Token` é comparado em tempo constante com
  `TELEGRAM_WEBHOOK_SEGREDO`. Sem o cabeçalho certo: 401 e nada é processado. Um token de usuário (JWT) não abre o
  webhook, e o segredo do webhook não abre nenhuma outra rota.
- **200 na hora:** a resposta ao chat é montada e enviada depois, numa thread própria.
- **Repetição:** o Telegram reenvia quando não recebe 2xx. Os últimos 1000 `update_id` ficam na memória e o
  repetido é ignorado.
- **Só mensagem de texto.** Foto, figurinha, mensagem editada e o resto são ignorados.
- **Quem pode perguntar:** só os chats de `CHATBOT_CHATS`. Os outros recebem "Este chat não está autorizado.", sem
  nenhum dado, e o `chat_id` vai para o log em INFO, para ser cadastrado.
- **Dados do usuário:** só o `chat_id` é lido. Nome, usuário e telefone são descartados na leitura e o texto não é
  registrado. O banco não guarda `chat_id`: só quantos chats receberam cada aviso.
- **Token:** a API do Telegram leva o token na URL. A URL, o pedido e a mensagem das exceções nunca vão para o log;
  só o código HTTP ou o nome da classe da exceção (há teste com o log inteiro capturado, no nível mais detalhado).
- **Sem token, o módulo não sobe:** não há cliente HTTP nem envio, o webhook responde 401 e o resto da API funciona
  igual.

## Comandos

| Comando | O que responde |
|---|---|
| `/start`, `/ajuda` | o que o bot faz e a lista de comandos |
| `/estado [código]` | estado da máquina, rotação e marcha, pontos A, B e C com estado e RMS, e há quanto tempo o dado chegou. Sem código, a primeira máquina (por código) |
| `/alarmes` | alarmes em aberto (não reconhecidos, reconhecidos, normalizados sem reconhecimento e suprimidos), no máximo 10, prioridade alta primeiro e, dentro dela, o mais novo primeiro |
| `/os` | OS abertas e em andamento, no máximo 10 (abertas primeiro), com número, máquina, ponto, status e o começo da ação recomendada |
| outro texto | "Não entendi. Mande /ajuda." |

Exemplo do formato de `/estado`, com os valores sintéticos dos testes (não é medição):

```
SIMULADO · TORNO-01 · NORMAL
Rotação 1120 rpm · marcha 1120 rpm
A: NORMAL · RMS 0,140 g
B: NORMAL · RMS 0,200 g
C: NORMAL · RMS 0,060 g
há 0 s
```

- **Fonte:** o dado real. Só quando a máquina não tem **nenhuma** janela real é que aparece a simulada, com
  `SIMULADO · ` na frente. Havendo qualquer janela real, mesmo antiga, a resposta é sobre ela (e então "sem dados
  há ...").
- **Dado velho:** a mesma regra do app (`mobile/src/dominio/idade.ts`). Se a última janela **chegou à API** há mais
  de 15 s (4 s com o modo rápido ativo e a última janela rápida), a resposta é só "TORNO-01 · sem dados há 3 min",
  sem nenhum valor.
- **Ponto sem estado:** aparece o motivo (SEM REFERÊNCIA, CALIBRAÇÃO DIFERENTE, NÃO AVALIÁVEL...).
- **Sensor com problema:** como no app, o ponto com alerta de instrumento ativo aparece como "PROBLEMA NO SENSOR",
  e não como NORMAL.
- Todo item de dado simulado, em qualquer comando, começa com `SIMULADO · `.

## Avisos automáticos

O critério é o mesmo do push do app, num só lugar do código (`alerta/CriterioDeAviso`):

| Acontecimento | Aviso (com `SIMULADO · ` antes, se o dado é simulado) |
|---|---|
| Alerta de máquina **entra em ALARME** (abre já em alarme, ou abre em atenção e piora) | `ALARME · TORNO-01 · ponto A`, componente provável e primeira parte da explicação |
| OS aberta | `OS ABERTA · TORNO-01 · ponto A`, número e componente |
| Alerta de instrumento | `SENSOR · TORNO-01 · ponto C`, "Problema no sensor, não na máquina" e o motivo |

Não avisam: ATENÇÃO, normalização, reconhecimento, supressão, alerta suprimido e tudo o que nasce em ensaio de
condição.

- Vai para **todos os chats autorizados** (o chat não tem papel, como o usuário do app tem).
- **Um aviso por ocorrência** (restrição única em `chatbot_envio`) e no máximo um por ponto e tipo a cada
  `ps.chatbot.intervalo-min` (15 min), contra o alarme que normaliza e reabre em ciclo.
- A OS aberta depois de um alarme gera outro aviso, de propósito, como no push.
- **Dado simulado também avisa** (`ps.chatbot.avisar-simulado`, padrão `true`, para a demonstração). Para avisar só
  do dado real, defina a variável de ambiente `PS_CHATBOT_AVISARSIMULADO=false`.
- **Nunca atrasa nem derruba a avaliação:** o ouvinte roda depois do commit e só põe o aviso na fila de uma thread
  própria (200 vagas; cheia, descarta e conta). Cada chamada ao Telegram espera até 5 s, com no máximo uma nova
  tentativa (rede, 429 ou 5xx).
- A tabela `chatbot_envio` (migração `V12`) é separada da `push_envio`: um canal não consome o aviso do outro.

## Variáveis

| Variável | Uso |
|---|---|
| `PS_CHATBOT_HABILITADO` | `true` liga (`ps.chatbot.habilitado`); vazio ou ausente, desligado |
| `TELEGRAM_BOT_TOKEN` | token do bot; **segredo** |
| `TELEGRAM_WEBHOOK_SEGREDO` | o mesmo `secret_token` do `setWebhook`: 1 a 256 caracteres entre letras, números, `_` e `-`; **segredo** |
| `CHATBOT_CHATS` | `chat_id` autorizados, separados por vírgula (o de grupo é negativo) |

Nenhum valor vai para o repositório: no `.env.example` ficam vazias e no `render.yaml` com `sync: false`.

## Colocar no ar (passos manuais)

Antes: o commit do chat precisa estar publicado no Render, o que aplica a migração `V12`.

1. **Criar o bot.** No Telegram, abra o **@BotFather**, mande `/newbot`, escolha o nome e o nome de usuário
   (termina em `bot`). Ele devolve o token. Guarde num gerenciador de senhas; não cole em conversa, documento nem
   commit.
2. **Gerar o segredo do webhook** no notebook:

   ```powershell
   python -c "import secrets; print(secrets.token_hex(32))"
   ```

3. **Definir as variáveis** no Render, em `predictspin-api` → *Environment*: `PS_CHATBOT_HABILITADO` = `true`,
   `TELEGRAM_BOT_TOKEN` e `TELEGRAM_WEBHOOK_SEGREDO`. Deixe `CHATBOT_CHATS` vazia por enquanto. Salve e espere a
   API reiniciar (`/actuator/health` com `UP`).
4. **Registrar o webhook** (`setWebhook`), no PowerShell. O token e o segredo são pedidos sem aparecer na tela e
   não ficam no histórico de comandos; troque só o endereço da API:

   ```powershell
   function Read-Segredo($pergunta) {
     $s = Read-Host $pergunta -AsSecureString
     [Runtime.InteropServices.Marshal]::PtrToStringBSTR([Runtime.InteropServices.Marshal]::SecureStringToBSTR($s))
   }
   $token = Read-Segredo "Token do bot"
   $segredo = Read-Segredo "Segredo do webhook"
   $api = "https://SUA-API.onrender.com"
   $corpo = @{ url = "$api/api/v1/chatbot/telegram"; secret_token = $segredo
               allowed_updates = @("message"); drop_pending_updates = $true } | ConvertTo-Json
   Invoke-RestMethod -Method Post -Uri "https://api.telegram.org/bot$token/setWebhook" `
     -ContentType "application/json" -Body $corpo
   ```

   A resposta traz `ok: True`. Para conferir depois, com o mesmo `$token`:
   `Invoke-RestMethod "https://api.telegram.org/bot$token/getWebhookInfo"` mostra o endereço registrado, quantas
   mensagens esperam e o último erro. Ao terminar, feche a janela do PowerShell.
5. **Mandar `/start`** para o bot (no Telegram, procure o nome de usuário do bot). A resposta esperada é "Este chat
   não está autorizado.".
6. **Pegar o `chat_id` no log** do Render (*Logs*): procure `Chatbot: mensagem de chat não autorizado, chat_id=`.
   Confira pelo horário que foi a sua mensagem, porque qualquer pessoa que ache o bot aparece ali do mesmo jeito.
7. **Cadastrar:** ponha o número em `CHATBOT_CHATS` (vários separados por vírgula), salve e deixe a API reiniciar.
8. **Conferir:** mande `/ajuda` e `/estado`. Para um grupo, adicione o bot, mande `/start` no grupo e repita os
   passos 6 e 7 com o número negativo.

## Desligar

1. No Render, defina `PS_CHATBOT_HABILITADO` = `false` (ou apague `TELEGRAM_BOT_TOKEN`) e reinicie. O webhook passa
   a responder 401 e nada é enviado.
2. Remova o webhook, para o Telegram parar de chamar a API:
   `Invoke-RestMethod -Method Post "https://api.telegram.org/bot$token/deleteWebhook"`.
3. Se o token pode ter vazado, no @BotFather use `/revoke` (o token antigo deixa de valer) e, se for continuar,
   troque também o segredo do webhook e repita o `setWebhook`.

Para tirar só uma pessoa, remova o `chat_id` dela de `CHATBOT_CHATS` e reinicie.

## Diagnóstico

`GET /api/v1/chatbot/diagnostico` (só ADMIN): habilitado, ativo, se há segredo do webhook, quantos chats
autorizados, se avisa dado simulado, intervalo, quando chegou o último update, updates recebidos e repetidos, envios
ok e com falha (respostas e avisos), avisos segurados pelo intervalo e itens descartados por fila cheia. Não devolve
o token, o segredo nem nenhum `chat_id`. Os contadores zeram quando a API reinicia.

| Sintoma | Onde olhar |
|---|---|
| O bot não responde nada | `ativo` no diagnóstico (falta habilitar ou falta o token); `getWebhookInfo` (endereço errado ou último erro) |
| `getWebhookInfo` mostra 401 | o segredo do `setWebhook` não é o de `TELEGRAM_WEBHOOK_SEGREDO`, ou o chat está desligado |
| `ultimo_update_em` muda, mas nada chega | `envios_falha`; no log, `o Telegram respondeu 401` indica token errado |
| "Este chat não está autorizado." | o `chat_id` não está em `CHATBOT_CHATS`, ou a API não reiniciou depois da mudança |
| A primeira resposta demora | o serviço gratuito estava dormindo (o tempo até acordar não foi medido com o chat) |
| Não chega aviso | `chats_autorizados` maior que zero; o mesmo ponto e tipo teve aviso há menos de 15 min; o alerta não entrou em ALARME |

## Testes

`api/src/test/java/br/senai/predictspin/chatbot/`, sempre com um servidor HTTP falso (nenhum teste chama o
Telegram): segurança do webhook (sem cabeçalho, segredo errado e certo, JWT, outro método), chat não autorizado,
`update_id` repetido, o que não é texto, cada comando sem dado, com dado real, simulado e velho, limites e ordem das
listas, critérios de aviso, abertura em atenção que depois piora, intervalo, simulado desligado, Telegram com erro e
fora do ar sem afetar a avaliação, token fora do log e diagnóstico.

## Limitações

- Não testado com o Telegram de verdade nem no Render; a memória que o módulo usa lá não foi medida.
- A fila e a lista de `update_id` ficam em memória: num reinício, respostas e avisos pendentes se perdem.
- Aviso que falhou em todos os chats não é reenviado: fica gravado como `falhou` e conta para o intervalo, como no
  push. Se falhou só em parte dos chats, fica `enviado`.
- Num 429 a nova tentativa é imediata; o `retry_after` do Telegram não é lido.
- Quem achar o bot recebe a resposta fixa a cada mensagem; não há limite por chat.
- Quem estiver num grupo autorizado vê tudo o que o bot responde ali.
- Não há como reconhecer, assumir ou concluir pelo chat: isso exigiria ligar cada chat a um usuário.
