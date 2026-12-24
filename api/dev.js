// =============================================================
// dev.js - MODE DEVELOPMENT (tanpa container untuk api dan web)
// Dijalankan dengan `npm run dev` dari folder root proyek.
// File ini TIDAK ikut ke image (Containerfile hanya menyalin src/).
//
// Bedanya dengan mode container:
//   - Express ikut menyajikan frontend dari ../web/public (tanpa Nginx)
//   - MySQL-nya dari compose.dev.yaml (port 3307), terpisah dari data asli
//   - kode api otomatis restart ketika file diubah (node --watch)
// =============================================================
const path = require('node:path');

process.env.SERVE_STATIC ??= path.join(__dirname, '..', 'web', 'public');
process.env.APP_ENV ??= 'development';
process.env.APP_VERSION ??= 'dev';
process.env.PORT ??= '3000';

// Sama dengan nilai di compose.dev.yaml. Bukan rahasia: database ini hanya
// berisi data percobaan dan hanya bisa diakses dari laptop sendiri.
process.env.DB_HOST ??= '127.0.0.1';
process.env.DB_PORT ??= '3307';
process.env.DB_NAME ??= 'todo_dev';
process.env.DB_USER ??= 'todo_dev';
process.env.DB_PASSWORD ??= 'khusus-development';

require('./src/server');
