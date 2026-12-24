CREATE TABLE IF NOT EXISTS devices (
 id TEXT PRIMARY KEY, name TEXT NOT NULL, token_hash TEXT NOT NULL UNIQUE,
 blocked INTEGER NOT NULL DEFAULT 0, last_seen INTEGER, vpn_state TEXT NOT NULL DEFAULT 'unknown',
 expires_at INTEGER, created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS commands (
 id TEXT PRIMARY KEY, device_id TEXT NOT NULL REFERENCES devices(id), kind TEXT NOT NULL,
 payload TEXT, created_at INTEGER NOT NULL, delivered_at INTEGER, acknowledged_at INTEGER, result TEXT
);
CREATE INDEX IF NOT EXISTS commands_device ON commands(device_id,created_at);
