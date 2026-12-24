import { FormEvent, useEffect, useMemo, useState } from "react";
import { AlarmClock, CalendarDays, Check, ChevronLeft, ChevronRight, Circle, Clock3, Moon, Pause, Play, Plus, RotateCcw, Settings, Sparkles, Trash2, Volume2 } from "lucide-react";
import { addAlarm, addTask, Alarm, deleteAlarm, deleteTask, getAlarms, getSetting, getTasks, setSetting, Task, toggleAlarm, toggleTaskStatus } from "../db";

type Page = "today" | "calendar" | "alarms" | "settings";
const navItems: { id: Page; label: string; icon: typeof CalendarDays }[] = [
  { id: "today", label: "Hôm nay", icon: Sparkles },
  { id: "calendar", label: "Lịch", icon: CalendarDays },
  { id: "alarms", label: "Báo thức", icon: AlarmClock },
  { id: "settings", label: "Cài đặt", icon: Settings },
];
const priorityName: Record<Task["priority"], string> = { high: "Cao", medium: "Vừa", low: "Thấp" };
const priorityStyle: Record<Task["priority"], string> = { high: "bg-rose-50 text-rose-700 ring-rose-200", medium: "bg-amber-50 text-amber-700 ring-amber-200", low: "bg-teal-50 text-teal-700 ring-teal-200" };
const pad = (n: number) => String(n).padStart(2, "0");
const dateKey = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
const asDate = (value: string | null) => value ? new Date(value.length === 16 ? `${value}:00` : value) : null;
const formatDue = (value: string | null) => {
  const date = asDate(value);
  return date ? `${pad(date.getHours())}:${pad(date.getMinutes())}` : "";
};

