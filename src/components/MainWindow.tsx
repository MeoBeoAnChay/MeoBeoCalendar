import { useEffect, useState } from "react";
import {
  CheckCircle2,
  Circle,
  Clock,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Trash2,
} from "lucide-react";
import {
  addTask,
  deleteTask,
  getTasks,
  Task,
  toggleTaskStatus,
} from "../db";

export default function MainWindow() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [title, setTitle] = useState("");
  const [dueAt, setDueAt] = useState("");
  const [durationMin, setDurationMin] = useState(25);
  const [priority, setPriority] = useState<Task["priority"]>("medium");
  const [loading, setLoading] = useState(true);

  // State đồng hồ Pomodoro (giây)
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [isRunning, setIsRunning] = useState(false);

  async function loadTasks() {
    const data = await getTasks();
    setTasks(data);
    setLoading(false);
  }

  useEffect(() => {
    loadTasks();
  }, []);

  useEffect(() => {
    if (!isRunning) return;
    const timer = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setIsRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [isRunning]);

  async function handleAddTask(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    await addTask(title.trim(), dueAt || null, durationMin, priority);
    setTitle("");
    setDueAt("");
    setDurationMin(25);
    setPriority("medium");
    await loadTasks();
  }

  async function handleToggle(task: Task) {
    await toggleTaskStatus(task.id, task.status);
    await loadTasks();
  }

  async function handleDelete(id: number) {
    await deleteTask(id);
    await loadTasks();
  }

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, "0");
  const ss = String(secondsLeft % 60).padStart(2, "0");
  const todoCount = tasks.filter((t) => t.status === "todo").length;

  const priorityBadge: Record<Task["priority"], string> = {
    high: "bg-rose-100 text-rose-700",
    medium: "bg-amber-100 text-amber-700",
    low: "bg-emerald-100 text-emerald-700",
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 p-6">
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Header */}
        <header className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
              <span>🐱</span> MeoBeoCalendar
            </h1>
            <p className="text-sm text-slate-500">
              Còn <span className="font-semibold text-slate-700">{todoCount}</span> việc chưa hoàn thành
            </p>
          </div>
        </header>

        {/* Đồng hồ Pomodoro */}
        <section className="bg-white rounded-2xl border border-slate-200 p-5 flex items-center justify-between shadow-sm">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-slate-400">
              Tập trung (Pomodoro)
            </p>
            <div className="text-4xl font-mono font-bold text-slate-900 mt-1">
              {mm}:{ss}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setIsRunning((r) => !r)}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium transition cursor-pointer"
            >
              {isRunning ? <Pause size={16} /> : <Play size={16} />}
              {isRunning ? "Tạm dừng" : "Bắt đầu"}
            </button>
            <button
              onClick={() => {
                setIsRunning(false);
                setSecondsLeft(25 * 60);
              }}
              className="p-2 rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-600 transition cursor-pointer"
              title="Đặt lại 25 phút"
            >
              <RotateCcw size={16} />
            </button>
          </div>
        </section>

        {/* Form thêm Task */}
        <form
          onSubmit={handleAddTask}
          className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-3"
        >
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Nhập công việc mới..."
            className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 text-sm"
          />
          <div className="flex flex-wrap items-center gap-3">
            <input
              type="datetime-local"
              value={dueAt}
              onChange={(e) => setDueAt(e.target.value)}
              className="px-3 py-1.5 rounded-xl border border-slate-200 text-sm text-slate-600"
            />
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value as Task["priority"])}
              className="px-3 py-1.5 rounded-xl border border-slate-200 text-sm text-slate-600"
            >
              <option value="low">Ưu tiên thấp</option>
              <option value="medium">Ưu tiên vừa</option>
              <option value="high">Ưu tiên cao</option>
            </select>
            <input
              type="number"
              min={5}
              max={240}
              value={durationMin}
              onChange={(e) => setDurationMin(Number(e.target.value))}
              className="w-24 px-3 py-1.5 rounded-xl border border-slate-200 text-sm text-slate-600"
              title="Thời lượng (phút)"
            />
            <button
              type="submit"
              className="ml-auto flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-medium transition cursor-pointer"
            >
              <Plus size={16} /> Thêm việc
            </button>
          </div>
        </form>

        {/* Danh sách Task */}
        <section className="space-y-2">
          {loading ? (
            <p className="text-sm text-slate-400 text-center py-8">Đang tải danh sách...</p>
          ) : tasks.length === 0 ? (
            <p className="text-sm text-slate-400 text-center py-8">
              Chưa có công việc nào. Thêm việc đầu tiên ở trên nhé!
            </p>
          ) : (
            tasks.map((task) => (
              <div
                key={task.id}
                className="bg-white rounded-xl border border-slate-200 px-4 py-3 flex items-center gap-3 shadow-sm hover:border-slate-300 transition"
              >
                <button
                  onClick={() => handleToggle(task)}
                  className="text-slate-400 hover:text-indigo-600 cursor-pointer"
                >
                  {task.status === "done" ? (
                    <CheckCircle2 size={20} className="text-emerald-500" />
                  ) : (
                    <Circle size={20} />
                  )}
                </button>

                <div className="flex-1 min-w-0">
                  <p
                    className={`text-sm font-medium truncate ${
                      task.status === "done" ? "line-through text-slate-400" : "text-slate-800"
                    }`}
                  >
                    {task.title}
                  </p>
                  <div className="flex items-center gap-2 mt-1 text-xs text-slate-400">
                    {task.due_at && (
                      <span className="flex items-center gap-1">
                        <Clock size={12} /> {task.due_at.replace("T", " ")}
                      </span>
                    )}
                    <span>{task.duration_min} phút</span>
                  </div>
                </div>

                <span
                  className={`text-xs font-medium px-2.5 py-0.5 rounded-full ${priorityBadge[task.priority]}`}
                >
                  {task.priority === "high"
                    ? "Cao"
                    : task.priority === "medium"
                    ? "Vừa"
                    : "Thấp"}
                </span>

                <button
                  onClick={() => handleDelete(task.id)}
                  className="text-slate-300 hover:text-rose-500 p-1 cursor-pointer"
                  title="Xóa"
                >
                  <Trash2 size={16} />
                </button>
              </div>
            ))
          )}
        </section>
      </div>
    </div>
  );
}
