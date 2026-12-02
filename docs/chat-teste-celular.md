# Chat no app: o que só o celular prova

O Chat do app foi visto no navegador (Expo web, `react-native-web`) com dado simulado e os testes automáticos passam,
mas o que depende do aparelho **não foi testado no celular**. Faça no iPhone (Expo Go) com a API e o simulador
rodando; preencha a última coluna e, se der, tire os prints.

Antes: `docker compose up -d --build`, `python analise/simulador.py continuo --rotacao 1120` e o app apontando para o IP
do notebook (`EXPO_PUBLIC_API_URL`). Entre com um usuário qualquer e, em **Conta**, escolha a fonte **Simulado**.

| # | Faça | Esperado | Se não acontecer | Resultado |
|---|---|---|---|---|
| 1 | Aba **Máquina**: toque em **Chat** no topo | abre a tela Chat, com "só consulta, não executa nenhuma ação" e a conversa vazia | o botão não aparece: confira se a tela da máquina abriu direto (uma só máquina) | |
| 2 | Toque em **/estado** | aparece "Consultando…", depois a máquina com SIM, rotação e os pontos A, B e C com estado e régua; **um toque leve** (haptics) ao chegar | sem toque: confira se o aparelho permite vibração; sem resposta: confira o Wi-Fi e a barra de conexão | |
| 3 | Toque em **/alarmes**, **/os** e **/ajuda** | cada resposta embaixo da anterior; a conversa rola até a última | a lista não rola até o fim: anote o aparelho | |
| 4 | Toque no campo de texto | o teclado sobe **sem cobrir** o campo, os atalhos nem a última resposta | campo escondido atrás do teclado: anote o modelo e a versão do iOS | |
| 5 | Escreva `estado` (sem barra) e toque em **Enviar** ou no botão de enviar do teclado | responde como `/estado`; o campo esvazia | | |
| 6 | Escreva uma frase qualquer (`oi`) | "Não entendi. Mande /ajuda." e a lista dos quatro comandos | | |
| 7 | Com um alarme aberto (simulador em modo severo), toque na linha do alarme na resposta de **/alarmes** | abre o detalhe do alarme na aba Alarmes; o botão voltar leva à lista de alarmes | | |
| 8 | Idem para uma OS na resposta de **/os** | abre o detalhe da OS na aba OS | | |
| 9 | Ajustes do iOS → Acessibilidade → Tamanho do texto: 130 % ou mais | nada quebra nem some; alvos continuam grandes | texto cortado: anote em qual bloco | |
| 10 | Ligue o VoiceOver e percorra uma resposta | cada linha é lida com o estado em palavras ("Ponto A: ATENÇÃO, RMS 0,165 g"); a resposta nova é anunciada | | |
| 11 | Modo avião e toque em **/estado** | mensagem de falta de conexão e **Tentar de novo**; ao voltar a rede, a tentativa funciona | | |
| 12 | Mande mais mensagens que o limite (`ps.chat.mensagens`, hoje 20 por minuto) | a mensagem diz quanto esperar e o envio fica parado até acabar a contagem | | |
| 13 | Feche o app e abra de novo | a conversa está vazia (o histórico só vive na memória) | | |
| 14 | Toque em **Limpar** | a conversa some; o botão fica apagado | | |

Registre o aparelho e a versão do iOS:

- Aparelho: ______________________  iOS: ________  Expo Go: ________  Data: ____/____/______
