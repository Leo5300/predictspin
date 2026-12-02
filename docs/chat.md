# Chat de consulta (painel, app e Telegram)

Um chat para consultar a máquina sem sair do sistema: o operador pergunta no painel, no app ou no Telegram e
recebe o estado, os alarmes em aberto e as ordens de serviço. **Só lê.** Não decide nada, não executa ação (não
reconhece alarme, não suprime, não assume nem conclui OS) e não é um modelo de linguagem: cada resposta vem dos
mesmos serviços que as telas já usam, e um texto que não é comando recebe "Não entendi" e a lista de comandos.

**Situação (02/12/2026):** painel e app rodam contra a API local com dado simulado. O app foi visto no navegador
(Expo web), **não no celular**. O Telegram continua com o texto de antes (ver [`chatbot.md`](chatbot.md)); nunca
falou com o Telegram de verdade.

## Desenho: um núcleo e três entregas

```
        texto digitado
              │
   ┌──────────┼───────────────┐
   │ Telegram │ painel (JWT)  │ app (JWT)
   │ webhook  │ POST /chat/   │ POST /chat/
   │          │   mensagens   │   mensagens
   └────┬─────┴───────┬───────┴───────┘
        ▼             ▼
   NucleoChat.responder(texto, canal)        pacote chat
        │   consulta os serviços que já existem
        │   (máquina, última janela, avaliação, alertas, OS)
        ▼
   RespostaChat { comando, blocos[], gerado_em, ha_dado_simulado }
        │
   ┌────┴──────────────┬───────────────────┐
   ▼                   ▼                   ▼
 TextoTelegram     BlocosDoChat (painel) BlocosDoChat (app)
 (texto puro)      componentes de        componentes nativos
                   instrumento           (mesmos tokens)
```

O núcleo (`api/.../chat/NucleoChat.java`) devolve **blocos**, não texto. A forma e a cor são decididas por quem
desenha; o estado vai sempre em texto **e** em código. O núcleo não recalcula regra de alarme nem consulta o banco:
chama `MaquinaService`, `ConsultaTelemetriaService`, `AvaliacaoService`, `AlertaService` e `OrdemServicoService`.

## Comandos

| Comando | O que responde |
|---|---|
| `/estado [código]` | máquina, rotação e marcha, pontos A, B e C com estado, RMS e z, e há quanto tempo o dado chegou. Sem código, a primeira máquina |
| `/alarmes` | alarmes em aberto (não reconhecidos, reconhecidos, normalizados sem reconhecimento e suprimidos), no máximo 10, prioridade alta primeiro |
| `/os` | OS abertas e em andamento, no máximo 10, abertas primeiro |
| `/ajuda` | o que o chat faz e a lista de comandos |

- **Painel e app:** a barra é opcional e maiúscula e acento não diferenciam (`estado`, `ESTADO`, `/Estado`).
- **Telegram:** a regra de antes não mudou (a barra é obrigatória e o acento conta), porque o texto que o Telegram
  recebe não pode mudar.
- Qualquer outra coisa (inclusive `/reconhecer 1`, `/assumir 1`, `/concluir 1`) não é comando: "Não entendi. Mande
  /ajuda." Não existe comando de ação.
- **Fonte do dado:** a mesma regra do Telegram: o dado real; só quando a máquina não tem nenhuma janela real é que
  entra o simulado, sempre marcado (`simulado = true`, selo SIM).
- **Dado velho:** a última janela chegou há mais de 15 s (4 s no modo rápido): a resposta é só "sem dados há 3 min",
  sem nenhum valor. **Sem referência:** o ponto vem com o motivo (SEM REFERÊNCIA, CALIBRAÇÃO DIFERENTE...). Os dois
  vêm sinalizados pela API, não inferidos pela tela.

## Rota

`POST /api/v1/chat/mensagens`, autenticada pelo mesmo JWT do painel e do app.

```json
{ "texto": "/estado" }
```

```json
{
  "comando": "estado",
  "gerado_em": "2026-12-02T16:10:05Z",
  "ha_dado_simulado": true,
  "blocos": [ { "tipo": "titulo_maquina", "maquina": "TORNO-01", "simulado": true,
                "estado": { "texto": "NORMAL", "codigo": "normal" }, "...": null } ]
}
```

