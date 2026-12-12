import { useEffect, useState, type FormEvent } from "react";
import { Link, Navigate } from "react-router-dom";
import { useAuth } from "../auth/AuthProvider";
import { supabase } from "../lib/supabase";
import { localDateKey } from "../lib/studyActivity";
import {
  getQueuedJournalEntry,
  OFFLINE_QUEUE_CHANGE,
  queueJournalEntry,
  removeQueuedJournalEntry,
  type JournalEntryWrite,
  type QueuedJournalEntry,
} from "../lib/offlineQueue";

interface JournalEntry {
  id: string;
  entry_date: string;
  studied: string;
  learned: string;
  struggled: string;
  revise: string;
  tomorrow_goal: string;
  updated_at: string;
}

type JournalFields = Omit<JournalEntry, "id" | "entry_date" | "updated_at">;

const EMPTY_FIELDS: JournalFields = {
  studied: "",
  learned: "",
  struggled: "",
  revise: "",
  tomorrow_goal: "",
};

const ENTRY_COLUMNS = "id, entry_date, studied, learned, struggled, revise, tomorrow_goal, updated_at";

function isJournalEntry(value: unknown): value is JournalEntry {
  if (!value || typeof value !== "object") return false;
  const row = value as Record<string, unknown>;
  return (
    typeof row.id === "string" &&
    typeof row.entry_date === "string" &&
    typeof row.studied === "string" &&
    typeof row.learned === "string" &&
    typeof row.struggled === "string" &&
    typeof row.revise === "string" &&
    typeof row.tomorrow_goal === "string" &&
    typeof row.updated_at === "string"
  );
}

function getErrorMessage(cause: unknown) {
  if (cause instanceof Error) return cause.message;
  if (cause && typeof cause === "object" && "message" in cause && typeof cause.message === "string") {
    return cause.message;
  }
  return "An unexpected error occurred.";
}

function sameTimestamp(left: string | null, right: string | null) {
  if (left === null || right === null) return left === right;
  const leftTime = Date.parse(left);
  const rightTime = Date.parse(right);
  return Number.isFinite(leftTime) && leftTime === rightTime;
}

