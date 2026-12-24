// =============================================================
// config.js
// Semua konfigurasi aplikasi dibaca dari ENVIRONMENT VARIABLE.
// Tidak ada nilai rahasia (password/token) yang ditulis di kode.
// =============================================================

function readInt(name, fallback, { min = 1, max = 65535 } = {}) {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new Error(`Environment variable ${name} tidak valid: "${raw}"`);
  }
  return value;
}

const config = {
  // Port yang didengarkan API di DALAM container
  port: readInt('PORT', 3000),

  // Identitas aplikasi (tampil di header dan footer)
  appName: process.env.APP_NAME || 'Todo App',
  appEnv: process.env.APP_ENV || 'development',
  appVersion: process.env.APP_VERSION || 'dev',

  // Database MySQL: tempat semua data STATEFUL disimpan.
  // Di Kubernetes, host/port/nama berasal dari ConfigMap,
  // sedangkan user/password berasal dari Secret.
  db: {
    host: process.env.DB_HOST || '127.0.0.1',
    port: readInt('DB_PORT', 3306),
    database: process.env.DB_NAME || 'todo',
    user: process.env.DB_USER || 'todo',
    password: (process.env.DB_PASSWORD || '').trim(), // SECRET
    // Jumlah koneksi maksimal PER instance API. Dengan 6 Pod berarti
    // paling banyak 60 koneksi, masih di bawah batas bawaan MySQL (151).
    poolSize: readInt('DB_POOL_SIZE', 10, { max: 100 }),
  },

  // Format log: "text" (mudah dibaca manusia) atau "json" (terstruktur)
  logFormat: (process.env.LOG_FORMAT || 'text').toLowerCase() === 'json' ? 'json' : 'text',

  // KHUSUS MODE DEVELOPMENT (npm run dev): folder frontend yang ikut
  // disajikan oleh Express, supaya bisa dicoba tanpa Nginx/container.
  // Di container variabel ini TIDAK diset: frontend disajikan container web.
  serveStatic: process.env.SERVE_STATIC || '',

  // SECRET: hanya diberikan saat container dijalankan.
  // trim(): membuang spasi/enter yang tidak sengaja ikut saat secret dibuat.
  adminToken: (process.env.ADMIN_TOKEN || '').trim(),
};

module.exports = config;
