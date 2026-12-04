

CREATE DATABASE IF NOT EXISTS leadflow;
USE leadflow_prisma;

DROP TABLE IF EXISTS operacao;
DROP TABLE IF EXISTS ia;
DROP TABLE IF EXISTS leads;
DROP TABLE IF EXISTS sdr;

CREATE TABLE sdr (
  email       VARCHAR(255) PRIMARY KEY,
  nome        VARCHAR(150) NOT NULL,
  senha_hash  VARCHAR(255),
  cargo       VARCHAR(100)
);

CREATE TABLE leads (
  id                 CHAR(36) PRIMARY KEY DEFAULT (UUID()),
  criado_em          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, -- pra mostrar a data atual que foi criado
  atualizado_em      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  nome_pessoa        VARCHAR(150) NOT NULL,
  nome_empresa       VARCHAR(150) NOT NULL,
  email              VARCHAR(255),
  whatsapp           VARCHAR(20),
  descricao          TEXT,
  solucao_interesse  VARCHAR(100),
  nicho              VARCHAR(100),
  origem             ENUM('SITE','SDR') NOT NULL,
  situacao           VARCHAR(50) NOT NULL DEFAULT 'Novo',
  responsavel_sdr    VARCHAR(255),
  cadastrado_por     VARCHAR(255),
  FOREIGN KEY (responsavel_sdr) REFERENCES sdr (email) ON DELETE SET NULL,
  FOREIGN KEY (cadastrado_por)  REFERENCES sdr (email)
);

CREATE TABLE ia (
  id                  CHAR(36) PRIMARY KEY DEFAULT (UUID()),
  lead_id             CHAR(36) NOT NULL,
  prioridade          ENUM('Alta','Média','Baixa'),
  justificativa       TEXT,
  abordagem           TEXT,
  status_ia           ENUM('Pendente','Processado','Erro') NOT NULL DEFAULT 'Pendente',
  data_processamento  DATETIME,
  FOREIGN KEY (lead_id) REFERENCES leads (id) ON DELETE CASCADE
);

CREATE TABLE operacao (
  sdr_email           VARCHAR(255) NOT NULL,
  lead_id             CHAR(36) NOT NULL,
  tentativas_contato  INT NOT NULL DEFAULT 0,
  ultimo_contato      DATETIME,
  proximo_contato     DATETIME,
  PRIMARY KEY (sdr_email, lead_id),
  FOREIGN KEY (sdr_email) REFERENCES sdr (email) ON DELETE CASCADE,
  FOREIGN KEY (lead_id)   REFERENCES leads (id)  ON DELETE CASCADE
);
SELECT * FROM ia;
SELECT * FROM leads;
SELECT * FROM operacao;
SELECT * FROM sdr;
DELETE FROM operacao;
DELETE FROM ia;
DELETE FROM leads;
DELETE FROM sdr;