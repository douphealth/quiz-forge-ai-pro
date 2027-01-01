/** Times are milliseconds. Nothing here names a visitor: "limits" holds salted hashes that expire. */
export const SCHEMA = `
CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, full_name TEXT NOT NULL,
  password TEXT NOT NULL, recovery TEXT NOT NULL, created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, expires_at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS sessions_user ON sessions (user_id);
CREATE TABLE IF NOT EXISTS quizzes (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL, title TEXT NOT NULL, description TEXT, slug TEXT UNIQUE,
  status TEXT NOT NULL, config TEXT NOT NULL, ai_model TEXT, source_url TEXT,
  created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS quizzes_user ON quizzes (user_id, created_at);
CREATE TABLE IF NOT EXISTS questions (
  id TEXT PRIMARY KEY, quiz_id TEXT NOT NULL, order_index INTEGER NOT NULL, question_text TEXT NOT NULL,
  question_type TEXT NOT NULL, options TEXT NOT NULL, correct_answer TEXT NOT NULL, explanation TEXT NOT NULL,
  difficulty TEXT NOT NULL, points INTEGER NOT NULL, bloom TEXT
);
CREATE INDEX IF NOT EXISTS questions_quiz ON questions (quiz_id, order_index);
CREATE TABLE IF NOT EXISTS attempts (
  id TEXT PRIMARY KEY, quiz_id TEXT NOT NULL, earned INTEGER NOT NULL, total INTEGER NOT NULL,
  correct INTEGER NOT NULL, percent INTEGER NOT NULL, seconds INTEGER, created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS attempts_quiz ON attempts (quiz_id, created_at);
CREATE TABLE IF NOT EXISTS connections (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL, site_name TEXT NOT NULL, site_url TEXT NOT NULL,
  last_sync_at INTEGER, created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS connections_user ON connections (user_id);
CREATE TABLE IF NOT EXISTS activity (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL, action TEXT NOT NULL, title TEXT, created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS activity_user ON activity (user_id, created_at);
CREATE TABLE IF NOT EXISTS ai_log (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL, model TEXT NOT NULL, prompt_tokens INTEGER NOT NULL,
  completion_tokens INTEGER NOT NULL, cost REAL NOT NULL, created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS ai_log_user ON ai_log (user_id, created_at);
CREATE TABLE IF NOT EXISTS limits (key TEXT PRIMARY KEY, n INTEGER NOT NULL, expires_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS ai_days (day TEXT PRIMARY KEY, neurons REAL NOT NULL, quizzes INTEGER NOT NULL);
`;
