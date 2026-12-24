import { useEffect, useRef, useState } from "react";
import { Clock3 } from "lucide-react";

interface TimePickerProps {
  value: string;
  onChange: (value: string) => void;
  compact?: boolean;
}

const pad = (value: number) => String(value).padStart(2, "0");
const hours = Array.from({ length: 24 }, (_, index) => pad(index));
const minutes = Array.from({ length: 60 }, (_, index) => pad(index));

function WheelColumn({ label, values, value, onSelect }: { label: string; values: string[]; value: string; onSelect: (value: string) => void }) {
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

export default function TimePicker({ value, onChange, compact = false }: TimePickerProps) {
  const [open, setOpen] = useState(false);
  const [selectedHour = "09", selectedMinute = "00"] = value.split(":");
  const controlClass = compact
    ? "h-9 rounded-lg border border-slate-200 bg-white px-2 text-xs text-slate-700 outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
    : "h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100";

  return <div className="relative">
    <button type="button" onClick={() => setOpen((isOpen) => !isOpen)} aria-label="Mở bộ chọn giờ và phút" aria-expanded={open} className={`flex items-center gap-1.5 ${controlClass}`} title="Chọn giờ và phút"><Clock3 size={15} className="shrink-0 text-slate-400" /><span>{value || "Chọn giờ"}</span></button>
    {open && <div className="absolute left-0 top-full z-40 mt-2 w-[188px] rounded-2xl border border-slate-200 bg-white p-3 shadow-xl">
      <div className="mb-2 text-center text-xs font-semibold text-slate-700">Cuộn để chọn giờ · phút</div>
      <div className="flex gap-2"><WheelColumn label="GIỜ" values={hours} value={selectedHour} onSelect={(hour) => onChange(`${hour}:${selectedMinute}`)} /><WheelColumn label="PHÚT" values={minutes} value={selectedMinute} onSelect={(minute) => onChange(`${selectedHour}:${minute}`)} /></div>
      <button type="button" onClick={() => setOpen(false)} className="mt-2 w-full rounded-lg bg-indigo-700 py-2 text-xs font-semibold text-white hover:bg-indigo-800">Xong</button>
    </div>}
  </div>;
}