`comando` é `estado`, `alarmes`, `os`, `ajuda` ou `null` (não entendeu). Cada bloco leva só os campos do seu tipo:

| `tipo` | Campos usados |
|---|---|
| `titulo` | `texto` ("Alarmes em aberto: 3") |
| `titulo_maquina` | `maquina`, `estado`, `simulado`, `hora_do_dado`, `ha_segundos` |
| `rotacao` | `texto`, `rotacao_rpm`, `marcha_rpm` |
| `ponto` | `ponto`, `estado`, `rms_g`, `z_max` (nulo sem referência), `simulado` |
| `idade` | `texto` ("há 3 s"), `ha_segundos`, `hora_do_dado` |
| `alarme` | `id`, `maquina`, `ponto`, `nivel` (ALARME, ATENÇÃO ou SENSOR), `estado` (ISA-18.2), `motivo`, `ha_segundos`, `hora_do_dado`, `simulado` |
| `os` | `id`, `numero`, `maquina`, `ponto`, `estado`, `motivo` (começo da ação recomendada), `ha_segundos`, `simulado` |
| `comando` | `rotulo`, `texto` |
| `aviso` | `texto` ("Mostrando 10 de 14.") |
| `texto` | `texto` ("Nenhum alarme em aberto.") |

Códigos de estado: ponto e máquina `normal`, `atencao`, `alarme`, `sensor`, `sem_referencia`,
`sem_referencia_completa`, `calibracao_diferente`, `nao_avaliavel`, `sem_avaliacao`, `sem_leitura`, `sem_dados`;
alerta `ativo_nao_reconhecido`, `ativo_reconhecido`, `normalizado_nao_reconhecido`, `encerrado`, `suprimido`;
OS `aberta`, `em_andamento`, `concluida`, `cancelada`. Quem desenha mostra todo texto do servidor **como texto**,
nunca como marcação.

| Resposta | Quando |
|---|---|
| 200 | resposta em blocos |
| 400 | texto vazio ou maior que `ps.chat.texto-max` (`ErroResposta`) |
| 401 | sem token ou token inválido |
| 429 | mais de `ps.chat.mensagens` mensagens do mesmo usuário em `ps.chat.janela-s` segundos; `Retry-After` diz quanto esperar |

## Permissões

A API não distingue papel nas rotas de leitura: máquina, janelas, alertas e OS são de qualquer usuário autenticado
(`SegurancaConfig`, `/api/v1/**` → `authenticated()`), e o painel e o app não escondem nenhuma dessas informações de
nenhum papel (só coleta, catálogos, usuários e as ações de suprimir, assumir e concluir têm restrição). Por isso
**ADMIN, TECNICO e OPERADOR consultam os quatro comandos**, e o teste de integração confere os três papéis. Se um
dia uma informação passar a ser restrita nas telas, o chat tem de seguir: a restrição entra no núcleo.

## Limites (PROPOSTA)

Em `application.yml`, prefixo `ps.chat`, e na rota `GET /api/v1/alarmes/limites` (campo `chat`). Nem o painel nem o
app escrevem esses números: o campo de texto usa `texto_max` da API.

| Chave | Padrão | Uso |
|---|---|---|
| `ps.chat.texto-max` | 200 | caracteres por mensagem |
| `ps.chat.mensagens` | 20 | mensagens por usuário dentro da janela |
| `ps.chat.janela-s` | 60 | tamanho da janela, em segundos |

São escolhas para o uso previsto (no máximo 4 pessoas), não medição. O contador de mensagens fica na memória da API
e zera quando ela reinicia.

## Segurança e privacidade

- **Só lê:** nenhuma rota do chat grava no banco. Não há histórico no servidor.
- **O texto digitado não vai para o log.** Só o comando reconhecido (`Chat: comando=estado`); um teste captura o
  log inteiro em TRACE e confere.
- **Histórico só na memória:** no painel, da aba (some ao recarregar); no app, do processo (some ao fechar). Troca de
  usuário limpa a conversa.
- O webhook do Telegram, as variáveis e a autorização por `CHATBOT_CHATS` não mudaram. Sem `TELEGRAM_BOT_TOKEN` a API
  sobe normal e o chat do painel e do app funciona do mesmo jeito.

