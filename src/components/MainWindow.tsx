import { FormEvent, useEffect, useMemo, useState } from "react";
import { AlarmClock, CalendarDays, ChevronLeft, ChevronRight, Moon, Pause, Pin, Play, Plus, RotateCcw, Settings, Sparkles, Trash2, Volume2 } from "lucide-react";
import { addAlarm, addSubtask, addTask, addTeamProject, getTeamProjects, setTeamProjectPinned, TeamProject, Alarm, deleteAlarm, deleteTask, getAlarms, getSetting, getTasks, reorderSubtasks, setSetting, Task, toggleAlarm, toggleTaskStatus, updateSubtaskTitle, updateTask } from "../db";
import CalendarGrid from "./CalendarGrid";
import DateTimeField from "./DateTimeField";
import TimePicker from "./TimePicker";
import TaskList from "./TaskList";
import { isPermissionGranted, requestPermission } from "@tauri-apps/plugin-notification";
import { useReminderScheduler } from "../hooks/useReminderScheduler";
import TeamWorkspace from "./TeamWorkspace";

type Page = "today" | "calendar" | "team" | "alarms" | "settings";
const navItems: { id: Page; label: string; icon: typeof CalendarDays }[] = [
  { id: "today", label: "Hôm nay", icon: Sparkles },
  { id: "calendar", label: "Lịch", icon: CalendarDays },
  { id: "alarms", label: "Báo thức", icon: AlarmClock },
  { id: "settings", label: "Cài đặt", icon: Settings },
];
const pad = (n: number) => String(n).padStart(2, "0");
const dateKey = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
const asDate = (value: string | null) => value ? new Date(value.length === 16 ? `${value}:00` : value) : null;
const formatDue = (value: string | null) => {
  const date = asDate(value);
  return date ? `${pad(date.getHours())}:${pad(date.getMinutes())}` : "";
};

