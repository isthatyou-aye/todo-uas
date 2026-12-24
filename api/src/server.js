// =============================================================
// server.js
// Titik masuk service "api": menyalakan server HTTP, menghubungkan
// ke MySQL, dan mematikan aplikasi dengan rapi saat menerima SIGTERM.
// =============================================================
const os = require('node:os');

const config = require('./config');
const { logger } = require('./logger');
const { Database } = require('./db');
const { TaskStore } = require('./store');
const { createApp } = require('./app');

let stopping = false;
const isStopping = () => stopping;

const db = new Database(config.db);
const app = createApp({ config, db, store: new TaskStore(db), isStopping });

// Server HTTP langsung menyala walaupun MySQL belum siap. Selama itu
// liveness = ok dan readiness = 503, sehingga Kubernetes menunggu dengan
// sabar dan tidak me-restart Pod berulang kali.
const server = app.listen(config.port, '0.0.0.0', (err) => {
  if (err) {
    logger.error('Gagal membuka port', { port: config.port, error: err.message });
    process.exit(1);
  }
  logger.info(`${config.appName} API berjalan`, {
    port: config.port,
    env: config.appEnv,
    version: config.appVersion,
    db_host: config.db.host,
    admin_token: config.adminToken ? 'diset' : 'tidak diset',
    user: os.userInfo().username,
  });
  if (config.serveStatic) logger.info(`Mode development: buka http://localhost:${config.port}`);
});

db.connectWithRetry({ logger, isStopping });

// `docker stop` dan Kubernetes mengirim SIGTERM sebelum mematikan container.
// Request yang sedang berjalan diselesaikan dulu, baru proses keluar.
function shutdown(signal) {
  if (stopping) return;
  stopping = true;
  logger.info(`Menerima ${signal}, mematikan server dengan rapi...`);
  server.close(async () => {
    await db.close();
    logger.info('Server berhenti. Sampai jumpa!');
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 8000).unref();
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
