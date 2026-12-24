import { useEffect, useRef, useState } from "react";
import { CalendarDays, Clock3, X } from "lucide-react";

interface DateTimeFieldProps {
  value: string;
  onChange: (value: string) => void;
  compact?: boolean;
}

const pad = (value: number) => String(value).padStart(2, "0");
function localDate(date: Date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
const hours = Array.from({ length: 24 }, (_, index) => pad(index));
const minutes = Array.from({ length: 60 }, (_, index) => pad(index));

function TimeWheelColumn({ label, values, value, onSelect }: { label: string; values: string[]; value: string; onSelect: (value: string) => void }) {
  const wheelRef = useRef<HTMLDivElement>(null);
  const ignoreInitialScroll = useRef(true);
  useEffect(() => {
    const index = Math.max(0, values.indexOf(value));
    if (wheelRef.current) wheelRef.current.scrollTop = Math.max(0, index * 36 - 90);
    requestAnimationFrame(() => { ignoreInitialScroll.current = false; });
  }, []);

  return <div className="min-w-0 flex-1">
    <div className="mb-1 text-center text-[11px] font-semibold text-slate-400">{label}</div>
    <div ref={wheelRef} onScroll={(event) => {
      if (ignoreInitialScroll.current) return;
      const wheel = event.currentTarget;
      const index = Math.max(0, Math.min(values.length - 1, Math.round((wheel.scrollTop + wheel.clientHeight / 2 - 18) / 36)));
      if (values[index] !== value) onSelect(values[index]);
    }} className="h-[216px] snap-y snap-mandatory overflow-y-auto overscroll-contain rounded-xl bg-slate-50 text-center" style={{ scrollbarWidth: "none" }}>
      {values.map((item) => <button key={item} type="button" onClick={() => onSelect(item)} className={`block h-9 w-full snap-center text-sm transition ${item === value ? "rounded-lg bg-indigo-100 font-bold text-indigo-800" : "text-slate-500 hover:bg-slate-100"}`}>{item}</button>)}
    </div>
  </div>;
}

export default function DateTimeField({ value, onChange, compact = false }: DateTimeFieldProps) {
  const [dateValue, timeValue = ""] = value.split("T");
  const [timeOpen, setTimeOpen] = useState(false);
  const [selectedHour = "09", selectedMinute = "00"] = timeValue.split(":");

  function chooseDate(date: string) {
    onChange(date ? `${date}T${timeValue || "09:00"}` : "");
  }

  function chooseTime(time: string) {
    if (!time) return;
    const date = dateValue || localDate(new Date());
    onChange(`${date}T${time}`);
  }

  function chooseOffset(days: number) {
    const date = new Date();
    date.setDate(date.getDate() + days);
    onChange(`${localDate(date)}T${timeValue || "09:00"}`);
  }

  const controlClass = compact
    ? "h-9 rounded-lg border border-slate-200 bg-white px-2 text-xs text-slate-700 outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
    : "h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100";

  return <div className="flex flex-wrap items-center gap-2">
    <label className={`flex items-center gap-1.5 ${controlClass}`} title="Chọn ngày">
      <CalendarDays size={15} className="shrink-0 text-slate-400" />
      <input type="date" value={dateValue || ""} onChange={(event) => chooseDate(event.target.value)} aria-label="Ngày" className="min-w-0 bg-transparent outline-none" />
    </label>
    <div className="relative">
      <button type="button" onClick={() => setTimeOpen((open) => !open)} aria-label="Mở bộ chọn giờ và phút" aria-expanded={timeOpen} className={`flex items-center gap-1.5 ${controlClass}`} title="Chọn giờ và phút">
        <Clock3 size={15} className="shrink-0 text-slate-400" />
        <span className={timeValue ? "text-slate-700" : "text-slate-400"}>{timeValue || "Chọn giờ"}</span>
      </button>
      {timeOpen && <div className="absolute left-0 top-full z-40 mt-2 w-[188px] rounded-2xl border border-slate-200 bg-white p-3 shadow-xl">
        <div className="mb-2 text-center text-xs font-semibold text-slate-700">Cuộn để chọn giờ · phút</div>
        <div className="flex gap-2"><TimeWheelColumn label="GIỜ" values={hours} value={selectedHour} onSelect={(hour) => chooseTime(`${hour}:${selectedMinute}`)} /><TimeWheelColumn label="PHÚT" values={minutes} value={selectedMinute} onSelect={(minute) => chooseTime(`${selectedHour}:${minute}`)} /></div>
        <button type="button" onClick={() => setTimeOpen(false)} className="mt-2 w-full rounded-lg bg-indigo-700 py-2 text-xs font-semibold text-white hover:bg-indigo-800">Xong</button>
      </div>}
    </div>
    <div className="flex items-center gap-1">
      <button type="button" onClick={() => chooseOffset(0)} className="rounded-lg px-2 py-1.5 text-[11px] font-medium text-indigo-700 hover:bg-indigo-50">Hôm nay</button>
      <button type="button" onClick={() => chooseOffset(1)} className="rounded-lg px-2 py-1.5 text-[11px] font-medium text-indigo-700 hover:bg-indigo-50">Ngày mai</button>
      <button type="button" onClick={() => chooseTime("09:00")} className="rounded-lg px-2 py-1.5 text-[11px] font-medium text-slate-500 hover:bg-slate-100">09:00</button>
      <button type="button" onClick={() => chooseTime("13:00")} className="rounded-lg px-2 py-1.5 text-[11px] font-medium text-slate-500 hover:bg-slate-100">13:00</button>
      {value && <button type="button" aria-label="Xóa thời gian" onClick={() => onChange("")} className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-500"><X size={14} /></button>}
    </div>
  </div>;
}