export default function MainWindow() {
  const [page, setPage] = useState<Page>("today");
  const [teamProjects, setTeamProjects] = useState<TeamProject[]>([]);
  const [teamSelectionVersion, setTeamSelectionVersion] = useState(0);
  const [showTeamCreate, setShowTeamCreate] = useState(false);
  const [teamName, setTeamName] = useState("");
  const [selectedDay, setSelectedDay] = useState(() => new Date());
  const [tasks, setTasks] = useState<Task[]>([]);
  const [alarms, setAlarms] = useState<Alarm[]>([]);
  const [title, setTitle] = useState("");
  const [dueAt, setDueAt] = useState(() => `${dateKey(new Date())}T09:00`);
  const [priority, setPriority] = useState<Task["priority"]>("medium");
  const [secondsLeft, setSecondsLeft] = useState(25 * 60);
  const [isRunning, setIsRunning] = useState(false);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<"day" | "week" | "month">("week");
  const [calendarDate, setCalendarDate] = useState(new Date());
  const [alarmForm, setAlarmForm] = useState(false);
  const [calendarAdd, setCalendarAdd] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editDueAt, setEditDueAt] = useState("");
  const [editPriority, setEditPriority] = useState<Task["priority"]>("medium");
  const [alarmLabel, setAlarmLabel] = useState("");
  const [alarmTime, setAlarmTime] = useState("07:00");
  const [alarmRepeat, setAlarmRepeat] = useState("daily");
  const [dnd, setDnd] = useState(false);
  const [chibiMuted, setChibiMuted] = useState(false);
  const [notificationPermission, setNotificationPermission] = useState<"checking" | "granted" | "denied" | "unsupported">("checking");

  async function refresh() {
    const [taskRows, alarmRows, dndValue, mutedValue] = await Promise.all([getTasks(), getAlarms(), getSetting("dnd_mode"), getSetting("chibi_muted")]);
    setTasks(taskRows);
    setAlarms(alarmRows);
    setDnd(dndValue === "1");
    setChibiMuted(mutedValue === "1");
    setLoading(false);
  }
  useEffect(() => { void refresh(); void getTeamProjects().then(setTeamProjects); const handleTeamProjectsChanged = (event: Event) => { const rows = (event as CustomEvent<TeamProject[]>).detail; if (Array.isArray(rows)) setTeamProjects(rows); else void getTeamProjects().then(setTeamProjects); }; window.addEventListener("team-project-deleted", handleTeamProjectsChanged); window.addEventListener("team-project-renamed", handleTeamProjectsChanged); return () => { window.removeEventListener("team-project-deleted", handleTeamProjectsChanged); window.removeEventListener("team-project-renamed", handleTeamProjectsChanged); }; }, []);
  useEffect(() => {
    let mounted = true;
    void isPermissionGranted().then((granted) => { if (mounted) setNotificationPermission(granted ? "granted" : "denied"); }).catch(() => { if (mounted) setNotificationPermission("unsupported"); });
    return () => { mounted = false; };
  }, []);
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
    setTitle(""); setDueAt(`${dateKey(selectedDay)}T09:00`); setPriority("medium"); setCalendarAdd(false); await refresh();
  }
  async function submitAlarm(event: FormEvent) {
    event.preventDefault();
    if (!alarmLabel.trim()) return;
    await addAlarm(alarmLabel.trim(), alarmTime, alarmRepeat);
    setAlarmLabel(""); setAlarmForm(false); await refresh();
  }

  function startEditing(task: Task) {
    setEditingTask(task);
    setEditTitle(task.title);
    setEditDueAt(task.due_at?.slice(0, 16) ?? "");
    setEditPriority(task.priority);
  }

  async function saveTaskEdit(event: FormEvent) {
    event.preventDefault();
    if (!editingTask || !editTitle.trim()) return;
    await updateTask(editingTask.id, editTitle.trim(), editDueAt || null, editPriority);
    setEditingTask(null);
    await refresh();
  }

  async function moveTaskToDate(id: number, date: Date, hour?: number) {
    const task = tasks.find((item) => item.id === id);
    if (!task) return;
    const oldTime = formatDue(task.due_at) || "09:00";
    const time = hour === undefined ? oldTime : `${pad(hour)}:${oldTime.slice(3) || "00"}`;
    await updateTask(task.id, task.title, `${dateKey(date)}T${time}`, task.priority);
    await refresh();
  }

  function startCreatingAt(date: Date, hour: number) {
    setTitle("");
    setPriority("medium");
    setDueAt(`${dateKey(date)}T${pad(hour)}:00`);
    setCalendarAdd(true);
    setView("day");
  }

  function navigateCalendar(direction: -1 | 1) {
    const next = new Date(calendarDate);
    if (view === "month") next.setMonth(next.getMonth() + direction);
    else next.setDate(next.getDate() + direction * (view === "week" ? 7 : 1));
    setCalendarDate(next);
  }

  function chooseSelectedDay(date: Date) {
    setSelectedDay(date);
    setDueAt((current) => `${dateKey(date)}T${current.slice(11, 16) || "09:00"}`);
  }

  function navigateSelectedDay(direction: -1 | 1) {
    const next = new Date(selectedDay);
    next.setDate(next.getDate() + direction);
    chooseSelectedDay(next);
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
    : calendarDate.toLocaleDateString("vi-VN", view === "day" ? { weekday: "long", day: "numeric", month: "long", year: "numeric" } : { month: "long", year: "numeric" });
  const eventsFor = (date: Date) => tasks.filter((task) => task.parent_id == null && task.due_at && asDate(task.due_at) && dateKey(asDate(task.due_at)!) === dateKey(date));
  const selectedDayKey = dateKey(selectedDay);
  const selectedParentIds = new Set(tasks.filter((task) => task.parent_id == null && task.due_at?.slice(0, 10) === selectedDayKey).map((task) => task.id));
  const selectedDayTasks = tasks.filter((task) => task.parent_id == null ? selectedParentIds.has(task.id) : selectedParentIds.has(task.parent_id));
  useReminderScheduler(tasks, alarms, dnd, notificationPermission === "granted");

  async function enableNotifications() {
    try {
      const permission = await requestPermission();
      setNotificationPermission(permission === "granted" ? "granted" : "denied");
    } catch {
      setNotificationPermission("unsupported");
    }
  }

  return (
    <div className="h-screen min-h-[580px] bg-[#f8f8fb] text-slate-800 flex flex-col overflow-hidden">
      <header data-tauri-drag-region className="h-12 shrink-0 border-b border-slate-200/80 bg-white flex items-center px-5 gap-2 select-none">
        <span className="text-lg">🐱</span><span className="text-xs font-semibold text-slate-600">MeoBeoCalendar</span>
        <div className="ml-auto rounded-full bg-slate-100 px-3 py-1 text-xs text-slate-600">Còn <b className="text-slate-800">{todoCount}</b> việc</div>
      </header>
      <div className="flex min-h-0 flex-1">
        <aside className="w-[220px] shrink-0 border-r border-slate-200 bg-white px-4 py-5">
          <nav className="space-y-1">{navItems.map(({ id, label, icon: Icon }) => <button key={id} onClick={() => { if (id === "today") { const today = new Date(); setSelectedDay(today); setDueAt(`${dateKey(today)}T09:00`); } setPage(id); }} className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-medium transition ${page === id ? "bg-indigo-50 text-indigo-700" : "text-slate-600 hover:bg-slate-50"}`}><Icon size={18} strokeWidth={1.8} />{label}</button>)}</nav>
          <section className="mt-7 border-t border-slate-100 pt-4">
            <div className="mb-2 flex items-center justify-between px-1"><span className="text-[10px] font-bold tracking-wide text-slate-400">KHÔNG GIAN NHÓM</span><button onClick={() => setShowTeamCreate((open) => !open)} className="text-[11px] font-semibold text-violet-600 hover:text-violet-700"><Plus size={12} className="mr-0.5 inline"/>Tạo nhóm</button></div>
            {showTeamCreate && <form onSubmit={async (event) => { event.preventDefault(); const name = teamName.trim(); if (!name) return; const key = name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().replace(/[^A-Z0-9]+/g, "").slice(0, 6) || "TEAM"; try { await addTeamProject(name, key); const rows = await getTeamProjects(); setTeamProjects(rows); window.dispatchEvent(new CustomEvent("team-project-created", { detail: rows[rows.length - 1]?.id })); setTeamName(""); setShowTeamCreate(false); } catch { window.alert("Mã dự án đã tồn tại. Hãy đổi tên nhóm."); } }} className="mb-2 flex gap-1"><input autoFocus value={teamName} onChange={(event) => setTeamName(event.target.value)} placeholder="Tên nhóm" className="min-w-0 w-full rounded-lg border border-slate-200 px-2 py-1.5 text-xs outline-none focus:border-violet-400"/><button aria-label="Tạo nhóm" className="rounded-lg bg-violet-600 px-2 text-white"><Plus size={14}/></button></form>}
            <div className="space-y-1">{teamProjects.map((project, index) => <div key={project.id} className="group flex items-center rounded-xl hover:bg-slate-50"><button onClick={() => { setPage("team"); setTeamSelectionVersion((version) => version + 1); window.dispatchEvent(new CustomEvent("team-project-select", { detail: project.id })); }} className="flex min-w-0 flex-1 items-center gap-2 rounded-xl px-2.5 py-2 text-left text-xs text-slate-700"><span className={`h-2.5 w-2.5 shrink-0 rounded-[3px] ${index % 2 ? "bg-orange-500" : "bg-violet-500"}`}/><span className="min-w-0 flex-1 truncate">{project.name}</span></button><button aria-label={project.is_pinned ? `B? ghim ${project.name}` : `Ghim ${project.name}`} title={project.is_pinned ? "B? ghim" : "Ghim nh?m"} onClick={async (event) => { event.stopPropagation(); await setTeamProjectPinned(project.id, !project.is_pinned); setTeamProjects(await getTeamProjects()); }} className={`mr-1 rounded-md p-1.5 transition hover:bg-violet-50 hover:text-violet-700 ${project.is_pinned ? "text-violet-600" : "text-slate-300 opacity-0 group-hover:opacity-100"}`}><Pin size={13} className={project.is_pinned ? "fill-current" : ""}/></button></div>)}</div>
          </section>
          <div className="mt-auto" />
        </aside>
        <main className="min-w-0 flex-1 overflow-y-auto px-7 py-6">
          {page === "today" && <div className="mx-auto max-w-6xl space-y-2.5">
            <section className="flex min-h-[96px] items-center justify-between rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-sm">
              <div><div className="mb-2 inline-flex rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold tracking-wide text-slate-500">TẬP TRUNG · POMODORO</div><div className="font-mono text-[36px] font-bold leading-none tracking-tight text-slate-900">{minutes}:{seconds}</div></div>
              <div className="flex gap-2"><button onClick={() => setIsRunning((running) => !running)} className="flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700">{isRunning ? <Pause size={16} /> : <Play size={16} fill="currentColor" />}{isRunning ? "Tạm dừng" : "Bắt đầu"}</button><button aria-label="Đặt lại Pomodoro" onClick={() => { setIsRunning(false); setSecondsLeft(25 * 60); }} className="rounded-xl border border-slate-200 p-2.5 text-slate-600 hover:bg-slate-50"><RotateCcw size={17} /></button></div>
            </section>
            <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-2.5 shadow-sm">
              <div><h2 className="text-sm font-semibold capitalize text-slate-800">{selectedDayKey === dateKey(new Date()) ? "Hôm nay" : selectedDay.toLocaleDateString("vi-VN", { weekday: "long" })}</h2><p className="mt-0.5 text-xs capitalize text-slate-500">{selectedDay.toLocaleDateString("vi-VN", { day: "numeric", month: "long", year: "numeric" })}</p></div>
              <div className="flex items-center gap-2"><button type="button" aria-label="Ngày trước" onClick={() => navigateSelectedDay(-1)} className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50"><ChevronLeft size={16} /></button><label className="flex h-9 items-center gap-2 rounded-lg border border-slate-200 px-2 text-xs text-slate-600"><CalendarDays size={15} /><input type="date" aria-label="Chọn ngày hiển thị" value={selectedDayKey} onChange={(event) => { if (event.target.value) chooseSelectedDay(new Date(`${event.target.value}T12:00:00`)); }} className="bg-transparent outline-none" /></label><button type="button" aria-label="Ngày sau" onClick={() => navigateSelectedDay(1)} className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-50"><ChevronRight size={16} /></button><button type="button" onClick={() => { const today = new Date(); chooseSelectedDay(today); }} className="rounded-lg bg-indigo-50 px-3 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-100">Hôm nay</button></div>
            </section>
            <form onSubmit={submitTask} className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-white p-2.5 shadow-sm">
              <input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Nhập công việc mới..." aria-label="Tên công việc" className="min-w-[160px] flex-1 rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100" />
              <DateTimeField compact value={dueAt} onChange={setDueAt} />
              <select value={priority} onChange={(event) => setPriority(event.target.value as Task["priority"])} aria-label="Mức ưu tiên" className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-600"><option value="high">Cao</option><option value="medium">Vừa</option><option value="low">Thấp</option></select>
              <button className="flex items-center gap-1.5 rounded-xl bg-indigo-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-800"><Plus size={16} />Thêm việc</button>
            </form>
            {loading ? <div className="py-12 text-center text-sm text-slate-400">Đang tải công việc...</div> : <TaskList tasks={selectedDayTasks} selectedDate={selectedDay} onToggle={async (task) => { await toggleTaskStatus(task.id, task.status); await refresh(); }} onDelete={async (id) => { await deleteTask(id); await refresh(); }} onAddSubtask={async (parentId, childTitle) => { await addSubtask(parentId, childTitle); await refresh(); }} onUpdateSubtask={async (id, childTitle) => { await updateSubtaskTitle(id, childTitle); await refresh(); }} onReorderSubtasks={async (parentId, ids) => { await reorderSubtasks(parentId, ids); await refresh(); }} />}
          </div>}

          {page === "calendar" && <div className="mx-auto max-w-5xl space-y-5"><div className="flex flex-wrap items-end justify-between gap-3"><div><h1 className="text-2xl font-bold tracking-tight">Lịch trình</h1><p className="mt-1 text-sm capitalize text-slate-500">{calendarTitle}</p></div><div className="flex items-center gap-2"><div className="flex rounded-xl bg-slate-100 p-1"><button onClick={() => setView("month")} className={`rounded-lg px-3 py-1.5 text-sm ${view === "month" ? "bg-white font-semibold shadow-sm" : "text-slate-500"}`}>Tháng</button><button onClick={() => setView("week")} className={`rounded-lg px-3 py-1.5 text-sm ${view === "week" ? "bg-white font-semibold shadow-sm" : "text-slate-500"}`}>Tuần</button><button onClick={() => setView("day")} className={`rounded-lg px-3 py-1.5 text-sm ${view === "day" ? "bg-white font-semibold shadow-sm" : "text-slate-500"}`}>Ngày</button></div><button onClick={() => { setCalendarAdd((open) => !open); setTitle(""); setDueAt(`${dateKey(calendarDate)}T09:00`); }} className="flex items-center gap-1 rounded-xl bg-indigo-700 px-3 py-2 text-sm font-semibold text-white"><Plus size={16} />Thêm lịch</button></div></div>
            <div className="flex items-center justify-between"><div className="flex gap-1"><button aria-label="Khoảng trước" onClick={() => navigateCalendar(-1)} className="rounded-lg border border-slate-200 bg-white p-2 hover:bg-slate-50"><ChevronLeft size={16} /></button><button aria-label="Khoảng sau" onClick={() => navigateCalendar(1)} className="rounded-lg border border-slate-200 bg-white p-2 hover:bg-slate-50"><ChevronRight size={16} /></button><button onClick={() => setCalendarDate(new Date())} className="ml-1 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-600">Hôm nay</button></div></div>
            {calendarAdd && <form onSubmit={submitTask} className="flex flex-wrap items-center gap-2 rounded-2xl border border-indigo-100 bg-white p-3 shadow-sm"><input autoFocus value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Tên lịch hẹn..." className="min-w-[180px] flex-1 rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-indigo-400" /><DateTimeField compact value={dueAt} onChange={setDueAt} /><select value={priority} onChange={(event) => setPriority(event.target.value as Task["priority"])} className="rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-600"><option value="high">Cao</option><option value="medium">Vừa</option><option value="low">Thấp</option></select><button className="rounded-xl bg-indigo-700 px-4 py-2.5 text-sm font-semibold text-white">Lưu lịch</button></form>}
            <CalendarGrid view={view} weekDays={weekDays} monthDays={monthCells} calendarDate={calendarDate} eventsFor={eventsFor} onEdit={startEditing} onMove={moveTaskToDate} onSelectDate={(date) => { setCalendarDate(date); setView("day"); }} onCreateAt={startCreatingAt} />
          </div>}

          {page === "team" && <TeamWorkspace selectionVersion={teamSelectionVersion} onProjectsChanged={setTeamProjects} />}

          {page === "alarms" && <div className="mx-auto max-w-4xl space-y-5"><div className="flex items-end justify-between"><div><h1 className="text-2xl font-bold tracking-tight">Báo thức</h1><p className="mt-1 text-sm text-slate-500">{alarms.filter((alarm) => alarm.is_active).length} báo thức đang bật</p></div><button onClick={() => setAlarmForm((open) => !open)} className="flex items-center gap-1.5 rounded-xl bg-indigo-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-800"><Plus size={16} />Thêm báo thức</button></div>
            {alarmForm && <form onSubmit={submitAlarm} className="flex flex-wrap items-end gap-3 rounded-2xl border border-indigo-100 bg-white p-4 shadow-sm"><label className="min-w-[180px] flex-1 text-xs font-medium text-slate-500">Tên báo thức<input autoFocus value={alarmLabel} onChange={(event) => setAlarmLabel(event.target.value)} placeholder="Ví dụ: Nghỉ trưa" className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-indigo-400" /></label><label className="text-xs font-medium text-slate-500">Giờ<TimePicker compact value={alarmTime} onChange={setAlarmTime} /></label><label className="text-xs font-medium text-slate-500">Lặp lại<select value={alarmRepeat} onChange={(event) => setAlarmRepeat(event.target.value)} className="mt-1.5 block rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-700"><option value="daily">Hằng ngày</option><option value="weekdays">Thứ 2 – Thứ 6</option><option value="weekend">Cuối tuần</option></select></label><button className="rounded-xl bg-indigo-700 px-4 py-2.5 text-sm font-semibold text-white">Lưu báo thức</button></form>}
            {alarms.length === 0 ? <div className="rounded-2xl border border-dashed border-slate-300 bg-white py-12 text-center text-sm text-slate-500">Chưa có báo thức nào. Tạo báo thức đầu tiên nhé!</div> : <div className="space-y-3">{alarms.map((alarm) => <div key={alarm.id} className="flex items-center gap-5 rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-sm"><div className={`font-mono text-[32px] font-bold tracking-tight ${alarm.is_active ? "text-slate-900" : "text-slate-300"}`}>{alarm.time}</div><div className="min-w-0 flex-1"><div className={`font-semibold ${alarm.is_active ? "text-slate-800" : "text-slate-400"}`}>{alarm.label}</div><div className="mt-2 flex gap-1">{(alarm.repeat_days === "weekdays" ? ["T2", "T3", "T4", "T5", "T6"] : alarm.repeat_days === "weekend" ? ["T7", "CN"] : ["Hằng ngày"]).map((day) => <span key={day} className="rounded-full bg-indigo-50 px-2 py-1 text-[11px] text-indigo-700">{day}</span>)}</div></div><button role="switch" aria-checked={!!alarm.is_active} aria-label={`Bật tắt ${alarm.label}`} onClick={async () => { await toggleAlarm(alarm.id, !alarm.is_active); await refresh(); }} className={`relative h-6 w-11 rounded-full transition ${alarm.is_active ? "bg-indigo-700" : "bg-slate-300"}`}><span className={`absolute top-1 h-4 w-4 rounded-full bg-white shadow transition ${alarm.is_active ? "left-6" : "left-1"}`} /></button><button aria-label="Xóa báo thức" onClick={async () => { await deleteAlarm(alarm.id); await refresh(); }} className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-500"><Trash2 size={16} /></button></div>)}</div>}
          </div>}

          {page === "settings" && <div className="mx-auto max-w-3xl space-y-5"><div><h1 className="text-2xl font-bold tracking-tight">Cài đặt</h1><p className="mt-1 text-sm text-slate-500">Tùy chỉnh trải nghiệm MeoBeoCalendar</p></div><section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"><div className="border-b border-slate-100 px-5 py-4"><h2 className="font-semibold">Tùy chọn chung</h2></div><SettingRow icon={Moon} title="Không làm phiền" description="Tạm ngưng các lời nhắc trong khi bạn cần tập trung" checked={dnd} onChange={async (value) => { setDnd(value); await setSetting("dnd_mode", value ? "1" : "0"); }} /><SettingRow icon={Volume2} title="Tắt tiếng Chibi" description="Không phát âm thanh khi Chibi nhắc việc" checked={chibiMuted} onChange={async (value) => { setChibiMuted(value); await setSetting("chibi_muted", value ? "1" : "0"); }} /></section><section className="flex items-center gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className="min-w-0 flex-1"><h2 className="font-semibold">Thông báo hệ thống</h2><p className="mt-1 text-sm text-slate-500">Bật để nhận báo thức và nhắc việc khi tới giờ.</p></div><button type="button" disabled={notificationPermission === "checking" || notificationPermission === "granted" || notificationPermission === "unsupported"} onClick={() => void enableNotifications()} className="shrink-0 rounded-xl bg-indigo-700 px-4 py-2 text-sm font-semibold text-white disabled:bg-slate-200 disabled:text-slate-500">{notificationPermission === "granted" ? "Đã bật" : notificationPermission === "checking" ? "Đang kiểm tra..." : notificationPermission === "unsupported" ? "Không khả dụng" : "Bật thông báo"}</button></section><section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><h2 className="font-semibold">Dữ liệu</h2><p className="mt-1 text-sm text-slate-500">Công việc, báo thức và tùy chọn được lưu cục bộ trên thiết bị này.</p></section></div>}
        </main>
        {editingTask && <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/30 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget) setEditingTask(null); }}><form onSubmit={saveTaskEdit} className="w-full max-w-md space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl"><div><h2 className="text-lg font-bold">Chỉnh sửa lịch / việc</h2><p className="mt-1 text-sm text-slate-500">Cập nhật nội dung hoặc ngày giờ.</p></div><label className="block text-sm font-medium text-slate-600">Tên<input autoFocus required value={editTitle} onChange={(event) => setEditTitle(event.target.value)} className="mt-1.5 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-indigo-400" /></label><div className="space-y-1.5"><span className="block text-sm font-medium text-slate-600">Ngày và giờ</span><DateTimeField value={editDueAt} onChange={setEditDueAt} /></div><label className="block text-sm font-medium text-slate-600">Mức ưu tiên<select value={editPriority} onChange={(event) => setEditPriority(event.target.value as Task["priority"])} className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-800"><option value="high">Cao</option><option value="medium">Vừa</option><option value="low">Thấp</option></select></label><div className="flex justify-end gap-2 pt-1"><button type="button" onClick={() => setEditingTask(null)} className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50">Hủy</button><button className="rounded-xl bg-indigo-700 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-800">Lưu thay đổi</button></div></form></div>}
      </div>
    </div>
  );
}

function SettingRow({ icon: Icon, title, description, checked, onChange }: { icon: typeof Moon; title: string; description: string; checked: boolean; onChange: (value: boolean) => void | Promise<void> }) {
  return <div className="flex items-center gap-3 px-5 py-4"><span className="rounded-xl bg-slate-100 p-2.5 text-slate-600"><Icon size={18} /></span><div className="flex-1"><div className="text-sm font-medium">{title}</div><div className="mt-0.5 text-xs text-slate-500">{description}</div></div><button role="switch" aria-checked={checked} onClick={() => void onChange(!checked)} className={`relative h-6 w-11 rounded-full transition ${checked ? "bg-indigo-700" : "bg-slate-300"}`}><span className={`absolute top-1 h-4 w-4 rounded-full bg-white shadow transition ${checked ? "left-6" : "left-1"}`} /></button></div>;
}
