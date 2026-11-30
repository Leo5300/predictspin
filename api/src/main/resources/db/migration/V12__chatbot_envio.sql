-- Avisos do chat do Telegram. Só acrescenta tabela nova; nenhuma coluna ou restrição existente muda.
-- É separada de push_envio de propósito: lá há um envio único por alerta e por OS, e um aviso do chat gravado ali
-- impediria o push do mesmo alarme (e o contrário).

-- ---------------------------------------------------------------------------
-- Decisão de envio: no máximo um aviso por alarme, por OS e por alerta de instrumento (as restrições únicas) e o
-- intervalo mínimo entre avisos do mesmo ponto e tipo (ps.chatbot.intervalo-min). Guarda também o que foi
-- segurado pelo intervalo, para o "um aviso por ocorrência" valer mesmo assim. Nenhum chat_id é gravado: só
-- quantos chats eram os destinatários.
-- ---------------------------------------------------------------------------
CREATE TABLE chatbot_envio (
    id                bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    tipo              varchar(12)  NOT NULL,
    alerta_id         bigint       REFERENCES alerta (id) ON DELETE CASCADE,
    ordem_servico_id  bigint       REFERENCES ordem_servico (id) ON DELETE CASCADE,
    ponto_medicao_id  bigint       NOT NULL REFERENCES ponto_medicao (id),
    simulado          boolean      NOT NULL,
    resultado         varchar(12)  NOT NULL DEFAULT 'pendente',
    destinatarios     integer      NOT NULL DEFAULT 0,
    criado_em         timestamptz  NOT NULL DEFAULT now(),
    CONSTRAINT ck_chatbot_envio_tipo CHECK (tipo IN ('alarme', 'os', 'instrumento')),
    CONSTRAINT ck_chatbot_envio_resultado CHECK (resultado IN ('pendente', 'enviado', 'falhou', 'intervalo')),
    CONSTRAINT ck_chatbot_envio_origem CHECK ((tipo = 'os') = (ordem_servico_id IS NOT NULL)
        AND (tipo <> 'os') = (alerta_id IS NOT NULL)),
    CONSTRAINT uk_chatbot_envio_alerta UNIQUE (tipo, alerta_id),
    CONSTRAINT uk_chatbot_envio_os UNIQUE (ordem_servico_id)
);

CREATE INDEX ix_chatbot_envio_ponto ON chatbot_envio (ponto_medicao_id, tipo, simulado, criado_em DESC);
