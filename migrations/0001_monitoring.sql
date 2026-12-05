-- One Node HQ: health and uptime of every One Node app.
CREATE TABLE checks (
  id      INTEGER PRIMARY KEY AUTOINCREMENT,
  app     TEXT NOT NULL,
  at      TEXT NOT NULL,          -- ISO time (UTC)
  ok      INTEGER NOT NULL,       -- 1 up, 0 down
  status  INTEGER,                -- HTTP status, NULL if no answer
  ms      INTEGER,                -- response time
  error   TEXT
);
CREATE INDEX checks_app_at ON checks (app, at);
CREATE TABLE metrics (
  id   INTEGER PRIMARY KEY AUTOINCREMENT,
  app  TEXT NOT NULL,
  at   TEXT NOT NULL,
  json TEXT NOT NULL              -- what the app's /api/health returned (no personal data)
);
CREATE INDEX metrics_app_at ON metrics (app, at);
CREATE TABLE daily (
  app TEXT NOT NULL, day TEXT NOT NULL, checks INTEGER NOT NULL, up INTEGER NOT NULL, avg_ms INTEGER,
  PRIMARY KEY (app, day)
);
CREATE TABLE incidents (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  app        TEXT NOT NULL,
  started_at TEXT NOT NULL,
  ended_at   TEXT,
  reason     TEXT
);
CREATE TABLE sessions (token TEXT PRIMARY KEY, role TEXT NOT NULL, name TEXT NOT NULL, expires_at TEXT NOT NULL);
CREATE TABLE attempts (ip TEXT NOT NULL, at TEXT NOT NULL);