## Onde fica

| Parte | Arquivos |
|---|---|
| Núcleo | `api/src/main/java/br/senai/predictspin/chat/` (`NucleoChat`, `TextosChat`, `IdadeDoDado`, `LimitadorChat`, `ChatController`, `dto/`) |
| Telegram | `api/.../chatbot/TextoTelegram.java` (blocos → texto) e `ComandosChatbot.java` |
| Painel | `painel/src/telas/chat/`, `painel/src/componentes/chat/`, `painel/src/estado/conversaChat.ts`, menu "Chat" e "Abrir chat" na paleta (Ctrl+K) |
| App | `mobile/src/telas/TelaChat.tsx`, `mobile/src/componentes/BlocosDoChat.tsx`, entrada por um botão "Chat" na tela da máquina |

## Como rodar

```powershell
docker compose up -d --build            # API e banco; o dado simulado: python analise/simulador.py continuo --rotacao 1120
cd painel; npm run dev                   # painel: menu Chat
cd mobile; npx expo start                # app: tela da máquina → Chat
```

Teste manual pela API: entre em `POST /api/v1/auth/login`, e mande `{"texto":"/estado"}` para
`POST /api/v1/chat/mensagens` com o token (Swagger em `/swagger-ui`).

## Testes

- API: `TextoDoTelegramRegressaoTest` (o texto do Telegram em cada comando e situação, gravado contra o código de
  antes do núcleo), `ChatIntegracaoTest` (rota, três papéis, 400, 401, blocos de cada situação, texto fora do log) e
  `ChatLimiteIntegracaoTest` (429 com `Retry-After`, por usuário), além dos testes do chat do Telegram, que passam
  como antes.
- Painel: Vitest da tela (enviar, atalho, erro de rede, 429, 401, limpar, marcação não vira HTML) e Playwright com
  axe nos dois temas, no computador e no celular (`e2e/chat.spec.ts`).
- App: Jest das regras (`dominio/chat.test.ts`) e da tela (`telas/chat.test.tsx`); `scripts/fumaca.mjs` pergunta
  `/estado` e `/alarmes` pelo cliente gerado.

## Medição de tempo (02/12/2026, local, dado simulado)

Tempo da rota `POST /api/v1/chat/mensagens` visto pelo cliente, no notebook do projeto (API e PostgreSQL em
contêineres do compose local, simulador em modo severo rodando, 6 alertas e 3 OS abertos na API). 30 chamadas
seguidas por comando, uma a cada 3,1 s (para ficar abaixo do limite de 20 mensagens por minuto). p95 = o 29º valor
de 30, então ele é, na prática, quase o pior caso; a primeira chamada de cada comando entra na conta.

| Comando | p50 | p95 | mínimo | máximo | blocos |
|---|---|---|---|---|---|
| `/estado` | 50,0 ms | 129,6 ms | 28,3 ms | 266,8 ms | 6 |
| `/alarmes` | 41,1 ms | 251,1 ms | 21,2 ms | 272,7 ms | 7 |
| `/os` | 25,1 ms | 59,3 ms | 11,5 ms | 72,9 ms | 4 |
| `/ajuda` | 29,4 ms | 97,5 ms | 11,0 ms | 263,2 ms | 5 |

É medição **local, com dado simulado e uma única pessoa**; não vale para o Render nem para carga (o uso previsto é de
no máximo 4 pessoas e não houve teste de carga). Script e saída bruta ficam fora do repositório.

## Limitações

- **Não testado no celular:** toque leve ao chegar a resposta (`expo-haptics`), `KeyboardAvoidingView` com o teclado
  de verdade, fonte do sistema a 130 % e leitor de tela. O roteiro está em [`chat-teste-celular.md`](chat-teste-celular.md).
- O chat mostra o dado real, e só na falta dele o simulado: não há como pedir "só simulado" pelo chat (as telas têm
  a chave Real/Simulado; o chat segue a regra do Telegram).
- Um alarme aberto pelo chat no app abre o detalhe na aba Alarmes: o botão voltar leva à lista de alarmes, não à
  conversa.
- O limite de mensagens está na memória de uma única instância da API.
