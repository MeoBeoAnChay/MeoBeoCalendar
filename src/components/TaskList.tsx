import { FormEvent, useRef, useState } from "react";
import type { PointerEvent } from "react";
import { Check, ChevronDown, ChevronRight, Circle, Clock3, GripVertical, ListPlus, Trash2 } from "lucide-react";
import type { Task } from "../db";

interface TaskListProps {
  tasks: Task[];
  selectedDate: Date;
  onToggle: (task: Task) => void | Promise<void>;
  onDelete: (id: number) => void | Promise<void>;
  onAddSubtask: (parentId: number, title: string) => void | Promise<void>;
  onUpdateSubtask: (id: number, title: string) => void | Promise<void>;
  onReorderSubtasks: (parentId: number, ids: number[]) => void | Promise<void>;
}

const priorityName: Record<Task["priority"], string> = { high: "Cao", medium: "Vừa", low: "Thấp" };
const priorityStyle: Record<Task["priority"], string> = { high: "bg-rose-50 text-rose-700 ring-rose-200", medium: "bg-amber-50 text-amber-700 ring-amber-200", low: "bg-teal-50 text-teal-700 ring-teal-200" };
const localDateKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

export default function TaskList({ tasks, selectedDate, onToggle, onDelete, onAddSubtask, onUpdateSubtask, onReorderSubtasks }: TaskListProps) {
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [draft, setDraft] = useState("");
  const [editingSubtaskId, setEditingSubtaskId] = useState<number | null>(null);
  const [editingSubtaskTitle, setEditingSubtaskTitle] = useState("");
  const [draggingId, setDraggingId] = useState<number | null>(null);
  const [overId, setOverId] = useState<number | null>(null);
  const pointerDrag = useRef<{ id: number; parentId: number; pointerId: number; startY: number; active: boolean; targetId: number | null; insertAfter: boolean } | null>(null);
  const [statusFilter, setStatusFilter] = useState<"all" | Task["status"]>("all");
  const [priorityFilter, setPriorityFilter] = useState<"all" | Task["priority"]>("all");
  const [sortBy, setSortBy] = useState<"time" | "priority" | "status">("time");
  const allParents = tasks.filter((task) => task.parent_id == null);
  const priorityRank: Record<Task["priority"], number> = { high: 0, medium: 1, low: 2 };
  const parents = allParents.filter((task) => (statusFilter === "all" || task.status === statusFilter) && (priorityFilter === "all" || task.priority === priorityFilter)).sort((a, b) => {
    if (sortBy === "priority") return priorityRank[a.priority] - priorityRank[b.priority] || (a.due_at ?? "9999").localeCompare(b.due_at ?? "9999") || b.id - a.id;
    if (sortBy === "status") return (a.status === b.status ? 0 : a.status === "todo" ? -1 : 1) || (a.due_at ?? "9999").localeCompare(b.due_at ?? "9999") || b.id - a.id;
    if (!a.due_at && !b.due_at) return b.id - a.id;
    if (!a.due_at) return 1;
    if (!b.due_at) return -1;
    return a.due_at.localeCompare(b.due_at) || b.id - a.id;
  });
  const selectedDateKey = localDateKey(selectedDate);
  const groupLabel = selectedDateKey === localDateKey(new Date()) ? "Hôm nay" : selectedDate.toLocaleDateString("vi-VN", { weekday: "long", day: "numeric", month: "long" });
  const groups = parents.length > 0 ? [{ key: "selected-day", label: groupLabel, tasks: parents }] : [];

  async function submitSubtask(event: FormEvent, parentId: number) {
    event.preventDefault();
    if (!draft.trim()) return;
    await onAddSubtask(parentId, draft.trim());
    setDraft("");
  }

  async function saveSubtaskTitle(id: number) {
    const nextTitle = editingSubtaskTitle.trim();
    const currentTitle = tasks.find((task) => task.id === id)?.title;
    if (nextTitle && nextTitle !== currentTitle) await onUpdateSubtask(id, nextTitle);
    setEditingSubtaskId(null);
    setEditingSubtaskTitle("");
  }

  function startPointerDrag(event: PointerEvent<HTMLSpanElement>, parentId: number, id: number) {
    if (event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    pointerDrag.current = { id, parentId, pointerId: event.pointerId, startY: event.clientY, active: false, targetId: id, insertAfter: false };
  }

  function movePointerDrag(event: PointerEvent<HTMLSpanElement>) {
    const drag = pointerDrag.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    if (!drag.active && Math.abs(event.clientY - drag.startY) > 5) {
      drag.active = true;
      setDraggingId(drag.id);
    }
    if (!drag.active) return;
    const target = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>("[data-subtask-id]");
    if (!target || Number(target.dataset.parentId) !== drag.parentId) {
      drag.targetId = null;
      setOverId(null);
      return;
    }
    drag.targetId = Number(target.dataset.subtaskId);
    drag.insertAfter = event.clientY > target.getBoundingClientRect().top + target.getBoundingClientRect().height / 2;
    setOverId(drag.targetId);
  }

  async function finishPointerDrag(event: PointerEvent<HTMLSpanElement>) {
    movePointerDrag(event);
    const drag = pointerDrag.current;
    pointerDrag.current = null;
    setDraggingId(null);
    setOverId(null);
    if (!drag?.active || drag.targetId == null || drag.targetId === drag.id) return;
    const siblings = tasks.filter((item) => item.parent_id === drag.parentId).sort((a, b) => a.sort_order - b.sort_order || a.id - b.id);
    const sourceIndex = siblings.findIndex((item) => item.id === drag.id);
    if (sourceIndex < 0) return;
    const next = [...siblings];
    const [moving] = next.splice(sourceIndex, 1);
    const targetIndex = next.findIndex((item) => item.id === drag.targetId);
    if (targetIndex < 0) return;
    next.splice(targetIndex + (drag.insertAfter ? 1 : 0), 0, moving);
    await onReorderSubtasks(drag.parentId, next.map((item) => item.id));
  }

  function cancelPointerDrag() {
    pointerDrag.current = null;
    setDraggingId(null);
    setOverId(null);
  }

  if (allParents.length === 0) return <p className="rounded-2xl border border-dashed border-slate-300 py-12 text-center text-sm text-slate-500">Ngày này chưa có task nào.</p>

  return <section className="space-y-2">
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 shadow-sm">
      <span className="px-1 text-xs font-medium text-slate-500">{parents.length}/{allParents.length} task</span>
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-1.5 text-xs text-slate-500">Trạng thái<select aria-label="Lọc theo trạng thái" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as typeof statusFilter)} className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700"><option value="all">Tất cả</option><option value="todo">Chưa xong</option><option value="done">Đã xong</option></select></label>
        <label className="flex items-center gap-1.5 text-xs text-slate-500">Ưu tiên<select aria-label="Lọc theo mức ưu tiên" value={priorityFilter} onChange={(event) => setPriorityFilter(event.target.value as typeof priorityFilter)} className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700"><option value="all">Tất cả</option><option value="high">Cao</option><option value="medium">Vừa</option><option value="low">Thấp</option></select></label>
        <label className="flex items-center gap-1.5 text-xs text-slate-500">Sắp xếp<select aria-label="Sắp xếp task" value={sortBy} onChange={(event) => setSortBy(event.target.value as typeof sortBy)} className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs text-slate-700"><option value="time">Theo thời gian</option><option value="priority">Ưu tiên cao trước</option><option value="status">Chưa xong trước</option></select></label>
      </div>
    </div>
    {parents.length === 0 ? <p className="rounded-xl border border-dashed border-slate-300 py-8 text-center text-sm text-slate-500">Không có task phù hợp với bộ lọc.</p> : groups.map((group) => <div key={group.key} className="space-y-2"><h3 className="px-1 pt-2 text-xs font-semibold uppercase tracking-wide text-slate-500">{group.label}<span className="ml-2 font-normal normal-case">{group.tasks.length}</span></h3>{group.tasks.map((task) => {
    const children = tasks.filter((item) => item.parent_id === task.id).sort((a, b) => a.sort_order - b.sort_order || a.id - b.id);
    const expanded = expandedId === task.id;
    const doneCount = children.filter((child) => child.status === "done").length;
    return <div key={task.id} className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm transition hover:border-slate-300">
      <div className="group flex items-center gap-2.5 px-3 py-2.5">
        <button aria-label={task.status === "done" ? "Đánh dấu chưa xong" : "Đánh dấu hoàn thành"} onClick={() => void onToggle(task)} className={`shrink-0 ${task.status === "done" ? "text-emerald-500" : "text-slate-300 hover:text-indigo-600"}`}>{task.status === "done" ? <span className="grid h-5 w-5 place-items-center rounded-full bg-emerald-500 text-white"><Check size={13} /></span> : <Circle size={21} />}</button>
        <button type="button" onClick={() => { setExpandedId(expanded ? null : task.id); setDraft(""); }} aria-expanded={expanded} className="min-w-0 flex-1 text-left">
          <p className={`truncate text-sm font-medium ${task.status === "done" ? "text-slate-400 line-through" : "text-slate-800"}`}>{task.title}</p>
          {task.due_at && <p className="mt-1 flex items-center gap-1 text-xs text-slate-400"><Clock3 size={12} />{new Date(task.due_at).toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit" })} · {task.due_at.slice(11, 16)}</p>}
        </button>
        {children.length > 0 && <span className="rounded-full bg-slate-100 px-2 py-1 text-[11px] text-slate-500">{doneCount}/{children.length}</span>}
        <span className={`rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset ${priorityStyle[task.priority]}`}>{priorityName[task.priority]}</span>
        <button type="button" onClick={() => { setExpandedId(expanded ? null : task.id); setDraft(""); }} aria-label={expanded ? "Thu gọn task phụ" : "Mở task phụ"} aria-expanded={expanded} className="rounded-lg p-1.5 text-slate-400 hover:bg-indigo-50 hover:text-indigo-700">{expanded ? <ChevronDown size={17} /> : <ChevronRight size={17} />}</button>
        <button aria-label="Xóa công việc" onClick={() => void onDelete(task.id)} className="rounded-lg p-2 text-slate-300 opacity-0 transition hover:bg-rose-50 hover:text-rose-500 group-hover:opacity-100"><Trash2 size={16} /></button>
      </div>
      {expanded && <div className="border-t border-slate-100 bg-slate-50/70 px-4 py-3 pl-12">
        {children.length > 0 && <div className="mb-3 space-y-2">{children.map((child) => <SubtaskRow key={child.id} task={child} parentId={task.id} editing={editingSubtaskId === child.id} editingTitle={editingSubtaskTitle} onStartEdit={() => { setEditingSubtaskId(child.id); setEditingSubtaskTitle(child.title); }} onTitleChange={setEditingSubtaskTitle} onSaveEdit={() => void saveSubtaskTitle(child.id)} onCancelEdit={() => { setEditingSubtaskId(null); setEditingSubtaskTitle(""); }} dragging={draggingId === child.id} highlighted={overId === child.id && draggingId !== child.id} onToggle={onToggle} onDelete={onDelete} onPointerDown={startPointerDrag} onPointerMove={movePointerDrag} onPointerUp={finishPointerDrag} onPointerCancel={cancelPointerDrag} />)}</div>}
        <form onSubmit={(event) => void submitSubtask(event, task.id)} className="flex gap-2"><input value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="Thêm task phụ..." aria-label={`Thêm task phụ cho ${task.title}`} className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100" /><button className="flex shrink-0 items-center gap-1.5 rounded-lg bg-indigo-700 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-800"><ListPlus size={15} />Thêm task phụ</button></form>
      </div>}
    </div>;
  })}</div>)}</section>;
}

function SubtaskRow({ task, parentId, editing, editingTitle, onStartEdit, onTitleChange, onSaveEdit, onCancelEdit, dragging, highlighted, onToggle, onDelete, onPointerDown, onPointerMove, onPointerUp, onPointerCancel }: {
  task: Task;
  parentId: number;
  editing: boolean;
  editingTitle: string;
  onStartEdit: () => void;
  onTitleChange: (value: string) => void;
  onSaveEdit: () => void;
  onCancelEdit: () => void;
  dragging: boolean;
  highlighted: boolean;
  onToggle: TaskListProps["onToggle"];
  onDelete: TaskListProps["onDelete"];
  onPointerDown: (event: PointerEvent<HTMLSpanElement>, parentId: number, id: number) => void;
  onPointerMove: (event: PointerEvent<HTMLSpanElement>) => void;
  onPointerUp: (event: PointerEvent<HTMLSpanElement>) => void;
  onPointerCancel: () => void;
}) {
  return <div data-subtask-id={task.id} data-parent-id={parentId} className={`group/child flex select-none items-center gap-2 rounded-lg bg-white px-2 py-2 ring-1 transition ${highlighted ? "ring-2 ring-indigo-300" : "ring-slate-200/70"} ${dragging ? "opacity-40" : ""}`}>
    <span onPointerDown={(event) => onPointerDown(event, parentId, task.id)} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerCancel} className="shrink-0 cursor-grab touch-none text-slate-400 active:cursor-grabbing" aria-label="Kéo để sắp xếp task phụ" title="Nắm và kéo để sắp xếp"><GripVertical size={17} /></span>
    <button aria-label={task.status === "done" ? "Đánh dấu task phụ chưa xong" : "Hoàn thành task phụ"} onClick={() => void onToggle(task)} className={task.status === "done" ? "text-emerald-500" : "text-slate-300 hover:text-indigo-600"}>{task.status === "done" ? <span className="grid h-4 w-4 place-items-center rounded-full bg-emerald-500 text-white"><Check size={11} /></span> : <Circle size={17} />}</button>
    {editing ? <input autoFocus value={editingTitle} onChange={(event) => onTitleChange(event.target.value)} onBlur={onSaveEdit} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); event.currentTarget.blur(); } else if (event.key === "Escape") { event.preventDefault(); onCancelEdit(); } }} aria-label="Đổi tên task phụ" className="min-w-0 flex-1 rounded border border-indigo-300 px-2 py-1 text-sm outline-none focus:ring-2 focus:ring-indigo-100" /> : <span role="button" tabIndex={0} title="Nhấn đúp để đổi tên" onDoubleClick={onStartEdit} onKeyDown={(event) => { if (event.key === "F2" || event.key === "Enter") { event.preventDefault(); onStartEdit(); } }} className={`min-w-0 flex-1 truncate text-sm ${task.status === "done" ? "text-slate-400 line-through" : "text-slate-700"}`}>{task.title}</span>}
    <button aria-label="Xóa task phụ" onClick={() => void onDelete(task.id)} className="rounded p-1 text-slate-300 opacity-0 hover:bg-rose-50 hover:text-rose-500 group-hover/child:opacity-100"><Trash2 size={14} /></button>
  </div>;
}
