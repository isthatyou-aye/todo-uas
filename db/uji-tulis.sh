#!/bin/sh
# Membuktikan database hasil restore bisa DITULIS, bukan hanya dibaca:
# INSERT satu baris, SELECT baris itu, lalu hapus lagi.
set -eu
export MYSQL_PWD="$MYSQL_PASSWORD"
mysql -h 127.0.0.1 -u "$MYSQL_USER" -t "$MYSQL_DATABASE" <<'SQL'
INSERT INTO tasks (id, title, notes, tags, subtasks, created_at, updated_at)
VALUES ('uji-restore', 'Uji tulis setelah restore', '', '[]', '[]', UTC_TIMESTAMP(3), UTC_TIMESTAMP(3));
SELECT id, title, created_at FROM tasks WHERE id = 'uji-restore';
DELETE FROM tasks WHERE id = 'uji-restore';
SQL
