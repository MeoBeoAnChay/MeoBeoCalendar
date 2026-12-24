import Database from "@tauri-apps/plugin-sql";

export interface Task {
  id: number;
  title: string;
  note: string;
  due_at: string | null;       // Định dạng ISO: "2026-12-25T09:00"
  duration_min: number;        // Thời lượng ước tính (phút)
  priority: "low" | "medium" | "high";
  status: "todo" | "done";
  notify_email: number;        // 0 = tắt, 1 = bật
  email_sent_at: string | null;
  created_at: string;
}

export interface Alarm {
  id: number;
  label: string;
  time: string;                // "07:30"
  repeat_days: string;         // Ví dụ: "1,2,3,4,5" (T2-T6) hoặc "daily"
  sound: string;
  is_active: number;           // 0 = tắt, 1 = bật
}

let dbInstance: Database | null = null;

export async function getDb(): Promise<Database> {
  if (dbInstance) return dbInstance;

  dbInstance = await Database.load("sqlite:meobeo.db");
  await runMigrations(dbInstance);
  return dbInstance;
}

async function runMigrations(db: Database) {
  await db.execute(`
    CREATE TABLE IF NOT EXISTS tasks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      due_at TEXT,
      duration_min INTEGER NOT NULL DEFAULT 25,
      priority TEXT NOT NULL DEFAULT 'medium',
      status TEXT NOT NULL DEFAULT 'todo',
      notify_email INTEGER NOT NULL DEFAULT 0,
      email_sent_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );
  `);

  await db.execute(`
    CREATE TABLE IF NOT EXISTS alarms (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      label TEXT NOT NULL,
      time TEXT NOT NULL,
      repeat_days TEXT NOT NULL DEFAULT 'daily',
      sound TEXT NOT NULL DEFAULT 'default',
      is_active INTEGER NOT NULL DEFAULT 1
    );
  `);

  await db.execute(`
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `);

  // Giá trị mặc định lần đầu mở app
  await db.execute(`
    INSERT OR IGNORE INTO settings (key, value) VALUES
      ('dnd_mode', '0'),
      ('chibi_muted', '0'),
      ('autostart', '0');
  `);
}

// --- Các hàm CRUD cơ bản cho Tasks ---

export async function getTasks(): Promise<Task[]> {
  const db = await getDb();
  return db.select<Task[]>(
    "SELECT * FROM tasks ORDER BY status ASC, due_at IS NULL, due_at ASC, id DESC"
  );
}

export async function addTask(
  title: string,
  dueAt: string | null = null,
  durationMin = 25,
  priority: Task["priority"] = "medium",
  note = "",
  notifyEmail = false
): Promise<void> {
  const db = await getDb();
  await db.execute(
    `INSERT INTO tasks (title, note, due_at, duration_min, priority, notify_email)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [title, note, dueAt, durationMin, priority, notifyEmail ? 1 : 0]
  );
}

export async function toggleTaskStatus(id: number, currentStatus: Task["status"]): Promise<void> {
  const db = await getDb();
  const next = currentStatus === "done" ? "todo" : "done";
  await db.execute("UPDATE tasks SET status = $1 WHERE id = $2", [next, id]);
}

export async function deleteTask(id: number): Promise<void> {
  const db = await getDb();
  await db.execute("DELETE FROM tasks WHERE id = $1", [id]);
}
