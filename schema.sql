-- ميعاد: جدول المواعيد
CREATE TABLE IF NOT EXISTS appointments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  day TEXT NOT NULL,
  slot TEXT NOT NULL,
  name TEXT NOT NULL,
  phone TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (day, slot)
);

CREATE INDEX IF NOT EXISTS idx_appointments_day ON appointments (day);
