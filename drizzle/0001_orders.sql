CREATE TABLE IF NOT EXISTS pilot_orders (
  owner_id TEXT NOT NULL,
  folio TEXT NOT NULL,
  request_key TEXT NOT NULL,
  payload TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (owner_id, folio),
  UNIQUE (owner_id, request_key)
);
