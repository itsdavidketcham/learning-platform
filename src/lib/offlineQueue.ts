import type { SupabaseClient } from "@supabase/supabase-js";

export interface StudySessionWrite {
  id: string;
  user_id: string;
  subject_slug: string;
  topic: string | null;
  started_at: string;
  ended_at: string;
  duration_seconds: number;
  status: "completed";
}

export interface AssessmentAttemptWrite {
  id: string;
  user_id: string;
  assessment_slug: string;
  subject_slug: string;
  score: number;
  question_count: number;
  completed_at: string;
}

export interface JournalEntryWrite {
  user_id: string;
  entry_date: string;
  studied: string;
  learned: string;
  struggled: string;
  revise: string;
  tomorrow_goal: string;
  updated_at: string;
}

interface QueuedStudySession {
  key: string;
  kind: "study_session";
  user_id: string;
  payload: StudySessionWrite;
}

interface QueuedAssessmentAttempt {
  key: string;
  kind: "assessment_attempt";
  user_id: string;
  payload: AssessmentAttemptWrite;
}

export interface QueuedJournalEntry {
  key: string;
  kind: "journal_entry";
  user_id: string;
  payload: JournalEntryWrite;
  base_updated_at: string | null;
}

type QueuedWrite = QueuedStudySession | QueuedAssessmentAttempt | QueuedJournalEntry;

const DATABASE_NAME = "lumo-private-offline-queue";
const STORE_NAME = "writes";
export const OFFLINE_QUEUE_CHANGE = "lumo-offline-queue-change";

function messageFrom(cause: unknown) {
  if (cause instanceof Error) return cause.message;
  if (cause && typeof cause === "object" && "message" in cause && typeof cause.message === "string") {
    return cause.message;
  }
  return "An offline item could not be synced.";
}

function openDatabase() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = window.indexedDB.open(DATABASE_NAME, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(STORE_NAME, { keyPath: "key" });
    };
    request.onsuccess = () => {
      request.result.onversionchange = () => request.result.close();
      resolve(request.result);
    };
    request.onerror = () => reject(request.error ?? new Error("Offline storage could not be opened."));
    request.onblocked = () => reject(new Error("Offline storage is blocked by another open tab."));
  });
}

function notifyQueueChanged() {
  window.dispatchEvent(new Event(OFFLINE_QUEUE_CHANGE));
}

async function putWrite(write: QueuedWrite) {
  const database = await openDatabase();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction(STORE_NAME, "readwrite");
      transaction.objectStore(STORE_NAME).put(write);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error ?? new Error("Offline data could not be saved."));
      transaction.onabort = () => reject(transaction.error ?? new Error("Offline data save was cancelled."));
    });
    notifyQueueChanged();
  } finally {
    database.close();
  }
}

async function readWrites(): Promise<QueuedWrite[]> {
  const database = await openDatabase();
  try {
    return await new Promise<QueuedWrite[]>((resolve, reject) => {
      const transaction = database.transaction(STORE_NAME, "readonly");
      const request = transaction.objectStore(STORE_NAME).getAll();
      request.onsuccess = () => resolve(request.result as QueuedWrite[]);
      request.onerror = () => reject(request.error ?? new Error("Offline data could not be read."));
      transaction.onerror = () => reject(transaction.error ?? new Error("Offline data could not be read."));
    });
  } finally {
    database.close();
  }
}

async function deleteWrite(key: string) {
  const database = await openDatabase();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction(STORE_NAME, "readwrite");
      transaction.objectStore(STORE_NAME).delete(key);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error ?? new Error("Synced offline data could not be removed."));
      transaction.onabort = () => reject(transaction.error ?? new Error("Offline data removal was cancelled."));
    });
    notifyQueueChanged();
  } finally {
    database.close();
  }
}

export function queueStudySession(payload: StudySessionWrite) {
  return putWrite({
    key: `study_session:${payload.id}`,
    kind: "study_session",
    user_id: payload.user_id,
    payload,
  });
}

export function queueAssessmentAttempt(payload: AssessmentAttemptWrite) {
  return putWrite({
    key: `assessment_attempt:${payload.id}`,
    kind: "assessment_attempt",
    user_id: payload.user_id,
    payload,
  });
}

export function queueJournalEntry(payload: JournalEntryWrite, baseUpdatedAt: string | null) {
  return putWrite({
    key: `journal_entry:${payload.user_id}:${payload.entry_date}`,
    kind: "journal_entry",
    user_id: payload.user_id,
    payload,
    base_updated_at: baseUpdatedAt,
  });
}

export async function getQueuedJournalEntry(userId: string, entryDate: string) {
  const key = `journal_entry:${userId}:${entryDate}`;
  return (await readWrites()).find(
    (write): write is QueuedJournalEntry => write.key === key && write.kind === "journal_entry",
  ) ?? null;
}

export async function hasQueuedAssessmentAttempt(userId: string, attemptId: string) {
  const key = `assessment_attempt:${attemptId}`;
  return (await readWrites()).some((write) =>
    write.key === key && write.kind === "assessment_attempt" && write.user_id === userId);
}

export async function removeQueuedJournalEntry(userId: string, entryDate: string) {
  await deleteWrite(`journal_entry:${userId}:${entryDate}`);
}

export async function countQueuedWrites(userId: string) {
  return (await readWrites()).filter((write) => write.user_id === userId).length;
}

async function confirmDuplicate(client: SupabaseClient, table: "study_sessions" | "assessment_attempts", id: string, userId: string) {
  const { data, error } = await client.from(table)
    .select("id")
    .eq("id", id)
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new Error("A duplicate offline record belongs to a different or unavailable account.");
}

async function insertIdempotently(client: SupabaseClient, payload: StudySessionWrite | AssessmentAttemptWrite) {
  let table: "study_sessions" | "assessment_attempts";
  let error;
  if ("started_at" in payload) {
    table = "study_sessions";
    ({ error } = await client.from(table).insert(payload));
  } else {
    table = "assessment_attempts";
    ({ error } = await client.from(table).insert(payload));
  }
  if (!error) return;
  if (error.code !== "23505") throw error;
  await confirmDuplicate(client, table, payload.id, payload.user_id);
}

async function syncJournalEntry(client: SupabaseClient, write: QueuedJournalEntry) {
  const { data, error } = await client.rpc("save_my_journal_entry", {
    p_entry_date: write.payload.entry_date,
    p_studied: write.payload.studied,
    p_learned: write.payload.learned,
    p_struggled: write.payload.struggled,
    p_revise: write.payload.revise,
    p_tomorrow_goal: write.payload.tomorrow_goal,
    p_updated_at: write.payload.updated_at,
    p_expected_updated_at: write.base_updated_at,
  });
  if (error) throw error;
  if (data !== true) throw new Error("The journal entry sync did not confirm a save.");
}

export async function syncQueuedWrites(client: SupabaseClient, userId: string) {
  const writes = (await readWrites()).filter((write) => write.user_id === userId);
  const errors: string[] = [];
  let synced = 0;

  for (const write of writes) {
    try {
      if (write.kind === "study_session") {
        await insertIdempotently(client, write.payload);
      } else if (write.kind === "assessment_attempt") {
        await insertIdempotently(client, write.payload);
      } else {
        await syncJournalEntry(client, write);
      }
      await deleteWrite(write.key);
      synced += 1;
    } catch (cause) {
      errors.push(messageFrom(cause));
    }
  }

  return { synced, pending: writes.length - synced, errors };
}
