#!/bin/sh
# Berhasil (exit 0) hanya jika MySQL sudah menerima koneksi jaringan dan
# user aplikasi bisa menjalankan query di databasenya.
# Pesan errornya sengaja tidak disembunyikan, supaya penyebabnya terlihat di:
#   docker inspect todo-db --format "{{json .State.Health}}"
[ "${1:-}" = diam ] && exec 2>/dev/null
MYSQL_PWD="$MYSQL_PASSWORD" exec mysql -h 127.0.0.1 -u "$MYSQL_USER" "$MYSQL_DATABASE" -e 'SELECT 1' >/dev/null
