import Database from "@tauri-apps/plugin-sql";

export interface Task {
  id: number;
  parent_id: number | null;
  sort_order: number;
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

export interface TeamProject { id: number; name: string; key: string; is_pinned: number; created_at: string }
export interface TeamIssue { id: number; project_id: number; title: string; description: string; assignee: string; priority: Task["priority"]; status: "todo" | "in_progress" | "review" | "done"; due_date: string | null; created_at: string; comment_count: number }
export interface TeamIssueComment { id: number; issue_id: number; author: string; body: string; created_at: string }
export interface TeamIssueHistory { id: number; issue_id: number; action: string; detail: string; created_at: string }
export type DocumentProvider = "canva" | "google_docs" | "google_sheets" | "google_slides" | "figma" | "word" | "excel" | "ppt" | "pdf" | "image" | "other";
export interface WorkspaceDocument { id: number; workspace_id: number; title: string; description: string | null; kind: "link" | "file"; provider: DocumentProvider; url: string | null; file_path: string | null; file_name: string | null; file_size: number | null; mime_type: string | null; is_pinned: number; created_by: string; created_at: string; updated_at: string }

let dbInstance: Database | null = null;

export async function getDb(): Promise<Database> {
  if (!dbInstance) {
    const db = await Database.load("sqlite:meobeo.db");
    await runMigrations(db);
    dbInstance = db;
  }
  return dbInstance;
}

async function runMigrations(db: Database) {
  await db.execute(`CREATE TABLE IF NOT EXISTS tasks (
    id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, note TEXT NOT NULL DEFAULT '',
    due_at TEXT, duration_min INTEGER NOT NULL DEFAULT 25, priority TEXT NOT NULL DEFAULT 'medium',
    status TEXT NOT NULL DEFAULT 'todo', notify_email INTEGER NOT NULL DEFAULT 0,
    email_sent_at TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    parent_id INTEGER REFERENCES tasks(id) ON DELETE CASCADE,
    sort_order INTEGER NOT NULL DEFAULT 0
  )`);
  const taskColumns = await db.select<{ name: string }[]>("PRAGMA table_info(tasks)");
  if (!taskColumns.some((column) => column.name === "parent_id")) {
    await db.execute("ALTER TABLE tasks ADD COLUMN parent_id INTEGER REFERENCES tasks(id) ON DELETE CASCADE");
  }
  if (!taskColumns.some((column) => column.name === "sort_order")) {
    await db.execute("ALTER TABLE tasks ADD COLUMN sort_order INTEGER NOT NULL DEFAULT 0");
  }
  await db.execute("CREATE INDEX IF NOT EXISTS idx_tasks_parent_id ON tasks(parent_id)");
  await db.execute(`CREATE TABLE IF NOT EXISTS alarms (
    id INTEGER PRIMARY KEY AUTOINCREMENT, label TEXT NOT NULL, time TEXT NOT NULL,
    repeat_days TEXT NOT NULL DEFAULT 'daily', sound TEXT NOT NULL DEFAULT 'default', is_active INTEGER NOT NULL DEFAULT 1
  )`);
  await db.execute(`CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)`);
  await db.execute(`CREATE TABLE IF NOT EXISTS team_projects (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, key TEXT NOT NULL UNIQUE, is_pinned INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')))`);
  const projectColumns = await db.select<{ name: string }[]>("PRAGMA table_info(team_projects)");
  if (!projectColumns.some((column) => column.name === "is_pinned")) await db.execute("ALTER TABLE team_projects ADD COLUMN is_pinned INTEGER NOT NULL DEFAULT 0");
  await db.execute(`CREATE TABLE IF NOT EXISTS team_issues (id INTEGER PRIMARY KEY AUTOINCREMENT, project_id INTEGER NOT NULL REFERENCES team_projects(id) ON DELETE CASCADE, title TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', assignee TEXT NOT NULL DEFAULT '', priority TEXT NOT NULL DEFAULT 'medium', status TEXT NOT NULL DEFAULT 'todo', due_date TEXT, created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')))`);
  await db.execute(`CREATE TABLE IF NOT EXISTS team_issue_comments (id INTEGER PRIMARY KEY AUTOINCREMENT, issue_id INTEGER NOT NULL REFERENCES team_issues(id) ON DELETE CASCADE, author TEXT NOT NULL, body TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')))`);
  await db.execute(`CREATE TABLE IF NOT EXISTS team_issue_history (id INTEGER PRIMARY KEY AUTOINCREMENT, issue_id INTEGER NOT NULL REFERENCES team_issues(id) ON DELETE CASCADE, action TEXT NOT NULL, detail TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')))`);
  await db.execute(`CREATE TABLE IF NOT EXISTS workspace_documents (id INTEGER PRIMARY KEY AUTOINCREMENT, workspace_id INTEGER NOT NULL REFERENCES team_projects(id) ON DELETE CASCADE, title TEXT NOT NULL, description TEXT, kind TEXT NOT NULL CHECK(kind IN ('link','file')), provider TEXT NOT NULL DEFAULT 'other', url TEXT, file_path TEXT, file_name TEXT, file_size INTEGER, mime_type TEXT, is_pinned INTEGER NOT NULL DEFAULT 0, created_by TEXT NOT NULL DEFAULT 'Bạn', created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')), updated_at TEXT NOT NULL DEFAULT (datetime('now','localtime')))`);
  await db.execute(`INSERT OR IGNORE INTO settings (key, value) VALUES ('dnd_mode', '0'), ('chibi_muted', '0'), ('autostart', '0')`);
}

export async function getTeamProjects(): Promise<TeamProject[]> { const db = await getDb(); return db.select<TeamProject[]>("SELECT * FROM team_projects ORDER BY is_pinned DESC, id"); }
export async function getWorkspaceDocuments(workspaceId: number): Promise<WorkspaceDocument[]> { const db = await getDb(); return db.select<WorkspaceDocument[]>("SELECT * FROM workspace_documents WHERE workspace_id = $1 ORDER BY is_pinned DESC, updated_at DESC", [workspaceId]); }
export async function addWorkspaceDocument(doc: Pick<WorkspaceDocument, "workspace_id" | "title" | "description" | "kind" | "provider" | "url" | "file_path" | "file_name" | "file_size" | "mime_type" | "is_pinned">) { const db = await getDb(); await db.execute("INSERT INTO workspace_documents (workspace_id,title,description,kind,provider,url,file_path,file_name,file_size,mime_type,is_pinned) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)", [doc.workspace_id,doc.title,doc.description,doc.kind,doc.provider,doc.url,doc.file_path,doc.file_name,doc.file_size,doc.mime_type,doc.is_pinned]); }
export async function updateWorkspaceDocument(id: number, title: string, description: string) { const db = await getDb(); await db.execute("UPDATE workspace_documents SET title=$1, description=$2, updated_at=datetime('now','localtime') WHERE id=$3", [title,description,id]); }
export async function setWorkspaceDocumentPinned(id: number, pinned: boolean) { const db = await getDb(); await db.execute("UPDATE workspace_documents SET is_pinned=$1, updated_at=datetime('now','localtime') WHERE id=$2", [pinned ? 1 : 0,id]); }
export async function deleteWorkspaceDocument(id: number) { const db = await getDb(); await db.execute("DELETE FROM workspace_documents WHERE id=$1", [id]); }
export async function addTeamProject(name: string, key: string) { const db = await getDb(); await db.execute("INSERT INTO team_projects (name, key) VALUES ($1, $2)", [name, key]); }
export async function setTeamProjectPinned(id: number, pinned: boolean) { const db = await getDb(); await db.execute("UPDATE team_projects SET is_pinned = $1 WHERE id = $2", [pinned ? 1 : 0, id]); }
export async function updateTeamProjectName(id: number, name: string) { const db = await getDb(); await db.execute("UPDATE team_projects SET name = $1 WHERE id = $2", [name, id]); }
export async function deleteTeamProject(id: number) { const db = await getDb(); await db.execute("DELETE FROM team_issue_comments WHERE issue_id IN (SELECT id FROM team_issues WHERE project_id = $1)", [id]); await db.execute("DELETE FROM team_issue_history WHERE issue_id IN (SELECT id FROM team_issues WHERE project_id = $1)", [id]); await db.execute("DELETE FROM team_issues WHERE project_id = $1", [id]); await db.execute("DELETE FROM team_projects WHERE id = $1", [id]); }
export async function getTeamIssues(projectId: number): Promise<TeamIssue[]> { const db = await getDb(); return db.select<TeamIssue[]>("SELECT team_issues.*, (SELECT COUNT(*) FROM team_issue_comments WHERE issue_id = team_issues.id) AS comment_count FROM team_issues WHERE project_id = $1 ORDER BY id DESC", [projectId]); }
export async function addTeamIssue(issue: Pick<TeamIssue, "project_id" | "title" | "description" | "assignee" | "priority" | "due_date"> & { status?: TeamIssue["status"] }) { const db = await getDb(); const result = await db.execute("INSERT INTO team_issues (project_id, title, description, assignee, priority, due_date, status) VALUES ($1, $2, $3, $4, $5, $6, $7)", [issue.project_id, issue.title, issue.description, issue.assignee, issue.priority, issue.due_date, issue.status ?? "todo"]); if (result.lastInsertId) await db.execute("INSERT INTO team_issue_history (issue_id, action, detail) VALUES ($1, $2, $3)", [result.lastInsertId, "Tạo task", issue.title]); }
export async function updateTeamIssue(id: number, issue: Pick<TeamIssue, "title" | "description" | "assignee" | "priority" | "due_date">) { const db = await getDb(); await db.execute("UPDATE team_issues SET title = $1, description = $2, assignee = $3, priority = $4, due_date = $5 WHERE id = $6", [issue.title, issue.description, issue.assignee, issue.priority, issue.due_date, id]); await db.execute("INSERT INTO team_issue_history (issue_id, action, detail) VALUES ($1, $2, $3)", [id, "Cập nhật task", issue.title]); }
export async function updateTeamIssueStatus(id: number, status: TeamIssue["status"]) { const db = await getDb(); await db.execute("UPDATE team_issues SET status = $1 WHERE id = $2", [status, id]); await db.execute("INSERT INTO team_issue_history (issue_id, action, detail) VALUES ($1, $2, $3)", [id, "Đổi trạng thái", status]); }
export async function getTeamIssueComments(issueId: number): Promise<TeamIssueComment[]> { const db = await getDb(); return db.select<TeamIssueComment[]>("SELECT * FROM team_issue_comments WHERE issue_id = $1 ORDER BY id DESC", [issueId]); }
export async function addTeamIssueComment(issueId: number, body: string) { const db = await getDb(); await db.execute("INSERT INTO team_issue_comments (issue_id, author, body) VALUES ($1, $2, $3)", [issueId, "Bạn", body]); await db.execute("INSERT INTO team_issue_history (issue_id, action, detail) VALUES ($1, $2, $3)", [issueId, "Bình luận", body]); }
export async function getTeamIssueHistory(issueId: number): Promise<TeamIssueHistory[]> { const db = await getDb(); return db.select<TeamIssueHistory[]>("SELECT * FROM team_issue_history WHERE issue_id = $1 ORDER BY id DESC", [issueId]); }
export async function getTeamProjectHistory(projectId: number): Promise<(TeamIssueHistory & { task_title: string })[]> { const db = await getDb(); return db.select<(TeamIssueHistory & { task_title: string })[]>("SELECT team_issue_history.*, team_issues.title AS task_title FROM team_issue_history JOIN team_issues ON team_issues.id = team_issue_history.issue_id WHERE team_issues.project_id = $1 ORDER BY team_issue_history.id DESC", [projectId]); }
export async function deleteTeamIssue(id: number) { const db = await getDb(); await db.execute("DELETE FROM team_issues WHERE id = $1", [id]); }

export async function getTasks(): Promise<Task[]> {
  const db = await getDb();
  return db.select<Task[]>("SELECT * FROM tasks ORDER BY due_at IS NULL ASC, due_at ASC, id DESC");
}

export async function addTask(title: string, dueAt: string | null = null, durationMin = 25, priority: Task["priority"] = "medium") {
  const db = await getDb();
  await db.execute("INSERT INTO tasks (title, due_at, duration_min, priority) VALUES ($1, $2, $3, $4)", [title, dueAt, durationMin, priority]);
}

export async function addSubtask(parentId: number, title: string) {
  const db = await getDb();
  await db.execute("INSERT INTO tasks (title, parent_id, priority, sort_order) VALUES ($1, $2, 'medium', (SELECT COALESCE(MAX(sort_order), -1) + 1 FROM tasks WHERE parent_id = $2))", [title, parentId]);
}

export async function updateSubtaskTitle(id: number, title: string) {
  const db = await getDb();
  await db.execute("UPDATE tasks SET title = $1 WHERE id = $2 AND parent_id IS NOT NULL", [title, id]);
}

export async function reorderSubtasks(parentId: number, ids: number[]) {
  const db = await getDb();
  for (const [index, id] of ids.entries()) {
    await db.execute("UPDATE tasks SET sort_order = $1 WHERE id = $2 AND parent_id = $3", [index, id, parentId]);
  }
}

export async function toggleTaskStatus(id: number, currentStatus: Task["status"]) {
  const db = await getDb();
  await db.execute("UPDATE tasks SET status = $1 WHERE id = $2", [currentStatus === "done" ? "todo" : "done", id]);
}

export async function updateTask(id: number, title: string, dueAt: string | null, priority: Task["priority"]) {
  const db = await getDb();
  await db.execute("UPDATE tasks SET title = $1, due_at = $2, priority = $3 WHERE id = $4", [title, dueAt, priority, id]);
}

export async function deleteTask(id: number) {
  const db = await getDb();
  await db.execute("DELETE FROM tasks WHERE parent_id = $1", [id]);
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
