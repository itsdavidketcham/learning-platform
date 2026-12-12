import type { GradeNumber } from "../data/curriculum";

export interface RecentSubject {
  subjectSlug: string;
  grade: GradeNumber;
  accessedAt: string;
}

const STORAGE_PREFIX = "lumo-recent-subjects";
const MAX_RECENT_SUBJECTS = 6;

function isRecentSubject(value: unknown): value is RecentSubject {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  return typeof item.subjectSlug === "string" &&
    (item.grade === 10 || item.grade === 11 || item.grade === 12) &&
    typeof item.accessedAt === "string" &&
    Number.isFinite(Date.parse(item.accessedAt));
}

function storageKey(userId: string) {
  return `${STORAGE_PREFIX}:${userId}`;
}

export function readRecentSubjects(userId: string): RecentSubject[] {
  const raw = window.localStorage.getItem(storageKey(userId));
  if (!raw) return [];

  const parsed: unknown = JSON.parse(raw);
  if (!Array.isArray(parsed) || !parsed.every(isRecentSubject)) {
    throw new Error("The saved recent-subject list is invalid.");
  }
  return parsed;
}

export function recordRecentSubject(userId: string, subjectSlug: string, grade: GradeNumber) {
  const current = readRecentSubjects(userId);
  const next = [
    { subjectSlug, grade, accessedAt: new Date().toISOString() },
    ...current.filter((item) => item.subjectSlug !== subjectSlug || item.grade !== grade),
  ].slice(0, MAX_RECENT_SUBJECTS);
  window.localStorage.setItem(storageKey(userId), JSON.stringify(next));
}
