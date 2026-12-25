import { DragEvent, FormEvent, useEffect, useRef, useState } from "react";
import { CalendarDays, Check, Circle, CircleDashed, ClipboardList, Copy, FolderKanban, LayoutDashboard, List, Plus, Pencil, Send, Settings, Trash2, Users, X } from "lucide-react";
import { addTeamIssue, addTeamIssueComment, deleteTeamIssue, deleteTeamProject, getTeamIssueComments, getTeamIssueHistory, getTeamIssues, getTeamProjects, getTeamProjectHistory, TeamIssue, TeamIssueComment, TeamIssueHistory, TeamProject, updateTeamIssue, updateTeamIssueStatus, updateTeamProjectName } from "../db";
import WorkspaceDocuments from "./WorkspaceDocuments";

type Tab = "summary" | "calendar" | "board" | "list" | "documents" | "members" | "settings";
const lanes: { id: TeamIssue["status"]; label: string; icon: typeof Circle; dot: string; tint: string }[] = [
  { id: "todo", label: "To Do", icon: CircleDashed, dot: "bg-slate-400", tint: "bg-slate-50" },
  { id: "in_progress", label: "In Progress", icon: Circle, dot: "bg-blue-500", tint: "bg-blue-50/50" },
  { id: "review", label: "Review", icon: Circle, dot: "bg-amber-500", tint: "bg-amber-50/50" },
  { id: "done", label: "Done", icon: Check, dot: "bg-emerald-500", tint: "bg-emerald-50/50" },
];
const priorityLabel = { high: "Cao", medium: "Vừa", low: "Thấp" };
const pad = (n: number) => String(n).padStart(2, "0");
const dateKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export default function TeamWorkspace({ selectionVersion, onProjectsChanged }: { selectionVersion: number; onProjectsChanged?: (projects: TeamProject[]) => void }) {
  const [projects, setProjects] = useState<TeamProject[]>([]);
  const [projectId, setProjectId] = useState<number | null>(null);
  const [issues, setIssues] = useState<TeamIssue[]>([]);
  const [showIssueForm, setShowIssueForm] = useState(false);
  const [editingIssueId, setEditingIssueId] = useState<number | null>(null);
  const [selectedIssue, setSelectedIssue] = useState<TeamIssue | null>(null);
  const [detailTab, setDetailTab] = useState<"comments" | "history">("comments");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmProjectName, setConfirmProjectName] = useState("");
  const [projectNameDraft, setProjectNameDraft] = useState("");
  const [savingProjectName, setSavingProjectName] = useState(false);
  const [search, setSearch] = useState("");
  const [assigneeFilter, setAssigneeFilter] = useState("all");
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [inlineAddCol, setInlineAddCol] = useState<TeamIssue["status"] | null>(null);
  const [inlineTitle, setInlineTitle] = useState("");
  const [dragOverCol, setDragOverCol] = useState<TeamIssue["status"] | null>(null);
  const suppressCardClick = useRef(false);
  const pointerDrag = useRef<{ id: number; pointerId: number; x: number; y: number; started: boolean } | null>(null);
  const [comments, setComments] = useState<TeamIssueComment[]>([]);
  const [history, setHistory] = useState<TeamIssueHistory[]>([]);
  const [projectHistory, setProjectHistory] = useState<(TeamIssueHistory & { task_title: string })[]>([]);
  const [commentDraft, setCommentDraft] = useState("");
  const [tab, setTab] = useState<Tab>("summary");
  const [week, setWeek] = useState(() => { const d = new Date(); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d; });
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [assignee, setAssignee] = useState("");
  const [priority, setPriority] = useState<TeamIssue["priority"]>("medium");
  const [dueDate, setDueDate] = useState("");
  const [draggedId, setDraggedId] = useState<number | null>(null);

  useEffect(() => { if (selectionVersion > 0) { setTab("summary"); setSelectedIssue(null); setShowIssueForm(false); } }, [selectionVersion]);

  async function refreshProjects() {
    const rows = await getTeamProjects(); setProjects(rows);
    if (projectId && rows.some((row) => row.id === projectId)) return;
    setProjectId(rows[0]?.id ?? null);
  }
  useEffect(() => {
    void refreshProjects();
    const selectProject = (event: Event) => { setProjectId((event as CustomEvent<number>).detail); setTab("summary"); };
    const createProject = (event: Event) => { const id = (event as CustomEvent<number>).detail; void refreshProjects().then(() => { if (id) setProjectId(id); setTab("summary"); }); };
    const deleteProject = (event: Event) => { setProjectId((event as CustomEvent<number | null>).detail ?? null); setSelectedIssue(null); setTab("summary"); };
    window.addEventListener("team-project-select", selectProject);
    window.addEventListener("team-project-created", createProject);
    window.addEventListener("team-project-deleted", deleteProject);
    return () => { window.removeEventListener("team-project-select", selectProject); window.removeEventListener("team-project-created", createProject); window.removeEventListener("team-project-deleted", deleteProject); };
  }, []);
  useEffect(() => { if (projectId) void Promise.all([getTeamIssues(projectId), getTeamProjectHistory(projectId)]).then(([rows, activity]) => { setIssues(rows); setProjectHistory(activity); }); else { setIssues([]); setProjectHistory([]); } }, [projectId]);
  useEffect(() => {
    const onPointerMove = (event: PointerEvent) => {
      const drag = pointerDrag.current;
      if (!drag || event.pointerId !== drag.pointerId) return;
      if (!drag.started && Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 5) return;
      if (!drag.started) {
        window.getSelection()?.removeAllRanges();
        document.body.style.userSelect = "none";
        document.body.style.webkitUserSelect = "none";
      }
      drag.started = true;
      event.preventDefault();
      setDraggedId(drag.id);
      const lane = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>("[data-kanban-lane]");
      setDragOverCol((lane?.dataset.kanbanLane as TeamIssue["status"] | undefined) ?? null);
    };
    const finishPointerDrag = (event: PointerEvent) => {
      const drag = pointerDrag.current;
      if (!drag || event.pointerId !== drag.pointerId) return;
      pointerDrag.current = null;
      if (drag.started) {
        document.body.style.userSelect = "";
        document.body.style.webkitUserSelect = "";
        const lane = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>("[data-kanban-lane]");
        const status = lane?.dataset.kanbanLane as TeamIssue["status"] | undefined;
        if (status) {
          suppressCardClick.current = true;
          void updateTeamIssueStatus(drag.id, status).then(async () => {
            if (projectId) { setIssues(await getTeamIssues(projectId)); setProjectHistory(await getTeamProjectHistory(projectId)); }
          });
          window.setTimeout(() => { suppressCardClick.current = false; }, 180);
        }
      }
      setDraggedId(null); setDragOverCol(null);
    };
    const cancelPointerDrag = () => { pointerDrag.current = null; document.body.style.userSelect = ""; document.body.style.webkitUserSelect = ""; setDraggedId(null); setDragOverCol(null); };
    window.addEventListener("pointermove", onPointerMove, { passive: false });
    window.addEventListener("pointerup", finishPointerDrag);
    window.addEventListener("pointercancel", cancelPointerDrag);
    return () => { window.removeEventListener("pointermove", onPointerMove); window.removeEventListener("pointerup", finishPointerDrag); window.removeEventListener("pointercancel", cancelPointerDrag); document.body.style.userSelect = ""; document.body.style.webkitUserSelect = ""; };
  }, [projectId]);
  useEffect(() => {
    if (!selectedIssue) { setComments([]); setHistory([]); return; }
    void Promise.all([getTeamIssueComments(selectedIssue.id), getTeamIssueHistory(selectedIssue.id)]).then(([nextComments, nextHistory]) => { setComments(nextComments); setHistory(nextHistory); });
  }, [selectedIssue?.id]);

  function startEditing(issue: TeamIssue) {
    setEditingIssueId(issue.id); setTitle(issue.title); setDescription(issue.description); setAssignee(issue.assignee); setPriority(issue.priority); setDueDate(issue.due_date ?? ""); setShowIssueForm(true);
  }
  function cancelIssueForm() {
    setShowIssueForm(false); setEditingIssueId(null); setTitle(""); setDescription(""); setAssignee(""); setPriority("medium"); setDueDate("");
  }
  async function createIssue(event: FormEvent) {
    event.preventDefault(); if (!projectId || !title.trim()) return;
    const values = { title: title.trim(), description: description.trim(), assignee: assignee.trim(), priority, due_date: dueDate || null };
    if (editingIssueId !== null) await updateTeamIssue(editingIssueId, values);
    else await addTeamIssue({ project_id: projectId, ...values });
    cancelIssueForm(); setIssues(await getTeamIssues(projectId)); setProjectHistory(await getTeamProjectHistory(projectId));
  }
  async function moveIssue(id: number, status: TeamIssue["status"]) { await updateTeamIssueStatus(id, status); if (projectId) { setIssues(await getTeamIssues(projectId)); setProjectHistory(await getTeamProjectHistory(projectId)); } }
  function handleDrop(event: DragEvent<HTMLElement>, status: TeamIssue["status"]) {
    event.preventDefault();
    const id = Number(event.dataTransfer.getData("text/plain"));
    const draggedTaskId = Number.isFinite(id) && id > 0 ? id : draggedId;
    if (draggedTaskId !== null) { suppressCardClick.current = true; void moveIssue(draggedTaskId, status); window.setTimeout(() => { suppressCardClick.current = false; }, 180); }
    setDraggedId(null); setDragOverCol(null);
  }
  async function quickAddIssue(event: FormEvent, status: TeamIssue["status"]) {
    event.preventDefault(); if (!projectId || !inlineTitle.trim()) return;
    await addTeamIssue({ project_id: projectId, title: inlineTitle.trim(), description: "", assignee: "", priority: "medium", due_date: null, status });
    setInlineTitle(""); setInlineAddCol(null); setIssues(await getTeamIssues(projectId)); setProjectHistory(await getTeamProjectHistory(projectId));
  }
  async function submitComment(event: FormEvent) {
    event.preventDefault(); if (!selectedIssue || !commentDraft.trim()) return;
    await addTeamIssueComment(selectedIssue.id, commentDraft.trim()); setCommentDraft("");
    const [nextComments, nextHistory, projectActivity] = await Promise.all([getTeamIssueComments(selectedIssue.id), getTeamIssueHistory(selectedIssue.id), getTeamProjectHistory(selectedIssue.project_id)]); setComments(nextComments); setHistory(nextHistory); setProjectHistory(projectActivity);
  }
  async function saveDetailFields(patch: Partial<Pick<TeamIssue, "title" | "description" | "assignee" | "priority" | "due_date">>) {
    if (!selectedIssue) return;
    const next = { ...selectedIssue, ...patch };
    await updateTeamIssue(selectedIssue.id, { title: next.title, description: next.description, assignee: next.assignee, priority: next.priority, due_date: next.due_date });
    setSelectedIssue(next);
    if (projectId) { setIssues(await getTeamIssues(projectId)); setProjectHistory(await getTeamProjectHistory(projectId)); }
    setHistory(await getTeamIssueHistory(selectedIssue.id));
  }
  const active = projects.find((p) => p.id === projectId);
  useEffect(() => { setProjectNameDraft(active?.name ?? ""); }, [active?.id, active?.name]);
  async function saveProjectName(event: FormEvent) {
    event.preventDefault();
    const name = projectNameDraft.trim();
    if (!active || !name || name === active.name) return;
    setSavingProjectName(true);
    try {
      await updateTeamProjectName(active.id, name);
      const rows = await getTeamProjects(); setProjects(rows); onProjectsChanged?.(rows);
      window.dispatchEvent(new CustomEvent("team-project-renamed", { detail: rows }));
    } finally { setSavingProjectName(false); }
  }
  async function removeCurrentProject() {
    if (!active || confirmProjectName.trim() !== active.name) return;
    await deleteTeamProject(active.id);
    const remaining = await getTeamProjects();
    const next = remaining[0] ?? null;
    setProjects(remaining); onProjectsChanged?.(remaining); setProjectId(next?.id ?? null); setSelectedIssue(null); setConfirmProjectName("");
    window.dispatchEvent(new CustomEvent("team-project-deleted", { detail: next?.id ?? null }));
  }
  const days = Array.from({ length: 7 }, (_, i) => { const d = new Date(week); d.setDate(week.getDate() + i); return d; });
  const members = [...new Set(issues.map((i) => i.assignee.trim()).filter(Boolean))];
  const filteredIssues = issues.filter((issue) => {
    const term = search.trim().toLocaleLowerCase("vi");
    return (!term || issue.title.toLocaleLowerCase("vi").includes(term) || `${active?.key}-${String(issue.id).padStart(3, "0")}`.toLocaleLowerCase().includes(term))
      && (assigneeFilter === "all" || (assigneeFilter === "unassigned" ? !issue.assignee : issue.assignee === assigneeFilter))
      && (priorityFilter === "all" || issue.priority === priorityFilter);
  });
  const tabs: { id: Tab; label: string; icon: typeof CalendarDays }[] = [{ id: "summary", label: "Tổng quan", icon: LayoutDashboard }, { id: "calendar", label: "Lịch nhóm", icon: CalendarDays }, { id: "board", label: "Bảng Kanban", icon: ClipboardList }, { id: "list", label: "Danh sách", icon: List }, { id: "documents", label: "Tài liệu", icon: FolderKanban }, { id: "members", label: "Thành viên", icon: Users }, { id: "settings", label: "Cài đặt", icon: Settings }];

  return <div className="-mx-7 -my-6 flex min-h-full bg-[#f8fafc]">

    <div className="min-w-0 flex-1">
      <header className="flex min-h-12 items-center gap-3 border-b border-slate-200 bg-white px-4 py-2 sm:px-6"><div className="flex min-w-0 items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-violet-500"/><h1 className="truncate text-sm font-bold text-slate-900">{active?.name ?? "Không gian nhóm"}</h1>{active && <span className="rounded-full border border-violet-200 bg-violet-50 px-2 py-0.5 text-[10px] font-semibold text-violet-700">Không gian nhóm</span>}</div></header>
      <div className="flex flex-wrap items-center gap-1 border-b border-slate-200 bg-white px-3 sm:px-5">{tabs.map(({ id, label, icon: Icon }) => <button key={id} onClick={() => setTab(id)} className={`flex items-center gap-2 border-b-2 px-3 py-2.5 text-xs font-semibold sm:px-4 sm:text-sm ${tab === id ? "border-violet-600 text-violet-700" : "border-transparent text-slate-500 hover:text-slate-800"}`}><Icon size={15}/>{label}</button>)}</div>
      <main className={`space-y-4 ${tab === "documents" ? "overflow-visible" : "overflow-x-auto"} p-4 sm:p-6`}>
        {(tab === "board" || tab === "list") && active && <div className="flex min-w-[680px] flex-wrap items-center gap-2 pb-1"><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Lọc theo tiêu đề, mã..." className="h-[34px] w-[220px] rounded-lg border border-slate-200 bg-white px-3 text-xs outline-none focus:border-violet-400"/><select value={assigneeFilter} onChange={(event) => setAssigneeFilter(event.target.value)} className="h-[34px] rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-700"><option value="all">Tất cả thành viên</option><option value="unassigned">Chưa gán</option>{members.map((member) => <option key={member} value={member}>{member}</option>)}</select><select value={priorityFilter} onChange={(event) => setPriorityFilter(event.target.value)} className="h-[34px] rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-700"><option value="all">Mọi độ ưu tiên</option><option value="high">Cao</option><option value="medium">Vừa</option><option value="low">Thấp</option></select>{(search || assigneeFilter !== "all" || priorityFilter !== "all") && <button onClick={() => { setSearch(""); setAssigneeFilter("all"); setPriorityFilter("all"); }} className="rounded-md px-2 py-1.5 text-xs text-slate-500 hover:bg-slate-200">Đặt lại</button>}<span className="ml-auto text-xs text-slate-500">Hiển thị {filteredIssues.length}/{issues.length} công việc</span><button disabled={!active} onClick={() => { if (showIssueForm) cancelIssueForm(); else setShowIssueForm(true); }} className="h-[34px] rounded-lg bg-violet-700 px-3 text-xs font-semibold text-white hover:bg-violet-800 disabled:opacity-40"><Plus size={14} className="mr-1 inline"/>Thêm Task</button></div>}
        {showIssueForm && <form onSubmit={createIssue} className="grid gap-3 rounded-2xl border border-violet-100 bg-white p-4 shadow-sm md:grid-cols-2"><label className="text-xs font-medium text-slate-500 md:col-span-2">Tên công việc<input autoFocus required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ví dụ: Thiết kế trang đăng nhập" className="mt-1 block w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-violet-400"/></label><label className="text-xs font-medium text-slate-500 md:col-span-2">Mô tả<textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={2} placeholder="Thông tin thêm (không bắt buộc" className="mt-1 block w-full resize-y rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-800 outline-none focus:border-violet-400"/></label><label className="text-xs font-medium text-slate-500">Người phụ trách<input value={assignee} onChange={(e) => setAssignee(e.target.value)} placeholder="Tên thành viên" className="mt-1 block w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-violet-400"/></label><div className="grid grid-cols-2 gap-2"><label className="text-xs font-medium text-slate-500">Ưu tiên<select value={priority} onChange={(e) => setPriority(e.target.value as TeamIssue["priority"])} className="mt-1 block w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm"><option value="high">Cao</option><option value="medium">Vừa</option><option value="low">Thấp</option></select></label><label className="text-xs font-medium text-slate-500">Hạn chót<input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} className="mt-1 block w-full rounded-xl border border-slate-200 bg-white px-2 py-2.5 text-sm"/></label></div><div className="flex justify-end gap-2 md:col-span-2"><button type="button" onClick={cancelIssueForm} className="rounded-xl border border-slate-200 px-4 py-2 text-sm">Hủy</button><button className="rounded-xl bg-violet-700 px-4 py-2 text-sm font-semibold text-white">{editingIssueId !== null ? "Lưu thay đổi" : "Tạo công việc"}</button></div></form>}
        {!active ? <div className="grid min-h-[340px] place-items-center rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center"><div><FolderKanban className="mx-auto mb-3 text-violet-400" size={30}/><h2 className="font-semibold text-slate-800">Chưa có nhóm nào được chọn</h2><p className="mt-1 text-sm text-slate-500">Tạo hoặc chọn nhóm trong thanh bên trái để bắt đầu.</p></div></div> : tab === "documents" ? <WorkspaceDocuments workspaceId={active.id}/> : tab === "summary" ? <TeamSummary issues={issues} history={projectHistory} /> : tab === "board" ? <div className="grid select-none grid-cols-[repeat(4,minmax(210px,1fr))] items-start gap-3 max-[960px]:min-w-[870px]">{lanes.map((lane) => { const cards = filteredIssues.filter((i) => i.status === lane.id); return <section key={lane.id} data-kanban-lane={lane.id} onDragOver={(event) => { event.preventDefault(); setDragOverCol(lane.id); }} onDragLeave={() => setDragOverCol(null)} onDrop={(event) => handleDrop(event, lane.id)} className={`h-fit min-h-[120px] rounded-[10px] border border-slate-200 bg-[#F4F5F7] p-[10px] ${dragOverCol === lane.id ? "border-dashed border-violet-400" : ""}`}><div className="mb-2.5 flex items-center justify-between px-0.5"><div className="flex items-center gap-2"><span className={`h-2 w-2 rounded-full ${lane.dot}`}/><h2 className="text-[13px] font-semibold text-slate-800">{lane.label}</h2><span className="rounded-full bg-slate-200 px-[7px] py-px text-[11px] text-slate-600">{cards.length}</span></div><button onClick={() => { setInlineAddCol(lane.id); setInlineTitle(""); }} title="Thêm nhanh" className="grid h-6 w-6 place-items-center rounded-md text-slate-500 hover:bg-slate-200 hover:text-slate-900"><Plus size={15}/></button></div><div className="space-y-2">{cards.map((issue) => <article key={issue.id} onPointerDown={(event) => { if (event.button !== 0 || (event.target as HTMLElement).closest("button")) return; pointerDrag.current = { id: issue.id, pointerId: event.pointerId, x: event.clientX, y: event.clientY, started: false }; }} onClick={() => { if (suppressCardClick.current) return; setSelectedIssue(issue); setDetailTab("comments"); }} className={`group cursor-pointer rounded-lg border border-slate-200 bg-white px-3 py-2.5 transition hover:border-violet-300 hover:shadow-[0_2px_6px_rgba(15,23,42,0.06)] ${draggedId === issue.id ? "rotate-1 opacity-60" : ""}`}><div className="mb-1 flex items-center justify-between gap-1"><span className="font-mono text-[10px] font-semibold text-violet-700">{active.key}-{String(issue.id).padStart(3, "0")}</span><div className="flex gap-0.5 opacity-0 transition group-hover:opacity-100 focus-within:opacity-100"><button title="Edit task" aria-label={`Edit ${issue.title}`} onPointerDown={(event) => event.stopPropagation()} onClick={(event) => { event.stopPropagation(); cancelIssueForm(); setSelectedIssue(issue); setDetailTab("comments"); }} className="rounded p-1 text-slate-400 hover:bg-violet-50 hover:text-violet-700"><Pencil size={14}/></button><button title="Xóa task" aria-label={`X?a ${issue.title}`} onPointerDown={(event) => event.stopPropagation()} onClick={async (event) => { event.stopPropagation(); if (!window.confirm("X?a c?ng vi?c n?y?")) return; await deleteTeamIssue(issue.id); if (projectId) setIssues(await getTeamIssues(projectId)); }} className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-500"><Trash2 size={14}/></button></div></div><p className="mb-2 line-clamp-2 text-[13px] font-medium leading-[18px] text-slate-900">{issue.title}</p><div className="flex min-h-[22px] items-center gap-1.5"><span className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${issue.priority === "high" ? "bg-red-50 text-red-600" : issue.priority === "low" ? "bg-sky-50 text-sky-700" : "bg-amber-50 text-amber-700"}`}>{priorityLabel[issue.priority]}</span>{issue.due_date && <span className="flex items-center gap-1 text-[10px] text-slate-500"><CalendarDays size={11}/>{issue.due_date.slice(5)}</span>}<span className="ml-auto flex items-center gap-1.5">{issue.comment_count > 0 && <span className="flex items-center gap-0.5 text-[10px] text-slate-400"><ClipboardList size={11}/>{issue.comment_count}</span>}{issue.assignee ? <span title={issue.assignee} className="grid h-[22px] w-[22px] place-items-center rounded-full bg-indigo-600 text-[9px] font-bold text-white">{issue.assignee.split(/\s+/).map((part) => part[0]).slice(-2).join("").toUpperCase()}</span> : <span title="Chưa giao việc" className="grid h-[22px] w-[22px] place-items-center rounded-full border border-dashed border-slate-300 text-[10px] text-slate-400"><Users size={12}/></span>}</span></div></article>)}</div>{inlineAddCol === lane.id ? <form onSubmit={(event) => void quickAddIssue(event, lane.id)} className="mt-2 rounded-lg border border-violet-400 bg-white p-2"><input autoFocus value={inlineTitle} onChange={(event) => setInlineTitle(event.target.value)} onKeyDown={(event) => { if (event.key === "Escape") { setInlineAddCol(null); setInlineTitle(""); } }} placeholder="Nhập tên công việc..." className="w-full text-xs outline-none"/><div className="mt-2 flex justify-end gap-1.5"><button type="button" onClick={() => { setInlineAddCol(null); setInlineTitle(""); }} className="rounded-md px-2 py-1 text-[11px] text-slate-500 hover:bg-slate-100">Hủy</button><button disabled={!inlineTitle.trim()} className="rounded-md bg-violet-700 px-2.5 py-1 text-[11px] font-semibold text-white disabled:opacity-40">Thêm</button></div></form> : <button onClick={() => { setInlineAddCol(lane.id); setInlineTitle(""); }} className="mt-2 w-full rounded-md px-2 py-[7px] text-left text-xs text-slate-500 hover:bg-slate-200 hover:text-slate-800">+ Thêm c?ng vi?c</button>}</section>; })}</div> : tab === "list" ? <div className="overflow-hidden rounded-xl border border-slate-200 bg-white"><table className="w-full min-w-[720px] border-collapse text-left"><thead className="border-b border-slate-200 bg-slate-50 text-[10px] font-semibold uppercase tracking-wide text-slate-500"><tr><th className="px-4 py-3">Mã</th><th className="px-4 py-3">Tiêu đề</th><th className="px-4 py-3">Trạng thái</th><th className="px-4 py-3">Ưu tiên</th><th className="px-4 py-3">Hạn chót</th><th className="px-4 py-3">Phụ trách</th></tr></thead><tbody className="divide-y divide-slate-100 text-xs">{filteredIssues.map((issue) => <tr key={issue.id} onClick={() => { setSelectedIssue(issue); setDetailTab("comments"); }} className="cursor-pointer hover:bg-violet-50/40"><td className="px-4 py-3 font-mono text-[10px] text-violet-700">{active.key}-{String(issue.id).padStart(3, "0")}</td><td className="px-4 py-3 font-medium text-slate-800">{issue.title}</td><td className="px-4 py-3">{lanes.find((lane) => lane.id === issue.status)?.label}</td><td className="px-4 py-3">{priorityLabel[issue.priority]}</td><td className="px-4 py-3 text-slate-500">{issue.due_date || "?"}</td><td className="px-4 py-3 text-slate-600">{issue.assignee || "Chưa gán"}</td></tr>)}</tbody></table>{filteredIssues.length === 0 && <p className="p-8 text-center text-sm text-slate-400">Không có công việc phù hợp.</p>}</div> : tab === "calendar" ? <div className="overflow-hidden rounded-xl border border-slate-200 bg-white"><div className="flex items-center justify-between border-b border-slate-200 px-4 py-3"><button onClick={() => { const d = new Date(week); d.setDate(d.getDate() - 7); setWeek(d); }} className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm">?</button><div className="text-sm font-semibold capitalize">{days[0].toLocaleDateString("vi-VN", { day: "numeric", month: "long" })} ? {days[6].toLocaleDateString("vi-VN", { day: "numeric", month: "long", year: "numeric" })}</div><button onClick={() => { const d = new Date(week); d.setDate(d.getDate() + 7); setWeek(d); }} className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm">?</button></div><div className="grid grid-cols-7">{days.map((day, index) => { const dayIssues = filteredIssues.filter((i) => i.due_date === dateKey(day)); const today = dateKey(day) === dateKey(new Date()); return <div key={dateKey(day)} className={`min-h-[360px] border-r border-slate-100 last:border-r-0 ${today ? "bg-blue-50/30" : ""}`}><div className="border-b border-slate-100 px-1 py-3 text-center"><div className="text-[10px] font-medium text-slate-400 sm:text-xs">{["T2", "T3", "T4", "T5", "T6", "T7", "CN"][index]}</div><div className={`mx-auto mt-1 grid h-8 w-8 place-items-center rounded-full text-sm font-semibold ${today ? "bg-blue-600 text-white" : "text-slate-700"}`}>{day.getDate()}</div></div><div className="space-y-2 p-1 sm:p-2">{dayIssues.map((issue) => <div key={issue.id} className="rounded-lg border border-violet-200 border-l-[3px] bg-violet-50 p-1.5 text-[10px] sm:p-2 sm:text-xs"><div className="line-clamp-2 font-semibold text-violet-900">{issue.title}</div>{issue.assignee && <div className="mt-1 truncate text-violet-600">{issue.assignee}</div>}</div>)}</div></div>; })}</div><p className="border-t border-slate-100 px-4 py-2 text-[11px] text-slate-400">Công việc hiển thị theo ngày hạn chót.</p></div> : tab === "settings" ? <div className="mx-auto w-full max-w-3xl space-y-4"><section className="rounded-2xl border border-slate-200 bg-white p-5"><h2 className="font-semibold text-slate-900">Thông tin không gian nhóm</h2><p className="mt-1 text-xs text-slate-500">Chỉnh sửa tên hiển thị của nhóm. Mã nhóm sẽ giữ nguyên.</p><form onSubmit={(event) => void saveProjectName(event)} className="mt-4 flex flex-wrap items-end gap-3"><label className="min-w-[220px] flex-1 text-xs font-medium text-slate-500">Tên nhóm<input value={projectNameDraft} onChange={(event) => setProjectNameDraft(event.target.value)} required className="mt-1.5 block w-full rounded-lg border border-slate-200 px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-violet-400" /></label><div className="min-w-[120px] text-xs text-slate-500">Mã nhóm<div className="mt-1.5 rounded-lg bg-slate-50 px-3 py-2.5 font-mono text-sm text-slate-700">{active.key}</div></div><button disabled={savingProjectName || !projectNameDraft.trim() || projectNameDraft.trim() === active.name} className="rounded-lg bg-violet-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-violet-800 disabled:opacity-40">{savingProjectName ? "Đang lưu..." : "Lưu tên"}</button></form></section><section className="rounded-2xl border border-slate-200 bg-white p-5"><h2 className="font-semibold text-slate-900">Cấu hình nhóm</h2><p className="mt-1 text-xs text-slate-500">Các tùy chọn cho không gian nhóm sẽ được bổ sung tại đây.</p></section><section className="rounded-2xl border border-rose-200 bg-white p-5"><h2 className="font-semibold text-rose-700">Vùng nguy hiểm</h2><p className="mt-1 text-xs leading-5 text-slate-500">Xóa nhóm sẽ xóa toàn bộ task, bình luận và lịch sử của nhóm. Hãy nhập chính xác tên nhóm để xác nhận.</p><div className="mt-4 flex flex-wrap gap-2"><input value={confirmProjectName} onChange={(event) => setConfirmProjectName(event.target.value)} placeholder="Nhập tên nhóm để xác nhận" className="min-w-[220px] flex-1 rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-rose-400"/><button disabled={confirmProjectName.trim() !== active.name} onClick={() => void removeCurrentProject()} className="rounded-lg bg-rose-600 px-3 py-2 text-xs font-semibold text-white hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-40"><Trash2 size={14} className="mr-1.5 inline"/>Xóa không gian nhóm</button></div></section></div> : <div className="space-y-4"><section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4"><div><div className="font-semibold">Thành viên d? ?n</div><div className="mt-1 text-xs text-slate-500">Danh sách người đang được giao công việc trong dự án.</div></div><span className="rounded-full bg-violet-50 px-3 py-1 text-xs font-semibold text-violet-700">{members.length + 1} người</span></section><section className="overflow-hidden rounded-2xl border border-slate-200 bg-white"><div className="flex items-center gap-3 border-b border-slate-100 px-4 py-3"><span className="grid h-10 w-10 place-items-center rounded-full bg-blue-600 text-xs font-bold text-white">B</span><div className="min-w-0 flex-1"><div className="text-sm font-semibold">Bạn</div><div className="text-xs text-slate-400">Chủ dự án</div></div><span className="text-xs text-slate-500">{issues.filter((i) => !i.assignee).length} task</span></div>{members.map((name, index) => <div key={name} className="flex items-center gap-3 border-b border-slate-100 px-4 py-3 last:border-b-0"><span className={`grid h-10 w-10 place-items-center rounded-full text-xs font-bold text-white ${["bg-emerald-600", "bg-orange-500", "bg-sky-600", "bg-violet-600"][index % 4]}`}>{name.split(/\s+/).map((n) => n[0]).slice(-2).join("").toUpperCase()}</span><div className="min-w-0 flex-1"><div className="text-sm font-semibold">{name}</div><div className="text-xs text-slate-400">Thành viên</div></div><span className="text-xs text-slate-500">{issues.filter((i) => i.assignee === name).length} task</span></div>)}</section><div className="rounded-xl border border-dashed border-slate-200 bg-white p-3 text-xs text-slate-500"><Copy size={14} className="mr-1.5 inline text-violet-600"/>Thêm tên thành viên khi tạo task để danh sách được cập nhật. Mời thành viên qua liên kết sẽ cần đồng bộ tài khoản trực tuyến.</div></div>}
      </main>
      {selectedIssue && <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/35" onMouseDown={(event) => { if (event.target === event.currentTarget) { setSelectedIssue(null); setConfirmDelete(false); } }}>
        <aside className="flex h-full w-full max-w-[470px] flex-col border-l border-slate-200 bg-white shadow-2xl">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3"><div className="flex items-center gap-2"><span className="rounded border border-violet-200 bg-violet-50 px-2 py-1 font-mono text-[11px] text-violet-700">{active?.key}-{String(selectedIssue.id).padStart(3, "0")}</span><span className="rounded-full bg-rose-50 px-2 py-1 text-[10px] font-medium text-rose-600">Chi tiết công việc</span></div><div className="flex gap-1"><button aria-label="Chỉnh sửa task" onClick={() => { startEditing(selectedIssue); setSelectedIssue(null); }} className="rounded-lg p-2 text-slate-500 hover:bg-violet-50 hover:text-violet-700"><Pencil size={16}/></button><button aria-label="Xóa task" onClick={() => setConfirmDelete(true)} className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600"><Trash2 size={16}/></button><button aria-label="Đóng chi tiết" onClick={() => { setSelectedIssue(null); setConfirmDelete(false); }} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"><X size={17}/></button></div></div>
          {confirmDelete && <div className="flex items-center justify-between gap-3 border-b border-rose-200 bg-rose-50 px-5 py-3 text-xs"><span className="font-medium text-rose-800">Xóa công việc này?</span><div className="flex gap-2"><button onClick={() => setConfirmDelete(false)} className="rounded-md px-2 py-1 text-slate-600 hover:bg-white">Hủy</button><button onClick={async () => { await deleteTeamIssue(selectedIssue.id); setSelectedIssue(null); setConfirmDelete(false); if (projectId) setIssues(await getTeamIssues(projectId)); }} className="rounded-md bg-rose-600 px-2.5 py-1 font-semibold text-white">Xóa</button></div></div>}
          <div className="flex-1 space-y-5 overflow-y-auto p-5"><input aria-label="Tiêu đề công việc" value={selectedIssue.title} onChange={(event) => setSelectedIssue({ ...selectedIssue, title: event.target.value })} onBlur={() => void saveDetailFields({ title: selectedIssue.title })} className="w-full border-0 p-0 text-lg font-bold leading-7 text-slate-900 outline-none focus:ring-0" />
            <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3"><label className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Trạng thái<select value={selectedIssue.status} onChange={async (event) => { const status = event.target.value as TeamIssue["status"]; await moveIssue(selectedIssue.id, status); setSelectedIssue({ ...selectedIssue, status }); setHistory(await getTeamIssueHistory(selectedIssue.id)); }} className="mt-1.5 block w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-700"><option value="todo">To Do</option><option value="in_progress">In Progress</option><option value="review">Review</option><option value="done">Done</option></select></label><label className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Ưu tiên<select value={selectedIssue.priority} onChange={(event) => void saveDetailFields({ priority: event.target.value as TeamIssue["priority"] })} className="mt-1.5 block w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-700"><option value="high">Cao</option><option value="medium">Vừa</option><option value="low">Thấp</option></select></label><label className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Người phụ trách<input value={selectedIssue.assignee} onChange={(event) => setSelectedIssue({ ...selectedIssue, assignee: event.target.value })} onBlur={() => void saveDetailFields({ assignee: selectedIssue.assignee })} placeholder="Chưa giao" className="mt-1.5 block w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-700" /></label><label className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Hạn chót<input type="date" value={selectedIssue.due_date ?? ""} onChange={(event) => void saveDetailFields({ due_date: event.target.value || null })} className="mt-1.5 block w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-700" /></label></div>
            <section><h3 className="mb-2 text-xs font-semibold text-slate-700">Mô tả chi tiết</h3><textarea value={selectedIssue.description} onChange={(event) => setSelectedIssue({ ...selectedIssue, description: event.target.value })} onBlur={() => void saveDetailFields({ description: selectedIssue.description })} placeholder="Thêm mô tả cho công việc này..." rows={4} className="w-full resize-y rounded-xl border border-slate-200 bg-slate-50/60 p-3 text-sm leading-6 text-slate-600 outline-none focus:border-violet-400" /></section>
            <section><div className="flex border-b border-slate-200"><button onClick={() => setDetailTab("comments")} className={`border-b-2 px-3 py-2 text-xs font-semibold ${detailTab === "comments" ? "border-violet-600 text-violet-700" : "border-transparent text-slate-500"}`}>Bình luận ({comments.length})</button><button onClick={() => setDetailTab("history")} className={`border-b-2 px-3 py-2 text-xs font-semibold ${detailTab === "history" ? "border-violet-600 text-violet-700" : "border-transparent text-slate-500"}`}>Lịch sử hoạt động</button></div>
              {detailTab === "comments" ? <div className="space-y-3 pt-3">{comments.length ? comments.map((comment) => <article key={comment.id} className="rounded-xl border border-slate-100 bg-slate-50 p-3"><div className="flex items-center justify-between text-xs"><strong className="text-slate-700">{comment.author}</strong><time className="text-[10px] text-slate-400">{comment.created_at}</time></div><p className="mt-2 whitespace-pre-wrap text-sm leading-5 text-slate-600">{comment.body}</p></article>) : <p className="py-4 text-center text-xs text-slate-400">Chưa có bình luận. Hãy bắt đầu trao đổi về task này.</p>}<form onSubmit={submitComment} className="space-y-2"><textarea value={commentDraft} onChange={(event) => setCommentDraft(event.target.value)} rows={3} placeholder="Viết bình luận..." className="w-full resize-y rounded-xl border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-violet-400"/><div className="flex justify-end"><button disabled={!commentDraft.trim()} className="rounded-lg bg-violet-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-40"><Send size={13} className="mr-1.5 inline"/>Gửi bình luận</button></div></form></div> : <div className="space-y-3 pt-4">{history.length ? history.map((entry) => <div key={entry.id} className="flex gap-3 border-l-2 border-violet-200 pb-2 pl-3"><span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-violet-500"/><div><div className="text-xs font-semibold text-slate-700">{entry.action}</div>{entry.detail && <p className="mt-1 text-xs text-slate-500">{entry.detail}</p>}<time className="mt-1 block text-[10px] text-slate-400">{entry.created_at}</time></div></div>) : <p className="py-4 text-center text-xs text-slate-400">Chưa có hoạt động nào được ghi nhận.</p>}</div>}</section>
          </div>
        </aside>
      </div>}
    </div>
  </div>;
}

function TeamSummary({ issues, history }: { issues: TeamIssue[]; history: (TeamIssueHistory & { task_title: string })[] }) {
  const weekAgo = new Date(); weekAgo.setDate(weekAgo.getDate() - 7);
  const recent = history.filter((entry) => new Date(entry.created_at.replace(" ", "T")).getTime() >= weekAgo.getTime());
  const created = issues.filter((issue) => new Date(issue.created_at.replace(" ", "T")).getTime() >= weekAgo.getTime()).length;
  const updated = recent.filter((entry) => entry.action === "Cập nhật task").length;
  const completed = recent.filter((entry) => entry.action === "Đổi trạng thái" && entry.detail === "done").length;
  const today = new Date(); const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  const next = new Date(today); next.setDate(next.getDate() + 7); const nextKey = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, "0")}-${String(next.getDate()).padStart(2, "0")}`;
  const dueSoon = issues.filter((issue) => issue.status !== "done" && issue.due_date && issue.due_date >= todayKey && issue.due_date <= nextKey).length;
  const statuses: { id: TeamIssue["status"]; label: string; color: string }[] = [{ id: "todo", label: "To Do", color: "#94A3B8" }, { id: "in_progress", label: "In Progress", color: "#3B82F6" }, { id: "review", label: "Review", color: "#F59E0B" }, { id: "done", label: "Done", color: "#10B981" }];
  const statusTotal = statuses.reduce((sum, status) => sum + issues.filter((issue) => issue.status === status.id).length, 0);
  let accumulated = 0;
  const donut = statuses.map((status) => { const count = issues.filter((issue) => issue.status === status.id).length; const start = accumulated; accumulated += statusTotal ? (count / statusTotal) * 100 : 0; return `${status.color} ${start}% ${accumulated}%`; }).join(", ");
  const priorities: { id: TeamIssue["priority"]; label: string; color: string }[] = [{ id: "high", label: "Cao", color: "bg-rose-500" }, { id: "medium", label: "Vừa", color: "bg-amber-500" }, { id: "low", label: "Thấp", color: "bg-sky-500" }];
  const maxPriority = Math.max(1, ...priorities.map((priority) => issues.filter((issue) => issue.priority === priority.id).length));
  const workloads = [...new Set(issues.map((issue) => issue.assignee).filter(Boolean))].map((name) => ({ name, count: issues.filter((issue) => issue.assignee === name).length })).sort((a, b) => b.count - a.count);
  const metrics = [{ label: "Đã hoàn thành", value: completed, hint: "trong 7 ngày qua", icon: Check }, { label: "Đã cập nhật", value: updated, hint: "trong 7 ngày qua", icon: Pencil }, { label: "Đã tạo", value: created, hint: "trong 7 ngày qua", icon: Plus }, { label: "Sắp hết hạn", value: dueSoon, hint: "trong 7 ngày tới", icon: CalendarDays }];
  const statusLabel = (status: string) => ({ todo: "Cần làm", in_progress: "Đang thực hiện", review: "Review", done: "Hoàn thành" }[status] ?? status);

  return <div className="space-y-4">
    <div className="grid grid-cols-2 gap-3 min-[960px]:grid-cols-4">{metrics.map(({ label, value, hint, icon: Icon }) => <section key={label} className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3"><span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-slate-100 text-slate-600"><Icon size={20}/></span><div><div className="text-lg font-bold leading-5 text-slate-900">{value} {label.toLocaleLowerCase("vi")}</div><div className="mt-1 text-xs text-slate-500">{hint}</div></div></section>)}</div>
    <div className="grid items-stretch gap-4 min-[960px]:grid-cols-2">
      <section className="rounded-xl border border-slate-200 bg-white p-4"><h2 className="font-semibold text-slate-900">Tổng quan về trạng thái</h2><p className="mt-1 text-xs text-slate-500">Tình hình các công việc trong nhóm.</p><div className="mt-5 flex flex-wrap items-center justify-center gap-6"><div className="relative grid h-44 w-44 shrink-0 place-items-center rounded-full" style={{ background: statusTotal ? `conic-gradient(${donut})` : "#E5E7EB" }}><div className="grid h-28 w-28 place-items-center rounded-full bg-white text-center"><div><div className="text-3xl font-bold text-slate-900">{statusTotal}</div><div className="text-[11px] text-slate-500">Tổng công việc</div></div></div></div><div className="space-y-2.5">{statuses.map((status) => <div key={status.id} className="flex items-center gap-2 text-xs text-slate-600"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: status.color }}/>{status.label}<strong className="ml-1 text-slate-800">{issues.filter((issue) => issue.status === status.id).length}</strong></div>)}</div></div></section>
      <section className="rounded-xl border border-slate-200 bg-white p-4"><h2 className="font-semibold text-slate-900">Hoạt động gần đây</h2><p className="mt-1 text-xs text-slate-500">Các cập nhật mới nhất trong nhóm.</p><div className="mt-4 space-y-3">{history.slice(0, 5).map((entry) => <div key={entry.id} className="flex gap-3"><span className="mt-1 grid h-7 w-7 shrink-0 place-items-center rounded-full bg-violet-100 text-[10px] font-bold text-violet-700">B</span><div className="min-w-0 flex-1"><div className="text-xs text-slate-700"><strong>Bạn</strong> {entry.action.toLocaleLowerCase("vi")} <span className="font-medium">{entry.task_title}</span></div>{entry.detail && entry.action !== "Tạo task" && <div className="mt-0.5 truncate text-[11px] text-slate-500">{entry.action === "Đổi trạng thái" ? statusLabel(entry.detail) : entry.detail}</div>}<time className="mt-1 block text-[10px] text-slate-400">{entry.created_at}</time></div></div>)}{history.length === 0 && <p className="py-10 text-center text-xs text-slate-400">Chưa có hoạt động nào.</p>}</div></section>
      <section className="rounded-xl border border-slate-200 bg-white p-4"><h2 className="font-semibold text-slate-900">Phân bố ưu tiên</h2><p className="mt-1 text-xs text-slate-500">Số lượng công việc theo mức ưu tiên.</p><div className="mt-5 space-y-4">{priorities.map((priority) => { const count = issues.filter((issue) => issue.priority === priority.id).length; return <div key={priority.id} className="grid grid-cols-[52px_1fr_24px] items-center gap-3 text-xs"><span className="text-slate-600">{priority.label}</span><div className="h-3 overflow-hidden rounded-full bg-slate-100"><div className={`h-full rounded-full ${priority.color}`} style={{ width: `${(count / maxPriority) * 100}%` }}/></div><strong className="text-right text-slate-700">{count}</strong></div>; })}</div></section>
      <section className="rounded-xl border border-slate-200 bg-white p-4"><h2 className="font-semibold text-slate-900">Khối lượng công việc của nhóm</h2><p className="mt-1 text-xs text-slate-500">Số task đang được giao cho mỗi người.</p><div className="mt-5 space-y-3">{workloads.map(({ name, count }) => <div key={name} className="flex items-center gap-3"><span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-violet-100 text-[10px] font-bold text-violet-700">{name.split(/\s+/).map((part) => part[0]).slice(-2).join("").toUpperCase()}</span><span className="w-28 truncate text-xs font-medium text-slate-700">{name}</span><div className="h-6 flex-1 overflow-hidden rounded-md bg-slate-100"><div className="flex h-full items-center rounded-md bg-violet-600 px-2 text-[10px] font-semibold text-white" style={{ width: `${Math.max(20, (count / Math.max(1, issues.length)) * 100)}%` }}>{count} task</div></div></div>)}{workloads.length === 0 && <p className="py-8 text-center text-xs text-slate-400">Chưa có task được giao cho thành viên.</p>}</div></section>
    </div>
  </div>;
}
