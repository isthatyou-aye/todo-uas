// =============================================================
// db.js
// Koneksi ke MySQL: connection pool, pembuatan tabel, pengecekan
// kesiapan, dan pengulangan transaksi yang bentrok (deadlock).
// =============================================================
const mysql = require('mysql2/promise');

// Database belum siap / tidak bisa dihubungi -> dijawab HTTP 503
class DatabaseUnavailableError extends Error {
  constructor(cause) {
    super('Database sedang tidak bisa dihubungi. Coba lagi sebentar.');
    this.cause = cause;
  }
}

// Tags dan subtasks memakai kolom JSON karena selalu dibaca dan ditulis
// bersama tugasnya, sehingga satu tugas = satu baris (perubahan atomik).
const SCHEMA = `
CREATE TABLE IF NOT EXISTS tasks (
  id           VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  title        VARCHAR(200) NOT NULL,
  notes        TEXT         NOT NULL,
  done         BOOLEAN      NOT NULL DEFAULT FALSE,
  priority     ENUM('none', 'low', 'medium', 'high') NOT NULL DEFAULT 'none',
  due_date     DATE         NULL,
  tags         JSON         NOT NULL,
  subtasks     JSON         NOT NULL,
  sort_order   INT          NOT NULL DEFAULT 0,
  created_at   DATETIME(3)  NOT NULL,
  updated_at   DATETIME(3)  NOT NULL,
  completed_at DATETIME(3)  NULL,
  PRIMARY KEY (id),
  KEY idx_tasks_sort (sort_order, created_at)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_0900_ai_ci
`;

// Kode error yang artinya "MySQL tidak bisa dipakai saat ini"
const CONNECTION_ERRORS = new Set([
  'ECONNREFUSED', 'ECONNRESET', 'ENOTFOUND', 'EAI_AGAIN', 'ETIMEDOUT', 'EHOSTUNREACH',
  'ENETUNREACH', 'EPIPE', 'PROTOCOL_CONNECTION_LOST', 'POOL_CLOSED',
  'ER_SERVER_SHUTDOWN', 'ER_CON_COUNT_ERROR', 'ER_ACCESS_DENIED_ERROR',
  'ER_DBACCESS_DENIED_ERROR', 'ER_BAD_DB_ERROR',
]);

function isConnectionError(err) {
  return CONNECTION_ERRORS.has(err?.code) || err?.fatal === true;
}

function isRetryable(err) {
  return err?.code === 'ER_LOCK_DEADLOCK' || err?.code === 'ER_LOCK_WAIT_TIMEOUT';
}

const sleep = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

class Database {
  constructor(options) {
    this.options = options;
    this.initialized = false; // menjadi true setelah tabel dipastikan ada
    this.pool = mysql.createPool({
      host: options.host,
      port: options.port,
      database: options.database,
      user: options.user,
      password: options.password,
      connectionLimit: options.poolSize,
      connectTimeout: 3000,
      // Koneksi dienkripsi TLS, jadi password dan data tidak bisa disadap di
      // network. Sertifikatnya dibuat otomatis oleh MySQL (self-signed),
      // sehingga identitas server tidak diverifikasi. Ini cukup untuk network
      // internal; di produksi sebaiknya memakai sertifikat dari CA tepercaya.
      ssl: { rejectUnauthorized: false },
      enableKeepAlive: true,
      charset: 'utf8mb4',
      timezone: 'Z',          // semua waktu disimpan dalam UTC
      dateStrings: ['DATE'],  // tenggat tetap "YYYY-MM-DD", tanpa zona waktu
    });
  }

  async query(sql, params) {
    if (!this.initialized) throw new DatabaseUnavailableError();
    try {
      const [rows] = await this.pool.query(sql, params);
      return rows;
    } catch (err) {
      throw isConnectionError(err) ? new DatabaseUnavailableError(err) : err;
    }
  }

  // Menjalankan beberapa query sebagai satu kesatuan: berhasil semua atau
  // batal semua. Kalau dua Pod mengubah baris yang sama dan MySQL
  // melaporkan deadlock, transaksi diulang (maksimal 3 kali).
  async transaction(work) {
    if (!this.initialized) throw new DatabaseUnavailableError();
    for (let attempt = 1; ; attempt += 1) {
      let conn;
      try {
        conn = await this.pool.getConnection();
        await conn.beginTransaction();
        const result = await work(async (sql, params) => (await conn.query(sql, params))[0]);
        await conn.commit();
        return result;
      } catch (err) {
        await conn?.rollback().catch(() => {});
        if (isConnectionError(err)) throw new DatabaseUnavailableError(err);
        if (!isRetryable(err) || attempt >= 3) throw err;
      } finally {
        conn?.release();
      }
      await sleep(20 * attempt + Math.random() * 30);
    }
  }

  // Membuat tabel kalau belum ada. GET_LOCK memastikan hanya satu Pod yang
  // menjalankannya ketika beberapa Pod start bersamaan.
  async migrate() {
    const conn = await this.pool.getConnection();
    try {
      const [[row]] = await conn.query("SELECT GET_LOCK('todo_migrate', 15) AS locked");
      if (row.locked !== 1) throw new Error('Tidak mendapat giliran untuk menyiapkan tabel.');
      try {
        await conn.query(SCHEMA);
      } finally {
        await conn.query("DO RELEASE_LOCK('todo_migrate')");
      }
      this.initialized = true;
    } finally {
      conn.release();
    }
  }

  // Dipanggil saat start. MySQL sering lebih lambat siap daripada API, jadi
  // API tidak langsung mati: dicoba terus sampai berhasil.
  async connectWithRetry({ logger, isStopping }) {
    for (let attempt = 1; !isStopping(); attempt += 1) {
      try {
        await this.migrate();
        logger.info('Terhubung ke MySQL', { host: this.options.host, database: this.options.database, attempt });
        return;
      } catch (err) {
        const waitMs = Math.min(1000 * attempt, 5000);
        logger.warn('MySQL belum siap, mencoba lagi', {
          host: this.options.host, attempt, retry_ms: waitMs, reason: err.code || err.message,
        });
        await sleep(waitMs);
      }
    }
  }

  // Dipakai readiness probe: benar-benar membaca tabel di MySQL. Kalau
  // tabelnya tidak ada (volume database baru dan kosong), dibuat lagi,
  // jadi API tidak perlu di-restart.
  async checkTable() {
    try {
      await this.pool.query('SELECT 1 FROM tasks LIMIT 1');
    } catch (err) {
      if (err.code !== 'ER_NO_SUCH_TABLE') throw err;
      await this.migrate();
    }
  }

  async isReady(timeoutMs = 2000) {
    if (!this.initialized) return false;
    let timer;
    const timeout = new Promise((resolve) => { timer = setTimeout(resolve, timeoutMs, false); });
    const ping = this.checkTable().then(() => true, () => false);
    const ok = await Promise.race([ping, timeout]);
    clearTimeout(timer);
    return ok;
  }

  async close() {
    await this.pool.end().catch(() => {});
  }
}

module.exports = { Database, DatabaseUnavailableError };
