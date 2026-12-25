import { CalendarDays, X } from "lucide-react";
import TimePicker from "./TimePicker";

interface DateTimeFieldProps {
  value: string;
  onChange: (value: string) => void;
  compact?: boolean;
}

const pad = (value: number) => String(value).padStart(2, "0");
function localDate(date: Date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export default function DateTimeField({ value, onChange, compact = false }: DateTimeFieldProps) {
  const [dateValue, timeValue = ""] = value.split("T");
  const controlClass = compact
    ? "h-9 rounded-lg border border-slate-200 bg-white px-2 text-xs text-slate-700 outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
    : "h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100";

  function chooseDate(date: string) {
    onChange(date ? `${date}T${timeValue || "09:00"}` : "");
  }

  function chooseTime(time: string) {
    if (!time) return;
    onChange(`${dateValue || localDate(new Date())}T${time}`);
  }

  return <div className="flex flex-wrap items-center gap-2">
    <label className={`flex items-center gap-1.5 ${controlClass}`} title="Chọn ngày"><CalendarDays size={15} className="shrink-0 text-slate-400" /><input type="date" value={dateValue || ""} onChange={(event) => chooseDate(event.target.value)} aria-label="Ngày" className="min-w-0 bg-transparent outline-none" /></label>
    <TimePicker compact={compact} value={timeValue} onChange={chooseTime} />
    {value && <button type="button" aria-label="Xóa thời gian" onClick={() => onChange("")} className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-500"><X size={14} /></button>}
  </div>;
}
