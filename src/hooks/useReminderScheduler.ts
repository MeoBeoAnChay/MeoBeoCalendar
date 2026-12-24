import { useEffect, useRef } from "react";
import { sendNotification } from "@tauri-apps/plugin-notification";
import type { Alarm, Task } from "../db";

const dayKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

function repeatsOn(alarm: Alarm, date: Date) {
  if (alarm.repeat_days === "daily") return true;
  if (alarm.repeat_days === "weekdays") return date.getDay() >= 1 && date.getDay() <= 5;
  if (alarm.repeat_days === "weekend") return date.getDay() === 0 || date.getDay() === 6;
  const mondayBasedDay = ((date.getDay() + 6) % 7) + 1;
  return alarm.repeat_days.split(",").map(Number).includes(mondayBasedDay);
}

export function useReminderScheduler(tasks: Task[], alarms: Alarm[], dnd: boolean, permissionGranted: boolean) {
  const lastCheck = useRef(Date.now() - 60_000);
  const firedKeys = useRef(new Set<string>());

  useEffect(() => {
    let active = true;
    let checking = false;

    async function checkReminders() {
      if (checking) return;
      checking = true;
      const now = new Date();
      const previous = new Date(lastCheck.current);
      lastCheck.current = now.getTime();
      try {
        for (const alarm of alarms) {
          if (!alarm.is_active) continue;
          const [hour, minute] = alarm.time.split(":").map(Number);
          if (!Number.isInteger(hour) || !Number.isInteger(minute)) continue;
          const due = new Date(now);
          due.setHours(hour, minute, 0, 0);
          const key = `alarm:${alarm.id}:${dayKey(now)}`;
          if (due > now || due <= previous || now.getTime() - due.getTime() > 120_000 || !repeatsOn(alarm, now) || firedKeys.current.has(key)) continue;
          firedKeys.current.add(key);
          if (!dnd && permissionGranted) sendNotification({ title: `⏰ ${alarm.label}`, body: `Đã đến giờ · ${alarm.time}` });
        }

        for (const task of tasks) {
          if (task.parent_id != null || task.status !== "todo" || !task.due_at) continue;
          const due = new Date(task.due_at.length === 16 ? `${task.due_at}:00` : task.due_at);
          const key = `task:${task.id}:${task.due_at}`;
          if (Number.isNaN(due.getTime()) || due > now || due <= previous || now.getTime() - due.getTime() > 120_000 || firedKeys.current.has(key)) continue;
          firedKeys.current.add(key);
          if (!dnd && permissionGranted) sendNotification({ title: "Đến giờ công việc", body: task.title });
        }
      } catch (error) {
        console.error("Không thể gửi thông báo nhắc việc", error);
      } finally {
        checking = false;
      }
    }

    void checkReminders();
    const timer = window.setInterval(() => { if (active) void checkReminders(); }, 10_000);
    return () => { active = false; window.clearInterval(timer); };
  }, [alarms, dnd, permissionGranted, tasks]);
}
