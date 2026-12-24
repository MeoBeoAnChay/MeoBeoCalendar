import type { DragEvent } from "react";
import { Check, X } from "lucide-react";
import type { Task } from "../db";

interface CalendarGridProps {
  view: "day" | "week" | "month";
  weekDays: Date[];
  monthDays: Date[];
  calendarDate: Date;
  eventsFor: (date: Date) => Task[];
  onEdit: (task: Task) => void;
  onMove: (taskId: number, date: Date, hour?: number) => void;
  onSelectDate: (date: Date) => void;
  onCreateAt: (date: Date, hour: number) => void;
}

const dateKey = (date: Date) => {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};
const timeOf = (value: string | null) => value?.slice(11, 16) ?? "";
const weekdayLabels = ["Thứ 2", "Thứ 3", "Thứ 4", "Thứ 5", "Thứ 6", "Thứ 7", "Chủ Nhật"];

export default function CalendarGrid({ view, weekDays, monthDays, calendarDate, eventsFor, onEdit, onMove, onSelectDate, onCreateAt }: CalendarGridProps) {
  const today = dateKey(new Date());

  function dropOnDate(event: DragEvent<HTMLElement>, date: Date, hour?: number) {
    event.preventDefault();
    const id = Number(event.dataTransfer.getData("text/task-id"));
    if (Number.isInteger(id) && id > 0) void onMove(id, date, hour);
  }

  function taskCard(task: Task, compact = false) {
    const overdue = task.status === "todo" && !!task.due_at && task.due_at.slice(0, 10) < today;
    const color = task.status === "done"
      ? "border-emerald-400 bg-emerald-50 text-emerald-800"
      : overdue
        ? "border-rose-500 bg-rose-50 text-rose-800"
      : task.priority === "high"
        ? "border-rose-400 bg-rose-50 text-rose-800"
        : task.priority === "medium"
          ? "border-amber-400 bg-amber-50 text-amber-800"
          : "border-indigo-400 bg-indigo-50 text-indigo-800";
    const marker = task.status === "done"
      ? <span className="inline-grid h-3.5 w-3.5 shrink-0 place-items-center rounded-full bg-emerald-500 text-white"><Check size={10} /></span>
      : overdue ? <span className="inline-grid h-3.5 w-3.5 shrink-0 place-items-center rounded-full bg-rose-500 text-white"><X size={10} /></span> : null;
    return <button key={task.id} type="button" draggable onDragStart={(event) => event.dataTransfer.setData("text/task-id", String(task.id))} onClick={(event) => { event.stopPropagation(); onEdit(task); }} title={`${task.title} · bấm để chỉnh sửa, kéo để đổi ngày`} className={`block w-full truncate rounded-md border-l-[3px] text-left hover:brightness-[0.98] focus:outline-none focus:ring-2 focus:ring-indigo-300 ${color} ${compact ? "mb-1 px-1.5 py-1 text-[10px]" : "rounded-lg px-2 py-1.5 text-xs"}`}>
      {compact ? <span className="flex items-center gap-1">{marker}<span className="truncate">{timeOf(task.due_at)} {task.title}</span></span> : <><span className="flex items-center gap-1.5 font-semibold">{marker}{timeOf(task.due_at)}</span><span className="mt-0.5 block line-clamp-3">{task.title}</span></>}
    </button>;
  }

  if (view === "day") {
    let nextTop = 0;
    const dayRows = Array.from({ length: 24 }, (_, hour) => {
      const tasks = eventsFor(calendarDate).filter((task) => Number(timeOf(task.due_at).slice(0, 2)) === hour).sort((a, b) => timeOf(a.due_at).localeCompare(timeOf(b.due_at)));
      const row = { hour, top: nextTop, height: Math.max(64, tasks.length * 32), tasks };
      nextTop += row.height;
      return row;
    });

    return <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex items-center gap-3 border-b border-slate-200 px-5 py-4"><span className="grid h-10 w-10 place-items-center rounded-xl bg-indigo-50 text-lg font-bold text-indigo-700">{calendarDate.getDate()}</span><div><div className="font-semibold">{calendarDate.toLocaleDateString("vi-VN", { weekday: "long" })}</div><div className="text-xs capitalize text-slate-500">{calendarDate.toLocaleDateString("vi-VN", { day: "numeric", month: "long", year: "numeric" })}</div></div><span className="ml-auto text-xs text-slate-400">GMT+7 · bấm giờ trống để thêm lịch</span></div>
      <div className="max-h-[calc(100vh-250px)] min-h-[420px] overflow-y-auto"><div className="relative grid grid-cols-[64px_minmax(0,1fr)]" style={{ height: nextTop }}>
        {dayRows.map(({ hour, height }) => <div key={hour} className="contents"><div className="relative border-r border-slate-200 pr-2 text-right text-[11px] text-slate-500" style={{ height }}><span className="relative -top-2">{String(hour).padStart(2, "0")}:00</span></div><button type="button" aria-label={`Thêm lịch lúc ${String(hour).padStart(2, "0")}:00`} onClick={() => onCreateAt(calendarDate, hour)} onDragOver={(event) => event.preventDefault()} onDrop={(event) => dropOnDate(event, calendarDate, hour)} className="border-b border-r border-slate-100 text-left hover:bg-indigo-50/40" style={{ height }} /></div>)}
        {dayRows.flatMap(({ hour, top, tasks }) => tasks.map((task, index) => {
          const time = timeOf(task.due_at) || "09:00";
          const overdue = task.status === "todo" && !!task.due_at && task.due_at.slice(0, 10) < today;
          const color = task.status === "done" ? "border-emerald-500 bg-emerald-50 text-emerald-900" : overdue || task.priority === "high" ? "border-rose-500 bg-rose-50 text-rose-900" : task.priority === "medium" ? "border-amber-500 bg-amber-50 text-amber-900" : "border-indigo-500 bg-indigo-50 text-indigo-900";
          const marker = task.status === "done" ? <span className="inline-grid h-3.5 w-3.5 shrink-0 place-items-center rounded-full bg-emerald-500 text-white"><Check size={10} /></span> : overdue ? <span className="inline-grid h-3.5 w-3.5 shrink-0 place-items-center rounded-full bg-rose-500 text-white"><X size={10} /></span> : null;
          return <button key={task.id} type="button" draggable onDragStart={(event) => event.dataTransfer.setData("text/task-id", String(task.id))} onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.stopPropagation(); dropOnDate(event, calendarDate, hour); }} onClick={() => onEdit(task)} className={`absolute left-[72px] right-3 z-10 h-[30px] overflow-hidden rounded-lg border-l-4 px-3 py-1 text-left text-xs shadow-sm hover:brightness-[0.98] ${color}`} style={{ top: top + index * 32 }} title={`${time} · ${task.title} · bấm để chỉnh sửa, kéo để đổi giờ`}><span className="flex items-center gap-1.5 font-semibold">{marker}{time} · {task.title}</span></button>;
        }))}
      </div></div>
    </div>;
  }

  if (view === "week") return <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
    <div className="grid grid-cols-7 border-b border-slate-200">{weekDays.map((date, index) => <button type="button" key={dateKey(date)} onClick={() => onSelectDate(date)} className={`border-r border-slate-100 px-2 py-3 text-center last:border-r-0 hover:bg-indigo-50/60 ${dateKey(date) === today ? "bg-indigo-50/60" : ""}`}><div className="text-xs text-slate-500">{weekdayLabels[index]}</div><div className={`mx-auto mt-1 grid h-7 w-7 place-items-center rounded-lg text-sm font-semibold ${dateKey(date) === today ? "bg-indigo-700 text-white" : "text-slate-700"}`}>{date.getDate()}</div></button>)}</div>
    <div className="grid min-h-[400px] grid-cols-7">{weekDays.map((date) => <div key={dateKey(date)} onDragOver={(event) => event.preventDefault()} onDrop={(event) => dropOnDate(event, date)} className={`min-h-[400px] border-r border-slate-100 p-2 last:border-r-0 ${dateKey(date) === today ? "bg-indigo-50/20" : ""}`}><div className="min-h-full space-y-2">{eventsFor(date).map((task) => taskCard(task))}</div></div>)}</div>
  </div>;

  return <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
    <div className="grid grid-cols-7 border-b border-slate-200">{weekdayLabels.map((name) => <div key={name} className="p-3 text-center text-xs font-medium text-slate-500">{name}</div>)}</div>
    <div className="grid grid-cols-7">{monthDays.map((date) => <div key={dateKey(date)} onClick={() => onSelectDate(date)} onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.stopPropagation(); dropOnDate(event, date); }} className={`min-h-[100px] cursor-pointer border-b border-r border-slate-100 p-2 hover:bg-indigo-50/30 ${date.getMonth() !== calendarDate.getMonth() ? "bg-slate-50/70 text-slate-300" : ""}`}><div className={`mb-1 grid h-6 w-6 place-items-center rounded-full text-xs ${dateKey(date) === today ? "bg-indigo-700 font-semibold text-white" : ""}`}>{date.getDate()}</div>{eventsFor(date).slice(0, 3).map((task) => taskCard(task, true))}</div>)}</div>
  </div>;
}
