#!/bin/sh
# Satu baris ringkasan isi database, untuk membandingkan sebelum dan sesudah
# restore. Checksum dihitung dari SELURUH isi tabel: kalau satu huruf saja
# berbeda, nilainya ikut berbeda.
set -eu
export MYSQL_PWD="$MYSQL_PASSWORD"
q() { mysql -h 127.0.0.1 -u "$MYSQL_USER" -N -B "$MYSQL_DATABASE" -e "$1"; }
printf 'total=%s selesai=%s checksum=%s\n' \
  "$(q 'SELECT COUNT(*) FROM tasks')" \
  "$(q 'SELECT COUNT(*) FROM tasks WHERE done')" \
  "$(q 'CHECKSUM TABLE tasks' | cut -f2)"
