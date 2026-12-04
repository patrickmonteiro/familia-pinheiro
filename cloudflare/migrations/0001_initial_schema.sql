-- Migration 0001: schema inicial das notificações push da Família Pinheiro.
-- Apenas cria objetos (IF NOT EXISTS); nada é apagado ou alterado.
-- Os aniversários NÃO ficam aqui: a fonte oficial é o aniversarios.json do PWA.

-- Inscrições Web Push. Só o necessário para entregar a notificação.
CREATE TABLE IF NOT EXISTS push_subscriptions (
  id          TEXT PRIMARY KEY,                 -- UUID gerado pelo Worker
  endpoint    TEXT NOT NULL UNIQUE,             -- URL do serviço de push (única por dispositivo)
  p256dh      TEXT NOT NULL,                    -- chave pública do navegador (base64url)
  auth        TEXT NOT NULL,                    -- segredo de autenticação (base64url)
  device_name TEXT,                             -- rótulo genérico opcional: "Android", "iPhone"...
  active      INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  created_at  TEXT NOT NULL,                    -- ISO 8601 UTC
  updated_at  TEXT NOT NULL                     -- ISO 8601 UTC
);

CREATE INDEX IF NOT EXISTS idx_push_subscriptions_active
  ON push_subscriptions (active);

-- Histórico de envios. Uma linha por aniversariante por dia.
CREATE TABLE IF NOT EXISTS notification_logs (
  id                INTEGER PRIMARY KEY AUTOINCREMENT,
  birthday_key      TEXT NOT NULL,              -- id estável do familiar (sem ano)
  notification_date TEXT NOT NULL,              -- YYYY-MM-DD no fuso America/Sao_Paulo
  status            TEXT NOT NULL
                    CHECK (status IN ('processing', 'sent', 'partial', 'failed', 'no_subscribers')),
  sent_at           TEXT,                       -- ISO 8601 UTC
  error_message     TEXT,
  -- Impede notificar o mesmo aniversário duas vezes na mesma data.
  UNIQUE (birthday_key, notification_date)
);

CREATE INDEX IF NOT EXISTS idx_notification_logs_date
  ON notification_logs (notification_date);
