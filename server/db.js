import { DatabaseSync } from "node:sqlite";
import { mkdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import pg from "pg";
import { AsyncLocalStorage } from "node:async_hooks";

// SQLite makes the draft self-contained; the same repository runs against PostgreSQL.
export async function openDatabase({
  dataDir = ".data",
  databaseUrl = process.env.DATABASE_URL,
} = {}) {
  mkdirSync(dataDir, { recursive: true, mode: 0o700 });
  let db;
  const transactionContext = new AsyncLocalStorage();
  if (databaseUrl) {
    const pool = new pg.Pool({
      connectionString: databaseUrl,
      max: 8,
      ssl:
        process.env.DATABASE_TLS === "true"
          ? {
              rejectUnauthorized: true,
              ...(process.env.DATABASE_CA_FILE
                ? { ca: readFileSync(process.env.DATABASE_CA_FILE, "utf8") }
                : {}),
            }
          : undefined,
    });
    const query = (sql, params = []) => {
      let n = 0;
      return (transactionContext.getStore() || pool).query(
        sql.replace(/\?/g, () => `$${++n}`),
        params,
      );
    };
    db = {
      kind: "postgres",
      all: async (s, p) => (await query(s, p)).rows,
      get: async (s, p) => (await query(s, p)).rows[0],
      run: async (s, p) => ({ changes: (await query(s, p)).rowCount }),
      exec: (s) => pool.query(s),
      close: () => pool.end(),
      transaction: async (fn) => {
        if (transactionContext.getStore()) return fn();
        const client = await pool.connect();
        try {
          await client.query("BEGIN");
          const result = await transactionContext.run(client, fn);
          await client.query("COMMIT");
          return result;
        } catch (e) {
          await client.query("ROLLBACK");
          throw e;
        } finally {
          client.release();
        }
      },
    };
  } else {
    const sqlite = new DatabaseSync(resolve(dataDir, "workspace.sqlite"));
    sqlite.exec(
      "PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;",
    );
    let tail = Promise.resolve();
    const exclusive = (fn) => {
      if (transactionContext.getStore()) return Promise.resolve().then(fn);
      const next = tail.then(fn);
      tail = next.catch(() => {});
      return next;
    };
    db = {
      kind: "sqlite",
      all: (s, p = []) => exclusive(() => sqlite.prepare(s).all(...p)),
      get: (s, p = []) => exclusive(() => sqlite.prepare(s).get(...p)),
      run: (s, p = []) => exclusive(() => sqlite.prepare(s).run(...p)),
      exec: (s) => exclusive(() => sqlite.exec(s)),
      close: () => exclusive(() => sqlite.close()),
      transaction: (fn) =>
        transactionContext.getStore()
          ? fn()
          : exclusive(() =>
              transactionContext.run(true, async () => {
                sqlite.exec("BEGIN IMMEDIATE");
                try {
                  const result = await fn();
                  sqlite.exec("COMMIT");
                  return result;
                } catch (e) {
                  sqlite.exec("ROLLBACK");
                  throw e;
                }
              }),
            ),
    };
  }
  await db.exec(`
    CREATE TABLE IF NOT EXISTS workspaces (id TEXT PRIMARY KEY, data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL REFERENCES workspaces(id), email TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL, data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS sessions (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), expires_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS applications (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL REFERENCES workspaces(id), version INTEGER NOT NULL DEFAULT 1, data TEXT NOT NULL, updated_at TEXT NOT NULL, UNIQUE(tenant_id,id));
    CREATE TABLE IF NOT EXISTS documents (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, application_id TEXT NOT NULL, data TEXT NOT NULL, created_at TEXT NOT NULL, FOREIGN KEY(tenant_id,application_id) REFERENCES applications(tenant_id,id));
    CREATE TABLE IF NOT EXISTS artifacts (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, application_id TEXT NOT NULL, kind TEXT NOT NULL CHECK(kind IN ('analysis','evaluation','recommendation','review','provider_job')), data TEXT NOT NULL, created_at TEXT NOT NULL, FOREIGN KEY(tenant_id,application_id) REFERENCES applications(tenant_id,id));
    CREATE TABLE IF NOT EXISTS invitations (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, application_id TEXT NOT NULL, token_hash TEXT NOT NULL UNIQUE, expires_at TEXT NOT NULL, revoked INTEGER NOT NULL DEFAULT 0, data TEXT NOT NULL, FOREIGN KEY(tenant_id,application_id) REFERENCES applications(tenant_id,id));
    CREATE TABLE IF NOT EXISTS portal_sessions (id TEXT PRIMARY KEY, invitation_id TEXT NOT NULL REFERENCES invitations(id), expires_at TEXT NOT NULL, data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS audits (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL REFERENCES workspaces(id), application_id TEXT, actor TEXT NOT NULL, action TEXT NOT NULL, detail TEXT NOT NULL, created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS customer_accounts (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL REFERENCES workspaces(id), mobile TEXT NOT NULL, data TEXT NOT NULL, UNIQUE(tenant_id,mobile), UNIQUE(tenant_id,id));
    CREATE TABLE IF NOT EXISTS customer_sessions (id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL REFERENCES workspaces(id), customer_id TEXT, expires_at TEXT NOT NULL, data TEXT NOT NULL, FOREIGN KEY(tenant_id,customer_id) REFERENCES customer_accounts(tenant_id,id));
    CREATE TABLE IF NOT EXISTS customer_applications (tenant_id TEXT NOT NULL, customer_id TEXT NOT NULL, application_id TEXT NOT NULL, client_key TEXT NOT NULL, PRIMARY KEY(tenant_id,application_id), UNIQUE(tenant_id,customer_id,client_key), FOREIGN KEY(tenant_id,customer_id) REFERENCES customer_accounts(tenant_id,id), FOREIGN KEY(tenant_id,application_id) REFERENCES applications(tenant_id,id));
    CREATE INDEX IF NOT EXISTS users_tenant ON users(tenant_id);
    CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id);
    CREATE INDEX IF NOT EXISTS cases_tenant_updated ON applications(tenant_id,updated_at);
    CREATE INDEX IF NOT EXISTS documents_case ON documents(tenant_id,application_id,created_at);
    CREATE INDEX IF NOT EXISTS artifacts_case ON artifacts(tenant_id,application_id,kind,created_at);
    CREATE INDEX IF NOT EXISTS invitations_case ON invitations(tenant_id,application_id);
    CREATE INDEX IF NOT EXISTS portal_invitation ON portal_sessions(invitation_id);
    CREATE INDEX IF NOT EXISTS audits_case ON audits(tenant_id,application_id,created_at);
    CREATE INDEX IF NOT EXISTS customer_session_account ON customer_sessions(tenant_id,customer_id);
    CREATE INDEX IF NOT EXISTS customer_session_expiry ON customer_sessions(expires_at);
  `);
  return db;
}
