-- ميعاد: جدول المواعيد (ديمو)
-- name بيحفظ الأحرف الأولى بس، ومفيش عمود لأرقام التليفونات
CREATE TABLE IF NOT EXISTS appointments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  day TEXT NOT NULL,
  slot TEXT NOT NULL,
  name TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (day, slot)
);

CREATE INDEX IF NOT EXISTS idx_appointments_day ON appointments (day);
