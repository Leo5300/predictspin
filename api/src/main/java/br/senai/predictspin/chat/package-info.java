/**
 * Núcleo do chat de consulta: recebe um texto, consulta os mesmos serviços das rotas da API e devolve a resposta
 * em blocos tipados. Não sabe como a resposta é entregue: o Telegram a converte em texto e o painel e o app a
 * desenham. Só lê: não reconhece, não suprime, não assume nem conclui nada.
 */
package br.senai.predictspin.chat;
