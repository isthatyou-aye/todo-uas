#!/bin/sh
# Dijalankan DI DALAM container database oleh scripts/restore.ps1.
# Memasukkan /tmp/restore.sql ke database.
set -eu
export MYSQL_PWD="$MYSQL_PASSWORD"
mysql -h 127.0.0.1 -u "$MYSQL_USER" --default-character-set=utf8mb4 "$MYSQL_DATABASE" < /tmp/restore.sql
rm -f /tmp/restore.sql
