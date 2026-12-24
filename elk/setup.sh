#!/bin/bash
# Dijalankan sekali oleh service elk-setup. Aman dijalankan berulang kali.
set -euo pipefail

# Mengirim satu permintaan. Jawabannya hanya ditampilkan kalau gagal.
kirim() {
  local jawaban
  if jawaban=$(curl -sS --fail-with-body --retry 10 --retry-delay 3 --retry-all-errors \
      -H 'Content-Type: application/json' "$@" 2>&1); then
    echo "   berhasil"
  else
    echo "   GAGAL: $jawaban"
    exit 1
  fi
}

echo "1. Bentuk index: jenis setiap kolom log"
kirim -X PUT http://elasticsearch:9200/_index_template/todo-log -d '{
  "index_patterns": ["todo-log-*"],
  "template": {
    "settings": { "number_of_shards": 1, "number_of_replicas": 0 },
    "mappings": { "properties": {
      "@timestamp":  { "type": "date" },
      "layanan":     { "type": "keyword" },
      "level":       { "type": "keyword" },
      "message":     { "type": "text" },
      "method":      { "type": "keyword" },
      "url":         { "type": "keyword" },
      "status":      { "type": "integer" },
      "duration_ms": { "type": "float" },
      "request_id":  { "type": "keyword" },
      "client_ip":   { "type": "keyword" }
    } }
  }
}'

echo "2. Data view di Kibana"
kirim -X POST http://kibana:5601/api/data_views/data_view -H 'kbn-xsrf: true' -d '{
  "override": true,
  "data_view": { "id": "todo-log", "name": "Log Todo App", "title": "todo-log-*", "timeFieldName": "@timestamp" }
}'
echo "3. Jadikan data view bawaan"
kirim -X POST http://kibana:5601/api/data_views/default -H 'kbn-xsrf: true' -d '{ "data_view_id": "todo-log", "force": true }'
echo "Selesai."
