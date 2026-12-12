import { SUBJECTS } from "../data/curriculum";

export interface StudyMetrics {
  total_seconds: number;
  today_seconds: number;
  week_seconds: number;
  last_session_at: string | null;
}

export interface StudyActivity {
  activity_date: string;
  subject_slug: string;
  duration_seconds: number;
}

export interface StudyGoals {
  daily_goal_minutes: number;
  weekly_goal_minutes: number;
}

export interface StudySession {
  id: string;
  subject_slug: string;
  topic: string | null;
  started_at: string;
  ended_at: string;
  duration_seconds: number;
}

export function isStudyMetrics(value: unknown): value is StudyMetrics {
  if (!value || typeof value !== "object") return false;
  const row = value as Record<string, unknown>;
  return (
    typeof row.total_seconds === "number" &&
    typeof row.today_seconds === "number" &&
    typeof row.week_seconds === "number" &&
    (row.last_session_at === null || typeof row.last_session_at === "string")
  );
}

export function isStudyActivity(value: unknown): value is StudyActivity {
  if (!value || typeof value !== "object") return false;
  const row = value as Record<string, unknown>;
  return (
    typeof row.activity_date === "string" &&
    typeof row.subject_slug === "string" &&
    SUBJECTS.some((subject) => subject.slug === row.subject_slug) &&
    typeof row.duration_seconds === "number" &&
    Number.isInteger(row.duration_seconds) &&
    row.duration_seconds >= 0
  );
}

export function isStudyGoals(value: unknown): value is StudyGoals {
  if (!value || typeof value !== "object") return false;
  const row = value as Record<string, unknown>;
  return (
    typeof row.daily_goal_minutes === "number" &&
    Number.isInteger(row.daily_goal_minutes) &&
    row.daily_goal_minutes >= 10 &&
    row.daily_goal_minutes <= 600 &&
    typeof row.weekly_goal_minutes === "number" &&
    Number.isInteger(row.weekly_goal_minutes) &&
    row.weekly_goal_minutes >= 30 &&
    row.weekly_goal_minutes <= 3600
  );
}

export function isStudySession(value: unknown): value is StudySession {
  if (!value || typeof value !== "object") return false;
  const row = value as Record<string, unknown>;
  return (
    typeof row.id === "string" &&
    typeof row.subject_slug === "string" &&
    SUBJECTS.some((subject) => subject.slug === row.subject_slug) &&
    (row.topic === null || typeof row.topic === "string") &&
    typeof row.started_at === "string" &&
    typeof row.ended_at === "string" &&
    typeof row.duration_seconds === "number" &&
    Number.isInteger(row.duration_seconds) &&
    row.duration_seconds > 0
  );
}

export function localDateKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function localMidnight(date: Date) {
  const midnight = new Date(date);
  midnight.setHours(0, 0, 0, 0);
  return midnight;
}

export function formatMinutes(minutes: number) {
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;
  return remainingMinutes ? `${hours} hr ${remainingMinutes} min` : `${hours} hr`;
}
