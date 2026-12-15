PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS users (
 id TEXT PRIMARY KEY, username TEXT NOT NULL UNIQUE COLLATE NOCASE, display_name TEXT NOT NULL,
 role TEXT NOT NULL CHECK(role IN ('ADMIN_TOTAL','OPERADOR_MESA','CLIENTE_CORP','PARTICULAR')),
 company_id TEXT, password_salt TEXT NOT NULL, password_hash TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 0,
 CHECK(role NOT IN ('CLIENTE_CORP','PARTICULAR') OR company_id IS NOT NULL)
);
CREATE TABLE IF NOT EXISTS sessions (token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), expires INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS sessions_expires ON sessions(expires);
CREATE TABLE IF NOT EXISTS login_attempts (key TEXT NOT NULL, window INTEGER NOT NULL, count INTEGER NOT NULL, PRIMARY KEY(key,window));
CREATE TABLE IF NOT EXISTS services (
 id TEXT PRIMARY KEY, company_id TEXT NOT NULL, project TEXT, date TEXT, service_type TEXT, origin TEXT, stops TEXT, destination TEXT,
 price REAL, invoice TEXT, status TEXT NOT NULL DEFAULT 'Pendiente', client_validated INTEGER NOT NULL DEFAULT 0,
 driver TEXT, vehicle_category TEXT, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS services_company ON services(company_id,date);
CREATE TABLE IF NOT EXISTS audit_log (id INTEGER PRIMARY KEY, actor TEXT NOT NULL, service_id TEXT NOT NULL, action TEXT NOT NULL, timestamp TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);