export default function MainWindow() {
  const [page, setPage] = useState<Page>("today");
  const [tasks, setTasks] = useState<Task[]>([]);
  const [alarms, setAlarms] = useState<Alarm[]>([]);
  const [title, setTitle] = useState("");
  const [dueAt, setDueAt] = useState("");
  const [priority, setPriority] = useState<Task["priority"]>("medium");
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [isRunning, setIsRunning] = useState(false);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<"week" | "month">("week");
  const [calendarDate, setCalendarDate] = useState(new Date());
  const [alarmForm, setAlarmForm] = useState(false);
  const [calendarAdd, setCalendarAdd] = useState(false);
  const [alarmLabel, setAlarmLabel] = useState("");
  const [alarmTime, setAlarmTime] = useState("07:00");
  const [alarmRepeat, setAlarmRepeat] = useState("daily");
  const [dnd, setDnd] = useState(false);
  const [chibiMuted, setChibiMuted] = useState(false);

  async function refresh() {
    const [taskRows, alarmRows, dndValue, mutedValue] = await Promise.all([getTasks(), getAlarms(), getSetting("dnd_mode"), getSetting("chibi_muted")]);
    setTasks(taskRows);
    setAlarms(alarmRows);
    setDnd(dndValue === "1");
    setChibiMuted(mutedValue === "1");
    setLoading(false);
  }
  useEffect(() => { void refresh(); }, []);
  useEffect(() => {
    if (!isRunning) return;
    const timer = window.setInterval(() => setSecondsLeft((previous) => {
      if (previous <= 1) { setIsRunning(false); return 0; }
      return previous - 1;
    }), 1000);
    return () => window.clearInterval(timer);
  }, [isRunning]);

  async function submitTask(event: FormEvent) {
    event.preventDefault();
    if (!title.trim()) return;
    await addTask(title.trim(), dueAt || null, 25, priority);
    setTitle(""); setDueAt(""); setPriority("medium"); setCalendarAdd(false); await refresh();
  }
  async function submitAlarm(event: FormEvent) {
    event.preventDefault();
    if (!alarmLabel.trim()) return;
    await addAlarm(alarmLabel.trim(), alarmTime, alarmRepeat);
    setAlarmLabel(""); setAlarmForm(false); await refresh();
  }

  const todoCount = tasks.filter((task) => task.status === "todo").length;
  const minutes = pad(Math.floor(secondsLeft / 60));
  const seconds = pad(secondsLeft % 60);
  const weekStart = useMemo(() => {
    const date = new Date(calendarDate); date.setHours(0, 0, 0, 0); date.setDate(date.getDate() - ((date.getDay() + 6) % 7)); return date;
  }, [calendarDate]);
  const weekDays = useMemo(() => Array.from({ length: 7 }, (_, index) => { const date = new Date(weekStart); date.setDate(date.getDate() + index); return date; }), [weekStart]);
  const monthStart = useMemo(() => new Date(calendarDate.getFullYear(), calendarDate.getMonth(), 1), [calendarDate]);
  const monthCells = useMemo(() => {
    const start = new Date(monthStart); start.setDate(1 - ((start.getDay() + 6) % 7));
    return Array.from({ length: 42 }, (_, index) => { const date = new Date(start); date.setDate(start.getDate() + index); return date; });
  }, [monthStart]);
  const calendarTitle = view === "week"
    ? `${pad(weekStart.getDate())} – ${pad(weekDays[6].getDate())} ${weekDays[6].toLocaleDateString("vi-VN", { month: "long", year: "numeric" })}`
    : calendarDate.toLocaleDateString("vi-VN", { month: "long", year: "numeric" });
  const eventsFor = (date: Date) => tasks.filter((task) => task.due_at && asDate(task.due_at) && dateKey(asDate(task.due_at)!) === dateKey(date));

  return (
    <div className="h-screen min-h-[580px] bg-[#f8f8fb] text-slate-800 flex flex-col overflow-hidden">
      <header data-tauri-drag-region className="h-12 shrink-0 border-b border-slate-200/80 bg-white flex items-center px-5 gap-2 select-none">
        <span className="text-lg">🐱</span><span className="text-xs font-semibold text-slate-600">MeoBeoCalendar</span>
        <div className="ml-auto rounded-full bg-slate-100 px-3 py-1 text-xs text-slate-600">Còn <b className="text-slate-800">{todoCount}</b> việc</div>
      </header>
      <div className="flex min-h-0 flex-1">
        <aside className="w-[220px] shrink-0 border-r border-slate-200 bg-white px-4 py-5">
          <div className="mb-5 flex items-center gap-3 px-2"><span className="grid h-11 w-11 place-items-center rounded-2xl bg-indigo-50 text-2xl">🐱</span><div><div className="font-bold tracking-tight">MeoBeoCalendar</div><div className="mt-1 text-xs text-slate-500">Còn {todoCount} việc</div></div></div>
          <div className="mb-3 border-t border-slate-100" />
          <nav className="space-y-1">{navItems.map(({ id, label, icon: Icon }) => <button key={id} onClick={() => setPage(id)} className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-medium transition ${page === id ? "bg-indigo-50 text-indigo-700" : "text-slate-600 hover:bg-slate-50"}`}><Icon size={18} strokeWidth={1.8} />{label}</button>)}</nav>
          <div className="mt-auto" />
        </aside>
        <main className="min-w-0 flex-1 overflow-y-auto px-7 py-6">
          {page === "today" && <div className="mx-auto max-w-4xl space-y-3">
            <section className="flex min-h-[120px] items-center justify-between rounded-2xl border border-slate-200 bg-white px-6 py-5 shadow-sm">
              <div><div className="mb-2 inline-flex rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold tracking-wide text-slate-500">TẬP TRUNG · POMODORO</div><div className="font-mono text-[42px] font-bold leading-none tracking-tight text-slate-900">{minutes}:{seconds}</div></div>
              <div className="flex gap-2"><button onClick={() => setIsRunning((running) => !running)} className="flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700">{isRunning ? <Pause size={16} /> : <Play size={16} fill="currentColor" />}{isRunning ? "Tạm dừng" : "Bắt đầu"}</button><button aria-label="Đặt lại Pomodoro" onClick={() => { setIsRunning(false); setSecondsLeft(25 * 60); }} className="rounded-xl border border-slate-200 p-2.5 text-slate-600 hover:bg-slate-50"><RotateCcw size={17} /></button></div>
            </section>
            <form onSubmit={submitTask} className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
              <input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Nhập công việc mới..." aria-label="Tên công việc" className="min-w-[160px] flex-1 rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100" />
              <input type="datetime-local" value={dueAt} onChange={(event) => setDueAt(event.target.value)} aria-label="Ngày và giờ" className="w-[190px] rounded-xl border border-slate-200 px-2 py-2.5 text-xs text-slate-600 outline-none focus:border-indigo-400" />
              <select value={priority} onChange={(event) => setPriority(event.target.value as Task["priority"])} aria-label="Mức ưu tiên" className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-600"><option value="high">Cao</option><option value="medium">Vừa</option><option value="low">Thấp</option></select>
              <button className="flex items-center gap-1.5 rounded-xl bg-indigo-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-800"><Plus size={16} />Thêm việc</button>
            </form>
            {loading ? <div className="py-12 text-center text-sm text-slate-400">Đang tải công việc...</div> : tasks.length === 0 ? <div className="rounded-2xl border border-dashed border-slate-300 py-12 text-center text-sm text-slate-500">Chưa có công việc. Thêm việc đầu tiên ở phía trên nhé!</div> : <section className="space-y-2">{tasks.map((task) => <div key={task.id} className="group flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-3.5 py-3 shadow-sm transition hover:border-slate-300">
              <button aria-label={task.status === "done" ? "Đánh dấu chưa xong" : "Đánh dấu hoàn thành"} onClick={async () => { await toggleTaskStatus(task.id, task.status); await refresh(); }} className={`shrink-0 ${task.status === "done" ? "text-emerald-500" : "text-slate-300 hover:text-indigo-600"}`}>{task.status === "done" ? <span className="grid h-5 w-5 place-items-center rounded-full bg-emerald-500 text-white"><Check size={13} /></span> : <Circle size={21} />}</button>
              <div className="min-w-0 flex-1"><p className={`truncate text-sm font-medium ${task.status === "done" ? "text-slate-400 line-through" : "text-slate-800"}`}>{task.title}</p>{task.due_at && <p className="mt-1 flex items-center gap-1 text-xs text-slate-400"><Clock3 size={12} />{asDate(task.due_at)?.toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit" })} · {formatDue(task.due_at)}</p>}</div>
              <span className={`rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset ${priorityStyle[task.priority]}`}>{priorityName[task.priority]}</span><button aria-label="Xóa công việc" onClick={async () => { await deleteTask(task.id); await refresh(); }} className="rounded-lg p-2 text-slate-300 opacity-0 transition hover:bg-rose-50 hover:text-rose-500 group-hover:opacity-100"><Trash2 size={16} /></button>
            </div>)}</section>}
          </div>}

          {page === "calendar" && <div className="mx-auto max-w-5xl space-y-5"><div className="flex flex-wrap items-end justify-between gap-3"><div><h1 className="text-2xl font-bold tracking-tight">Lịch trình</h1><p className="mt-1 text-sm capitalize text-slate-500">{calendarTitle}</p></div><div className="flex items-center gap-2"><div className="flex rounded-xl bg-slate-100 p-1"><button onClick={() => setView("month")} className={`rounded-lg px-3 py-1.5 text-sm ${view === "month" ? "bg-white font-semibold shadow-sm" : "text-slate-500"}`}>Tháng</button><button onClick={() => setView("week")} className={`rounded-lg px-3 py-1.5 text-sm ${view === "week" ? "bg-white font-semibold shadow-sm" : "text-slate-500"}`}>Tuần</button></div><button onClick={() => { setCalendarAdd((open) => !open); setTitle(""); setDueAt(`${dateKey(calendarDate)}T09:00`); }} className="flex items-center gap-1 rounded-xl bg-indigo-700 px-3 py-2 text-sm font-semibold text-white"><Plus size={16} />Thêm lịch</button></div></div>
            <div className="flex items-center justify-between"><div className="flex gap-1"><button aria-label="Khoảng trước" onClick={() => { const next = new Date(calendarDate); next.setDate(next.getDate() + (view === "week" ? -7 : -30)); setCalendarDate(next); }} className="rounded-lg border border-slate-200 bg-white p-2 hover:bg-slate-50"><ChevronLeft size={16} /></button><button aria-label="Khoảng sau" onClick={() => { const next = new Date(calendarDate); next.setDate(next.getDate() + (view === "week" ? 7 : 30)); setCalendarDate(next); }} className="rounded-lg border border-slate-200 bg-white p-2 hover:bg-slate-50"><ChevronRight size={16} /></button><button onClick={() => setCalendarDate(new Date())} className="ml-1 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-600">Hôm nay</button></div></div>
            {calendarAdd && <form onSubmit={submitTask} className="flex flex-wrap items-center gap-2 rounded-2xl border border-indigo-100 bg-white p-3 shadow-sm"><input autoFocus value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Tên lịch hẹn..." className="min-w-[180px] flex-1 rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-indigo-400" /><input type="datetime-local" value={dueAt} onChange={(event) => setDueAt(event.target.value)} className="rounded-xl border border-slate-200 px-2 py-2.5 text-xs text-slate-600" /><select value={priority} onChange={(event) => setPriority(event.target.value as Task["priority"])} className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-600"><option value="high">Cao</option><option value="medium">Vừa</option><option value="low">Thấp</option></select><button className="rounded-xl bg-indigo-700 px-4 py-2.5 text-sm font-semibold text-white">Lưu lịch</button></form>}
            {view === "week" ? <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"><div className="grid grid-cols-7 border-b border-slate-200">{weekDays.map((date, index) => <div key={dateKey(date)} className={`border-r border-slate-100 px-2 py-3 text-center last:border-r-0 ${dateKey(date) === dateKey(new Date()) ? "bg-indigo-50/60" : ""}`}><div className="text-xs text-slate-500">{["Thứ 2", "Thứ 3", "Thứ 4", "Thứ 5", "Thứ 6", "Thứ 7", "Chủ Nhật"][index]}</div><div className={`mx-auto mt-1 grid h-7 w-7 place-items-center rounded-lg text-sm font-semibold ${dateKey(date) === dateKey(new Date()) ? "bg-indigo-700 text-white" : "text-slate-700"}`}>{date.getDate()}</div></div>)}</div><div className="grid min-h-[400px] grid-cols-7">{weekDays.map((date) => <div key={dateKey(date)} className={`min-h-[400px] border-r border-slate-100 p-2 last:border-r-0 ${dateKey(date) === dateKey(new Date()) ? "bg-indigo-50/20" : ""}`}><div className="space-y-2">{eventsFor(date).map((task) => <div key={task.id} className={`rounded-lg border-l-[3px] px-2 py-1.5 text-xs ${task.status === "done" ? "border-emerald-400 bg-emerald-50 text-emerald-800" : task.priority === "high" ? "border-rose-400 bg-rose-50 text-rose-800" : task.priority === "medium" ? "border-amber-400 bg-amber-50 text-amber-800" : "border-indigo-400 bg-indigo-50 text-indigo-800"}`}><div className="font-semibold">{formatDue(task.due_at)}</div><div className="mt-0.5 line-clamp-3">{task.title}</div></div>)}</div></div>)}</div></div> : <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"><div className="grid grid-cols-7 border-b border-slate-200">{["Thứ 2", "Thứ 3", "Thứ 4", "Thứ 5", "Thứ 6", "Thứ 7", "Chủ Nhật"].map((name) => <div key={name} className="p-3 text-center text-xs font-medium text-slate-500">{name}</div>)}</div><div className="grid grid-cols-7">{monthCells.map((date) => <div key={dateKey(date)} className={`min-h-[100px] border-b border-r border-slate-100 p-2 ${date.getMonth() !== calendarDate.getMonth() ? "bg-slate-50/70 text-slate-300" : ""}`}><div className={`mb-1 grid h-6 w-6 place-items-center rounded-full text-xs ${dateKey(date) === dateKey(new Date()) ? "bg-indigo-700 font-semibold text-white" : ""}`}>{date.getDate()}</div>{eventsFor(date).slice(0, 2).map((task) => <div key={task.id} title={task.title} className="mb-1 truncate rounded bg-indigo-50 px-1.5 py-1 text-[10px] text-indigo-700">{formatDue(task.due_at)} {task.title}</div>)}</div>)}</div></div>}
          </div>}

          {page === "alarms" && <div className="mx-auto max-w-4xl space-y-5"><div className="flex items-end justify-between"><div><h1 className="text-2xl font-bold tracking-tight">Báo thức</h1><p className="mt-1 text-sm text-slate-500">{alarms.filter((alarm) => alarm.is_active).length} báo thức đang bật</p></div><button onClick={() => setAlarmForm((open) => !open)} className="flex items-center gap-1.5 rounded-xl bg-indigo-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-800"><Plus size={16} />Thêm báo thức</button></div>
            {alarmForm && <form onSubmit={submitAlarm} className="flex flex-wrap items-end gap-3 rounded-2xl border border-indigo-100 bg-white p-4 shadow-sm"><label className="min-w-[180px] flex-1 text-xs font-medium text-slate-500">Tên báo thức<input autoFocus value={alarmLabel} onChange={(event) => setAlarmLabel(event.target.value)} placeholder="Ví dụ: Nghỉ trưa" className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-indigo-400" /></label><label className="text-xs font-medium text-slate-500">Giờ<input type="time" value={alarmTime} onChange={(event) => setAlarmTime(event.target.value)} className="mt-1.5 block rounded-xl border border-slate-200 px-3 py-2.5 text-sm text-slate-800" /></label><label className="text-xs font-medium text-slate-500">Lặp lại<select value={alarmRepeat} onChange={(event) => setAlarmRepeat(event.target.value)} className="mt-1.5 block rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700"><option value="daily">Hằng ngày</option><option value="weekdays">Thứ 2 – Thứ 6</option><option value="weekend">Cuối tuần</option></select></label><button className="rounded-xl bg-indigo-700 px-4 py-2.5 text-sm font-semibold text-white">Lưu báo thức</button></form>}
            {alarms.length === 0 ? <div className="rounded-2xl border border-dashed border-slate-300 bg-white py-12 text-center text-sm text-slate-500">Chưa có báo thức nào. Tạo báo thức đầu tiên nhé!</div> : <div className="space-y-3">{alarms.map((alarm) => <div key={alarm.id} className="flex items-center gap-5 rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-sm"><div className={`font-mono text-[32px] font-bold tracking-tight ${alarm.is_active ? "text-slate-900" : "text-slate-300"}`}>{alarm.time}</div><div className="min-w-0 flex-1"><div className={`font-semibold ${alarm.is_active ? "text-slate-800" : "text-slate-400"}`}>{alarm.label}</div><div className="mt-2 flex gap-1">{(alarm.repeat_days === "weekdays" ? ["T2", "T3", "T4", "T5", "T6"] : alarm.repeat_days === "weekend" ? ["T7", "CN"] : ["Hằng ngày"]).map((day) => <span key={day} className="rounded-full bg-indigo-50 px-2 py-1 text-[11px] text-indigo-700">{day}</span>)}</div></div><button role="switch" aria-checked={!!alarm.is_active} aria-label={`Bật tắt ${alarm.label}`} onClick={async () => { await toggleAlarm(alarm.id, !alarm.is_active); await refresh(); }} className={`relative h-6 w-11 rounded-full transition ${alarm.is_active ? "bg-indigo-700" : "bg-slate-300"}`}><span className={`absolute top-1 h-4 w-4 rounded-full bg-white shadow transition ${alarm.is_active ? "left-6" : "left-1"}`} /></button><button aria-label="Xóa báo thức" onClick={async () => { await deleteAlarm(alarm.id); await refresh(); }} className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-500"><Trash2 size={16} /></button></div>)}</div>}
          </div>}

          {page === "settings" && <div className="mx-auto max-w-3xl space-y-5"><div><h1 className="text-2xl font-bold tracking-tight">Cài đặt</h1><p className="mt-1 text-sm text-slate-500">Tùy chỉnh trải nghiệm MeoBeoCalendar</p></div><section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"><div className="border-b border-slate-100 px-5 py-4"><h2 className="font-semibold">Tùy chọn chung</h2></div><SettingRow icon={Moon} title="Không làm phiền" description="Tạm ngưng các lời nhắc trong khi bạn cần tập trung" checked={dnd} onChange={async (value) => { setDnd(value); await setSetting("dnd_mode", value ? "1" : "0"); }} /><SettingRow icon={Volume2} title="Tắt tiếng Chibi" description="Không phát âm thanh khi Chibi nhắc việc" checked={chibiMuted} onChange={async (value) => { setChibiMuted(value); await setSetting("chibi_muted", value ? "1" : "0"); }} /></section><section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><h2 className="font-semibold">Dữ liệu</h2><p className="mt-1 text-sm text-slate-500">Công việc, báo thức và tùy chọn được lưu cục bộ trên thiết bị này.</p></section></div>}
        </main>
      </div>
    </div>
  );
}

function SettingRow({ icon: Icon, title, description, checked, onChange }: { icon: typeof Moon; title: string; description: string; checked: boolean; onChange: (value: boolean) => void | Promise<void> }) {
  return <div className="flex items-center gap-3 px-5 py-4"><span className="rounded-xl bg-slate-100 p-2.5 text-slate-600"><Icon size={18} /></span><div className="flex-1"><div className="text-sm font-medium">{title}</div><div className="mt-0.5 text-xs text-slate-500">{description}</div></div><button role="switch" aria-checked={checked} onClick={() => void onChange(!checked)} className={`relative h-6 w-11 rounded-full transition ${checked ? "bg-indigo-700" : "bg-slate-300"}`}><span className={`absolute top-1 h-4 w-4 rounded-full bg-white shadow transition ${checked ? "left-6" : "left-1"}`} /></button></div>;
}
