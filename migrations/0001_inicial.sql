-- Estructura inicial: temas, conceptos, sesiones del tutor y cruces entre ideas.

CREATE TABLE topics (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  goal TEXT NOT NULL DEFAULT '',
  overview TEXT NOT NULL DEFAULT '',
  -- 'diagnostico' mientras no se ha hecho el diagnóstico; 'activo' después.
  status TEXT NOT NULL DEFAULT 'diagnostico' CHECK (status IN ('diagnostico', 'activo')),
  diagnostic_questions TEXT NOT NULL DEFAULT '[]',
  diagnostic_feedback TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE concepts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  topic_id INTEGER NOT NULL REFERENCES topics (id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  title TEXT NOT NULL,
  summary TEXT NOT NULL,
  -- Posiciones (1, 2, 3...) de los conceptos que conviene ver antes.
  prerequisites TEXT NOT NULL DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'sin_ver'
    CHECK (status IN ('sin_ver', 'conocido', 'en_progreso', 'dominado')),
  -- Los cuatro criterios de "dominado".
  explained INTEGER NOT NULL DEFAULT 0,
  applied INTEGER NOT NULL DEFAULT 0,
  connected INTEGER NOT NULL DEFAULT 0,
  reviews_passed INTEGER NOT NULL DEFAULT 0,
  -- Lo que el tutor ha observado: huecos, fortalezas, resumen de sesiones.
  notes TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_concepts_topic ON concepts (topic_id, position);

CREATE TABLE sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  concept_id INTEGER NOT NULL REFERENCES concepts (id) ON DELETE CASCADE,
  stage TEXT NOT NULL DEFAULT 'reto'
    CHECK (stage IN ('reto', 'ejercicio', 'explicar', 'cruce', 'cerrada')),
  -- Mensajes del estudiante en la etapa actual (se reinicia al avanzar).
  attempts INTEGER NOT NULL DEFAULT 0,
  summary TEXT NOT NULL DEFAULT '',
  started_at TEXT NOT NULL DEFAULT (datetime('now')),
  ended_at TEXT
);
CREATE INDEX idx_sessions_concept ON sessions (concept_id, stage);

CREATE TABLE messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id INTEGER NOT NULL REFERENCES sessions (id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
  stage TEXT NOT NULL,
  content TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_messages_session ON messages (session_id, id);

CREATE TABLE connections (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  concept_id INTEGER NOT NULL REFERENCES concepts (id) ON DELETE CASCADE,
  -- Si el cruce es con otro concepto de la herramienta; si no, queda vacío.
  related_concept_id INTEGER REFERENCES concepts (id) ON DELETE SET NULL,
  related_label TEXT NOT NULL,
  description TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_connections_concept ON connections (concept_id);

-- Neuronas de IA gastadas por día (UTC), para no pasarse del cupo gratuito.
CREATE TABLE ai_usage (
  day TEXT PRIMARY KEY,
  neurons REAL NOT NULL DEFAULT 0,
  calls INTEGER NOT NULL DEFAULT 0
);

-- Intentos fallidos de inicio de sesión, para frenar ataques de fuerza bruta.
CREATE TABLE login_attempts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ip TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_login_attempts_ip ON login_attempts (ip, created_at);
