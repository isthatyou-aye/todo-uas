-- Dijalankan otomatis saat database development pertama kali dibuat.
-- Database terpisah untuk tes, karena tes menghapus seluruh isi tabel.
CREATE DATABASE IF NOT EXISTS todo_test;
GRANT ALL PRIVILEGES ON todo_test.* TO 'todo_dev'@'%';