export default function DailyJournal() {
  const { session, loading } = useAuth();
  const userId = session?.user.id;
  const [entryDate, setEntryDate] = useState(() => localDateKey(new Date()));
  const [fields, setFields] = useState<JournalFields>(EMPTY_FIELDS);
  const [history, setHistory] = useState<JournalEntry[]>([]);
  const [entryLoading, setEntryLoading] = useState(true);
  const [historyError, setHistoryError] = useState("");
  const [saveError, setSaveError] = useState("");
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [baseUpdatedAt, setBaseUpdatedAt] = useState<string | null>(null);
  const [queuedJournal, setQueuedJournal] = useState<QueuedJournalEntry | null>(null);
  const [remoteEntry, setRemoteEntry] = useState<JournalEntry | null>(null);
  const [journalConflict, setJournalConflict] = useState(false);

  useEffect(() => {
    const journalUserId = userId ?? "";
    if (!journalUserId || !supabase) {
      setEntryLoading(false);
      setHistoryError("Your journal is unavailable because Supabase is not configured.");
      return;
    }

    let active = true;
    const client = supabase;
    const historyFrom = new Date();
    historyFrom.setDate(historyFrom.getDate() - 180);
    const fromDate = localDateKey(historyFrom);

    async function loadEntries() {
      setEntryLoading(true);
      setHistoryError("");
      setSaveError("");
      setMessage("");
      setFields(EMPTY_FIELDS);
      setBaseUpdatedAt(null);
      setQueuedJournal(null);
      setRemoteEntry(null);
      setJournalConflict(false);
      try {
        let queuedDraft: QueuedJournalEntry | null = null;
        try {
          queuedDraft = await getQueuedJournalEntry(journalUserId, entryDate);
        } catch (cause) {
          if (active) setSaveError(`A local journal draft could not be loaded: ${getErrorMessage(cause)}`);
        }
        const [entryResult, historyResult] = await Promise.all([
          client.from("journal_entries")
            .select(ENTRY_COLUMNS)
            .eq("user_id", journalUserId)
            .eq("entry_date", entryDate)
            .maybeSingle(),
          client.from("journal_entries")
            .select(ENTRY_COLUMNS)
            .eq("user_id", journalUserId)
            .gte("entry_date", fromDate)
            .order("entry_date", { ascending: false })
            .limit(30),
        ]);
        if (entryResult.error) throw entryResult.error;
        if (historyResult.error) throw historyResult.error;
        const selected = entryResult.data === null ? null : isJournalEntry(entryResult.data)
          ? entryResult.data
          : null;
        if (entryResult.data !== null && !selected) {
          throw new Error("The selected journal entry returned invalid data.");
        }
        const entries = Array.isArray(historyResult.data)
          ? historyResult.data.filter(isJournalEntry)
          : [];
        if (Array.isArray(historyResult.data) && entries.length !== historyResult.data.length) {
          throw new Error("Some journal history entries are invalid.");
        }
        if (!active) return;
        setRemoteEntry(selected);
        setBaseUpdatedAt(selected?.updated_at ?? null);
        setQueuedJournal(queuedDraft);
        const conflict = Boolean(queuedDraft && !sameTimestamp(
          selected?.updated_at ?? null,
          queuedDraft.base_updated_at,
        ));
        setJournalConflict(conflict);
        const visibleEntry = queuedDraft && !conflict ? queuedDraft.payload : selected;
        setFields(visibleEntry ? {
          studied: visibleEntry.studied,
          learned: visibleEntry.learned,
          struggled: visibleEntry.struggled,
          revise: visibleEntry.revise,
          tomorrow_goal: visibleEntry.tomorrow_goal,
        } : EMPTY_FIELDS);
        if (queuedDraft && !conflict) {
          setBaseUpdatedAt(queuedDraft.base_updated_at);
          setMessage("Showing the check-in saved on this device. It is waiting to sync.");
        }
        setHistory(entries);
      } catch (cause) {
        if (!active) return;
        setHistoryError(getErrorMessage(cause));
        try {
          const queuedDraft = await getQueuedJournalEntry(journalUserId, entryDate);
          if (!active || !queuedDraft) return;
          setQueuedJournal(queuedDraft);
          setRemoteEntry(null);
          setBaseUpdatedAt(queuedDraft.base_updated_at);
          setJournalConflict(false);
          setFields({
            studied: queuedDraft.payload.studied,
            learned: queuedDraft.payload.learned,
            struggled: queuedDraft.payload.struggled,
            revise: queuedDraft.payload.revise,
            tomorrow_goal: queuedDraft.payload.tomorrow_goal,
          });
          setMessage("Showing the check-in saved on this device. It will sync when your connection returns.");
        } catch (queueCause) {
          setSaveError(`The saved local check-in could not be loaded: ${getErrorMessage(queueCause)}`);
        }
      } finally {
        if (active) setEntryLoading(false);
      }
    }

    void loadEntries();
    return () => { active = false; };
  }, [entryDate, refreshKey, userId]);

  useEffect(() => {
    const handleQueueChange = () => setRefreshKey((current) => current + 1);
    window.addEventListener(OFFLINE_QUEUE_CHANGE, handleQueueChange);
    return () => window.removeEventListener(OFFLINE_QUEUE_CHANGE, handleQueueChange);
  }, []);

  async function saveEntry(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaveError("");
    setMessage("");
    if (!supabase || !userId) {
      setSaveError("Your journal entry could not be saved because your account is unavailable.");
      return;
    }
    if (!Object.values(fields).some((value) => value.trim())) {
      setSaveError("Add at least one reflection before saving your check-in.");
      return;
    }

    setSaving(true);
    const payload: JournalEntryWrite = {
      user_id: userId,
      entry_date: entryDate,
      ...fields,
      updated_at: new Date().toISOString(),
    };
    try {
      if (!navigator.onLine) {
        await queueJournalEntry(payload, baseUpdatedAt);
        setQueuedJournal({
          key: `journal_entry:${userId}:${entryDate}`,
          kind: "journal_entry",
          user_id: userId,
          payload,
          base_updated_at: baseUpdatedAt,
        });
        setMessage("Your check-in is saved on this device and will sync when you reconnect.");
        return;
      }
      const { data, error } = await supabase.from("journal_entries")
        .upsert(payload, { onConflict: "user_id,entry_date" })
        .select(ENTRY_COLUMNS)
        .single();
      if (error) throw error;
      if (!isJournalEntry(data)) throw new Error("The saved journal entry returned invalid data.");
      if (queuedJournal) await removeQueuedJournalEntry(userId, entryDate);
      setQueuedJournal(null);
      setJournalConflict(false);
      setBaseUpdatedAt(data.updated_at);
      setMessage("Your check-in has been saved privately.");
      setRefreshKey((current) => current + 1);
    } catch (cause) {
      if (!navigator.onLine) {
        try {
          await queueJournalEntry(payload, baseUpdatedAt);
          setQueuedJournal({
            key: `journal_entry:${userId}:${entryDate}`,
            kind: "journal_entry",
            user_id: userId,
            payload,
            base_updated_at: baseUpdatedAt,
          });
          setMessage("Your check-in is saved on this device and will sync when you reconnect.");
        } catch (queueCause) {
          setSaveError(`Your check-in could not be saved online or on this device: ${getErrorMessage(queueCause)}`);
        }
      } else {
        setSaveError(`Your check-in could not be saved: ${getErrorMessage(cause)}`);
      }
    } finally {
      setSaving(false);
    }
  }

  async function keepOnlineJournalVersion() {
    if (!userId) return;
    try {
      await removeQueuedJournalEntry(userId, entryDate);
      setQueuedJournal(null);
      setJournalConflict(false);
      setBaseUpdatedAt(remoteEntry?.updated_at ?? null);
      setFields(remoteEntry ? {
        studied: remoteEntry.studied,
        learned: remoteEntry.learned,
        struggled: remoteEntry.struggled,
        revise: remoteEntry.revise,
        tomorrow_goal: remoteEntry.tomorrow_goal,
      } : EMPTY_FIELDS);
      setMessage("Kept the online version and removed the conflicting offline draft.");
    } catch (cause) {
      setSaveError(`The offline draft could not be removed: ${getErrorMessage(cause)}`);
    }
  }

  async function keepOfflineJournalVersion() {
    if (!userId || !queuedJournal) return;
    const nextDraft = {
      ...queuedJournal,
      base_updated_at: remoteEntry?.updated_at ?? null,
    };
    try {
      await queueJournalEntry(nextDraft.payload, nextDraft.base_updated_at);
      setQueuedJournal(nextDraft);
      setJournalConflict(false);
      setBaseUpdatedAt(nextDraft.base_updated_at);
      setFields({
        studied: nextDraft.payload.studied,
        learned: nextDraft.payload.learned,
        struggled: nextDraft.payload.struggled,
        revise: nextDraft.payload.revise,
        tomorrow_goal: nextDraft.payload.tomorrow_goal,
      });
      setMessage("Selected the offline version. It will replace the online version after syncing.");
    } catch (cause) {
      setSaveError(`The offline version could not be queued: ${getErrorMessage(cause)}`);
    }
  }

  if (loading) {
    return <p role="status" className="py-12 text-center text-slate-600">Loading your account...</p>;
  }
  if (!session) return <Navigate to="/login" replace />;

  const prompts: { field: keyof JournalFields; label: string }[] = [
    { field: "studied", label: "What did I study today?" },
    { field: "learned", label: "What did I learn?" },
    { field: "struggled", label: "What did I struggle with?" },
    { field: "revise", label: "What should I revise?" },
    { field: "tomorrow_goal", label: "What is my goal for tomorrow?" },
  ];

  return (
    <div className="space-y-7">
      <header className="rounded-2xl bg-ink px-6 py-8 text-white sm:px-8">
        <p className="text-sm font-bold uppercase tracking-[0.16em] text-teal-200">My Daily Check-in</p>
        <h1 className="mt-2 text-3xl font-extrabold sm:text-4xl">Reflect, then plan your next step</h1>
        <p className="mt-3 max-w-2xl text-slate-200">Your entries are private to your account.</p>
      </header>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
        <section aria-labelledby="journal-heading" className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-7">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-sm font-bold uppercase tracking-wide text-teal">Daily reflection</p>
              <h2 id="journal-heading" className="mt-1 text-2xl font-extrabold">Your check-in</h2>
            </div>
            <label className="text-sm font-semibold text-slate-600">
              Entry date
              <input
                type="date"
                max={localDateKey(new Date())}
                value={entryDate}
                onChange={(event) => setEntryDate(event.target.value)}
                className="ml-2 rounded-lg border border-slate-300 bg-white px-2 py-1.5"
              />
            </label>
          </div>

          {journalConflict && queuedJournal && (
            <div role="alert" className="mt-4 rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
              <p className="font-semibold">
                This offline draft conflicts with {remoteEntry ? "a newer online check-in" : "an online check-in that is no longer available"}.
                Both versions are preserved until you choose one.
              </p>
              <p className="mt-2">
                The device copy was saved {new Intl.DateTimeFormat("en-ZA", { dateStyle: "medium", timeStyle: "short" })
                  .format(new Date(queuedJournal.payload.updated_at))}.
                {remoteEntry && ` The online copy was last updated ${new Intl.DateTimeFormat("en-ZA", { dateStyle: "medium", timeStyle: "short" })
                  .format(new Date(remoteEntry.updated_at))}.`}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" onClick={() => void keepOnlineJournalVersion()}
                  className="rounded-lg border border-amber-700 px-3 py-2 font-semibold">
                  Keep online version
                </button>
                <button type="button" onClick={() => void keepOfflineJournalVersion()}
                  className="rounded-lg bg-amber-900 px-3 py-2 font-semibold text-white">
                  Use offline version
                </button>
              </div>
            </div>
          )}
          {historyError && <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-800">{historyError}</p>}
          {entryLoading ? (
            <p role="status" className="mt-5 text-sm text-slate-600">Loading this day’s entry...</p>
          ) : (
            <form onSubmit={saveEntry} className="mt-5 space-y-4">
              {prompts.map(({ field, label }) => (
                <label key={field} className="block text-sm font-semibold">
                  {label}
                  <textarea
                    maxLength={5000}
                    rows={3}
                    value={fields[field]}
                    onChange={(event) => setFields((current) => ({ ...current, [field]: event.target.value }))}
                    className="mt-1 block w-full resize-y rounded-lg border border-slate-300 bg-white px-3 py-2 font-normal"
                  />
                </label>
              ))}
              {saveError && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{saveError}</p>}
              {message && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900">{message}</p>}
              <button type="submit" disabled={saving || journalConflict}
                className="rounded-lg bg-ink px-5 py-3 font-semibold text-white hover:bg-slate-800 disabled:cursor-wait disabled:opacity-60">
                {saving ? "Saving..." : "Save check-in"}
              </button>
            </form>
          )}
        </section>

        <section aria-labelledby="journal-history-heading" className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-7">
          <p className="text-sm font-bold uppercase tracking-wide text-teal">Look back</p>
          <h2 id="journal-history-heading" className="mt-1 text-2xl font-extrabold">Recent entries</h2>
          {history.length === 0 ? (
            <p className="mt-5 rounded-xl border border-dashed border-slate-300 p-5 text-sm text-slate-600">
              Saved check-ins from the past six months will appear here.
            </p>
          ) : (
            <ul className="mt-5 space-y-2">
              {history.map((entry) => (
                <li key={entry.id}>
                  <button
                    type="button"
                    aria-current={entry.entry_date === entryDate ? "date" : undefined}
                    onClick={() => setEntryDate(entry.entry_date)}
                    className={`w-full rounded-xl border p-4 text-left ${entry.entry_date === entryDate ? "border-teal bg-teal-50" : "border-slate-200 hover:bg-slate-50"}`}
                  >
                    <span className="font-semibold">
                      {new Intl.DateTimeFormat("en-ZA", { dateStyle: "full" }).format(new Date(`${entry.entry_date}T12:00:00`))}
                    </span>
                    <span className="mt-1 block truncate text-sm text-slate-600">{entry.studied || entry.learned || entry.tomorrow_goal || "Reflection entry"}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <Link to="/dashboard" className="inline-flex font-semibold text-teal hover:underline">← Back to dashboard</Link>
    </div>
  );
}
