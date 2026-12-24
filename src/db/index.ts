import Database from "@tauri-apps/plugin-sql";

export interface Task {
  id: number;
  title: string;
  note: string;
  due_at: string | null;
  duration_min: number;
  priority: "low" | "medium" | "high";
  status: "todo" | "done";
  notify_email: number;
  email_sent_at: string | null;
  created_at: string;
}

export interface Alarm {
  id: number;
  label: string;
  time: string;
  repeat_days: string;
  sound: string;
  is_active: number;
}

let dbInstance: Database | null = null;

export async function getDb(): Promise<Database> {
  if (!dbInstance) {
    dbInstance = await Database.load("sqlite:meobeo.db");
    await runMigrations(dbInstance);
  }
  return dbInstance;
}

async function runMigrations(db: Database) {
  await db.execute(`CREATE TABLE IF NOT EXISTS tasks (
    id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, note TEXT NOT NULL DEFAULT '',
    due_at TEXT, duration_min INTEGER NOT NULL DEFAULT 25, priority TEXT NOT NULL DEFAULT 'medium',
    status TEXT NOT NULL DEFAULT 'todo', notify_email INTEGER NOT NULL DEFAULT 0,
    email_sent_at TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
  )`);
  await db.execute(`CREATE TABLE IF NOT EXISTS alarms (
    id INTEGER PRIMARY KEY AUTOINCREMENT, label TEXT NOT NULL, time TEXT NOT NULL,
    repeat_days TEXT NOT NULL DEFAULT 'daily', sound TEXT NOT NULL DEFAULT 'default', is_active INTEGER NOT NULL DEFAULT 1
  )`);
  await db.execute(`CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)`);
  await db.execute(`INSERT OR IGNORE INTO settings (key, value) VALUES ('dnd_mode', '0'), ('chibi_muted', '0'), ('autostart', '0')`);
}

export async function getTasks(): Promise<Task[]> {
  const db = await getDb();
  return db.select<Task[]>("SELECT * FROM tasks ORDER BY status ASC, due_at IS NULL, due_at ASC, id DESC");
}

export async function addTask(title: string, dueAt: string | null = null, durationMin = 25, priority: Task["priority"] = "medium") {
  const db = await getDb();
  await db.execute("INSERT INTO tasks (title, due_at, duration_min, priority) VALUES ($1, $2, $3, $4)", [title, dueAt, durationMin, priority]);
}

export async function toggleTaskStatus(id: number, currentStatus: Task["status"]) {
  const db = await getDb();
  await db.execute("UPDATE tasks SET status = $1 WHERE id = $2", [currentStatus === "done" ? "todo" : "done", id]);
}

export async function deleteTask(id: number) {
  const db = await getDb();
  await db.execute("DELETE FROM tasks WHERE id = $1", [id]);
}

export async function getAlarms(): Promise<Alarm[]> {
  const db = await getDb();
  return db.select<Alarm[]>("SELECT * FROM alarms ORDER BY time ASC, id ASC");
}

export async function addAlarm(label: string, time: string, repeatDays: string) {
  const db = await getDb();
  await db.execute("INSERT INTO alarms (label, time, repeat_days) VALUES ($1, $2, $3)", [label, time, repeatDays]);
}

export async function toggleAlarm(id: number, active: boolean) {
  const db = await getDb();
  await db.execute("UPDATE alarms SET is_active = $1 WHERE id = $2", [active ? 1 : 0, id]);
}

export async function deleteAlarm(id: number) {
  const db = await getDb();
  await db.execute("DELETE FROM alarms WHERE id = $1", [id]);
}

export async function getSetting(key: string, fallback = "0"): Promise<string> {
  const db = await getDb();
  const rows = await db.select<{ value: string }[]>("SELECT value FROM settings WHERE key = $1", [key]);
  return rows[0]?.value ?? fallback;
}

export async function setSetting(key: string, value: string) {
  const db = await getDb();
  await db.execute("INSERT INTO settings (key, value) VALUES ($1, $2) ON CONFLICT(key) DO UPDATE SET value = excluded.value", [key, value]);
}
