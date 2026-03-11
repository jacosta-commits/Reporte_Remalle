const sql = require('mssql');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../../.env'), override: true });

/* ── ZENTRIK pool (main data: RCN_REM_*) ─────────────── */
const zentrikConfig = {
  server: process.env.SQL_SERVER,
  database: process.env.SQL_DB,
  user: process.env.SQL_USER,
  password: process.env.SQL_PASSWORD,
  options: {
    encrypt: process.env.SQL_ENCRYPT === 'true',
    trustServerCertificate: process.env.SQL_TRUST_CERT === 'true',
    requestTimeout: 150000
  },
  pool: { max: 20, min: 0, idleTimeoutMillis: 30000 }
};

/* ── APPSHEET pool (worker names: VIEW_FISA_RRHH_TRABAJADOR) ─ */
const appSheetConfig = {
  server: process.env.APP_SQL_SERVER,
  database: process.env.APP_SQL_DB,
  user: process.env.APP_SQL_USER,
  password: process.env.APP_SQL_PASSWORD,
  options: {
    encrypt: process.env.APP_SQL_ENCRYPT === 'true',
    trustServerCertificate: process.env.APP_SQL_TRUST_CERT === 'true',
    requestTimeout: 60000
  },
  pool: { max: 5, min: 0, idleTimeoutMillis: 30000 }
};

class Database {
  constructor() {
    this._zentrikPool = null;
    this._appSheetPool = null;
  }

  /** Main DB pool — ZENTRIK (200.14.242.237) */
  async connect() {
    if (this._zentrikPool) return this._zentrikPool;
    const pool = new sql.ConnectionPool(zentrikConfig);
    await pool.connect();
    console.log(`✅ ZENTRIK connected: ${zentrikConfig.server}/${zentrikConfig.database}`);
    this._zentrikPool = pool;
    return this._zentrikPool;
  }

  /** AppSheet DB pool — APPSHEET001 (34.176.119.74) */
  async connectAppSheet() {
    if (this._appSheetPool) return this._appSheetPool;
    const pool = new sql.ConnectionPool(appSheetConfig);
    await pool.connect();
    console.log(`✅ APPSHEET connected: ${appSheetConfig.server}/${appSheetConfig.database}`);
    this._appSheetPool = pool;
    return this._appSheetPool;
  }
}

module.exports = new Database();
