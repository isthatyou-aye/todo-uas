// =============================================================
// store.js
// Semua operasi baca/tulis tugas ke MySQL.
//
// PENTING: tidak ada data tugas yang disimpan di memori proses.
// Setiap request selalu membaca dari MySQL, sehingga beberapa Pod
// API bisa berjalan bersamaan dan semuanya melihat data yang sama.
// =============================================================
const crypto = require('node:crypto');
const { LIMITS, ValidationError, parseNewTask } = require('./validation');

const COLUMNS = `id, title, notes, done, priority, due_date, tags, subtasks,
  sort_order, created_at, updated_at, completed_at`;
const ORDER_BY = 'ORDER BY sort_order, created_at DESC, id';

// Nama field di API -> nama kolom di tabel (untuk UPDATE sebagian)
const COLUMN_OF = {
  title: 'title', notes: 'notes', done: 'done', priority: 'priority',
  dueDate: 'due_date', tags: 'tags', subtasks: 'subtasks',
};

const toColumn = (field, value) => (
  field === 'tags' || field === 'subtasks' ? JSON.stringify(value) : value
);

function toTask(row) {
  return {
    id: row.id,
    title: row.title,
    notes: row.notes,
    done: row.done === 1,
    priority: row.priority,
    dueDate: row.due_date,
    tags: row.tags,
    subtasks: row.subtasks,
    order: row.sort_order,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
    completedAt: row.completed_at ? row.completed_at.toISOString() : null,
  };
}

const toRow = (t) => [
  t.id, t.title, t.notes, t.done, t.priority, t.dueDate, JSON.stringify(t.tags),
  JSON.stringify(t.subtasks), t.order, t.createdAt, t.updatedAt, t.completedAt,
];

// Tanggal dari file cadangan. Yang tidak valid atau di luar jangkauan
// kolom DATETIME diganti nilai cadangan (fallback).
function safeDate(value, fallback) {
  const date = new Date(typeof value === 'string' ? value : NaN);
  const year = date.getUTCFullYear();
  return year >= 1970 && year <= 9998 ? date : fallback;
}

class TaskStore {
  constructor(db) {
    this.db = db;
  }

  // ---------- Baca ----------

  async list() {
    return (await this.db.query(`SELECT ${COLUMNS} FROM tasks ${ORDER_BY}`)).map(toTask);
  }

  async get(id) {
    const [row] = await this.db.query(`SELECT ${COLUMNS} FROM tasks WHERE id = ?`, [id]);
    return row ? toTask(row) : null;
  }

  async counts() {
    const [row] = await this.db.query('SELECT COUNT(*) AS total, COALESCE(SUM(done), 0) AS done FROM tasks');
    return { total: Number(row.total), done: Number(row.done) };
  }

  // ---------- Tulis ----------

  // Tugas baru muncul paling atas (order terkecil), dan jumlahnya dibatasi.
  async reserveTop(query, extra) {
    const [row] = await query('SELECT COUNT(*) AS total, COALESCE(MIN(sort_order), 0) AS top FROM tasks');
    if (Number(row.total) + extra > LIMITS.tasks) {
      throw new ValidationError(`Jumlah tugas maksimal ${LIMITS.tasks}.`);
    }
    return Math.min(row.top, 0) - extra;
  }

  async add(input) {
    const now = new Date();
    const task = {
      id: crypto.randomUUID(),
      ...input,
      done: false,
      order: await this.reserveTop((sql) => this.db.query(sql), 1),
      createdAt: now,
      updatedAt: now,
      completedAt: null,
    };
    await this.db.query(`INSERT INTO tasks (${COLUMNS}) VALUES (?)`, [toRow(task)]);
    return {
      ...task, createdAt: now.toISOString(), updatedAt: now.toISOString(),
    };
  }

  // Hanya kolom yang dikirim yang diubah. Jadi kalau dua orang mengubah
  // bagian berbeda dari tugas yang sama, keduanya tetap tersimpan.
  async update(id, changes) {
    const now = new Date();
    const values = { updated_at: now };
    for (const [field, value] of Object.entries(changes)) {
      values[COLUMN_OF[field]] = toColumn(field, value);
    }
    if (changes.done !== undefined) values.completed_at = changes.done ? now : null;
    const result = await this.db.query('UPDATE tasks SET ? WHERE id = ?', [values, id]);
    return result.affectedRows === 0 ? null : this.get(id);
  }

  async remove(id) {
    const result = await this.db.query('DELETE FROM tasks WHERE id = ?', [id]);
    return result.affectedRows > 0;
  }

  // Menyusun ulang urutan manual sesuai daftar id dari drag & drop.
  // Tugas yang tidak disebut diletakkan sesudahnya dengan urutan lama.
  async reorder(ids) {
    await this.db.transaction(async (query) => {
      const rows = await query(`SELECT id FROM tasks ${ORDER_BY} FOR UPDATE`);
      const existing = new Set(rows.map((r) => r.id));
      const listed = new Set(ids);
      const sorted = [
        ...ids.filter((id) => existing.has(id)),
        ...rows.map((r) => r.id).filter((id) => !listed.has(id)),
      ];
      if (sorted.length === 0) return;
      // FIELD() mengembalikan posisi id di dalam daftar (mulai dari 1)
      await query('UPDATE tasks SET sort_order = FIELD(id, ?) - 1 WHERE id IN (?)', [sorted, sorted]);
    });
    return this.list();
  }

  // Aksi massal: complete | reopen | delete
  async bulk(action, ids) {
    if (action === 'delete') {
      return (await this.db.query('DELETE FROM tasks WHERE id IN (?)', [ids])).affectedRows;
    }
    const done = action === 'complete';
    const now = new Date();
    const result = await this.db.query(
      'UPDATE tasks SET done = ?, completed_at = ?, updated_at = ? WHERE id IN (?) AND done <> ?',
      [done, done ? now : null, now, ids, done]
    );
    return result.affectedRows;
  }

  // Import dari file cadangan: data divalidasi ulang dan diberi id baru.
  // Memakai transaksi, jadi tidak pernah masuk setengah-setengah.
  async importTasks(items) {
    if (!Array.isArray(items)) throw new ValidationError('File import harus berisi daftar tugas.');
    if (items.length === 0) return 0;

    const now = new Date();
    const imported = items.map((item, i) => {
      let clean;
      try {
        clean = parseNewTask(item);
      } catch (err) {
        throw new ValidationError(`Tugas ke-${i + 1} di file import tidak valid: ${err.message}`);
      }
      const done = item.done === true;
      return {
        id: crypto.randomUUID(),
        ...clean,
        done,
        createdAt: safeDate(item.createdAt, now),
        updatedAt: now,
        completedAt: done ? safeDate(item.completedAt, now) : null,
      };
    });

    await this.db.transaction(async (query) => {
      const top = await this.reserveTop(query, imported.length);
      const rows = imported.map((task, i) => toRow({ ...task, order: top + i }));
      await query(`INSERT INTO tasks (${COLUMNS}) VALUES ?`, [rows]);
    });
    return imported.length;
  }

  async clear() {
    return (await this.db.query('DELETE FROM tasks')).affectedRows;
  }
}

module.exports = { TaskStore };
