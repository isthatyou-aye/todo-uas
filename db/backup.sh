#!/bin/sh
# Dijalankan DI DALAM container database oleh scripts/backup.ps1.
# Mengekspor database ke /tmp/backup.sql dengan mysqldump.
#
# --single-transaction : potret data yang konsisten walaupun aplikasi sedang
#                        menulis, tanpa mengunci tabel (InnoDB)
# --no-tablespaces     : tidak membutuhkan hak akses admin
set -eu
export MYSQL_PWD="$MYSQL_PASSWORD"

rm -f /tmp/backup.sql
mysqldump -h 127.0.0.1 -u "$MYSQL_USER" --single-transaction --no-tablespaces \
  --default-character-set=utf8mb4 "$MYSQL_DATABASE" > /tmp/backup.part

# Baris penutup ini hanya ada kalau dump selesai sampai akhir
tail -n 1 /tmp/backup.part | grep -q 'Dump completed' || { echo 'Dump tidak lengkap' >&2; exit 1; }
mv /tmp/backup.part /tmp/backup.sql
