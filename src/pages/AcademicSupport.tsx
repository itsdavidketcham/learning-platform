import { useEffect, useState, type FormEvent } from "react";
import { Link, Navigate } from "react-router-dom";
import { useAuth } from "../auth/AuthProvider";
import { supabase } from "../lib/supabase";

type UserRole = "student" | "tutor" | "admin";
type SubjectSlug = "mathematics" | "life-sciences";

interface AcademicQuestion {
  id: string;
  learner_id: string;
  assigned_tutor_id: string | null;
  subject_slug: SubjectSlug;
  topic: string;
  question: string;
  status: "open" | "assigned" | "answered" | "closed";
  created_at: string;
}

interface AcademicReply {
  id: string;
  question_id: string;
  sender_id: string;
  body: string;
  attachment_path: string | null;
  created_at: string;
  attachment_url?: string;
}

interface TutorProfile {
  id: string;
  display_name: string;
}

const QUESTION_COLUMNS = "id, learner_id, assigned_tutor_id, subject_slug, topic, question, status, created_at";
const REPLY_COLUMNS = "id, question_id, sender_id, body, attachment_path, created_at";
const ALLOWED_FILE_TYPES = ["application/pdf", "image/jpeg", "image/png"];
const MAX_FILE_BYTES = 20 * 1024 * 1024;
const STORAGE_BUCKET = "academic-attachments";

function isRole(value: unknown): value is UserRole {
  return value === "student" || value === "tutor" || value === "admin";
}

function isQuestion(value: unknown): value is AcademicQuestion {
  if (!value || typeof value !== "object") return false;
  const row = value as Record<string, unknown>;
  return typeof row.id === "string" &&
    typeof row.learner_id === "string" &&
    (typeof row.assigned_tutor_id === "string" || row.assigned_tutor_id === null) &&
    (row.subject_slug === "mathematics" || row.subject_slug === "life-sciences") &&
    typeof row.topic === "string" &&
    typeof row.question === "string" &&
    (row.status === "open" || row.status === "assigned" || row.status === "answered" || row.status === "closed") &&
    typeof row.created_at === "string";
}

function isReply(value: unknown): value is AcademicReply {
  if (!value || typeof value !== "object") return false;
  const row = value as Record<string, unknown>;
  return typeof row.id === "string" &&
    typeof row.question_id === "string" &&
    typeof row.sender_id === "string" &&
    typeof row.body === "string" &&
    (typeof row.attachment_path === "string" || row.attachment_path === null) &&
    typeof row.created_at === "string";
}

function getErrorMessage(cause: unknown) {
  return cause instanceof Error ? cause.message : "An unexpected error occurred.";
}

function safeAttachmentName(name: string) {
  return name.replace(/[^A-Za-z0-9._-]/g, "_").slice(0, 100) || "attachment";
}

export default function AcademicSupport() {
  const { session, loading } = useAuth();
  const userId = session?.user.id;
  const [role, setRole] = useState<UserRole | null>(null);
  const [questions, setQuestions] = useState<AcademicQuestion[]>([]);
  const [tutors, setTutors] = useState<TutorProfile[]>([]);
  const [selectedQuestionId, setSelectedQuestionId] = useState("");
  const [replies, setReplies] = useState<AcademicReply[]>([]);
  const [pageLoading, setPageLoading] = useState(true);
  const [threadLoading, setThreadLoading] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [threadError, setThreadError] = useState("");
  const [actionError, setActionError] = useState("");
  const [notice, setNotice] = useState("");
  const [subject, setSubject] = useState<SubjectSlug>("mathematics");
  const [topic, setTopic] = useState("");
  const [questionText, setQuestionText] = useState("");
  const [replyText, setReplyText] = useState("");
  const [questionFile, setQuestionFile] = useState<File | null>(null);
  const [replyFile, setReplyFile] = useState<File | null>(null);
  const [savingQuestion, setSavingQuestion] = useState(false);
  const [sendingReply, setSendingReply] = useState(false);
  const [assigning, setAssigning] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [threadRefreshKey, setThreadRefreshKey] = useState(0);

  useEffect(() => {
    if (!userId || !supabase) {
      setPageLoading(false);
      setLoadError("Academic support is unavailable because Supabase is not configured.");
      return;
    }

    let active = true;
    const client = supabase;

    async function loadSupport() {
      setPageLoading(true);
      setLoadError("");
      try {
        const profileResult = await client.from("profiles").select("role").eq("id", userId).maybeSingle();
        if (profileResult.error) throw profileResult.error;
        if (!profileResult.data || !isRole(profileResult.data.role)) {
          throw new Error("Your account profile could not be verified.");
        }
        const currentRole = profileResult.data.role;
        const questionsPromise = client.from("academic_questions")
          .select(QUESTION_COLUMNS)
          .order("created_at", { ascending: false })
          .limit(50);
        const tutorsPromise = currentRole === "admin"
          ? client.from("profiles").select("id, display_name").eq("role", "tutor").order("display_name")
          : Promise.resolve({ data: [], error: null });
        const [questionsResult, tutorsResult] = await Promise.all([questionsPromise, tutorsPromise]);
        if (questionsResult.error) throw questionsResult.error;
        if (tutorsResult.error) throw tutorsResult.error;

        const loadedQuestions = Array.isArray(questionsResult.data) ? questionsResult.data.filter(isQuestion) : [];
        if (!Array.isArray(questionsResult.data) || loadedQuestions.length !== questionsResult.data.length) {
          throw new Error("The academic support queue returned invalid data.");
        }
        const loadedTutors = Array.isArray(tutorsResult.data)
          ? tutorsResult.data.filter((tutor): tutor is TutorProfile =>
            Boolean(tutor && typeof tutor.id === "string" && typeof tutor.display_name === "string"))
          : [];
        if (!Array.isArray(tutorsResult.data) || loadedTutors.length !== tutorsResult.data.length) {
          throw new Error("The tutor list returned invalid data.");
        }

        if (!active) return;
        setRole(currentRole);
        setQuestions(loadedQuestions);
        setTutors(loadedTutors);
        setSelectedQuestionId((current) =>
          loadedQuestions.some((item) => item.id === current) ? current : (loadedQuestions[0]?.id ?? ""));
      } catch (cause) {
        if (active) setLoadError(getErrorMessage(cause));
      } finally {
        if (active) setPageLoading(false);
      }
    }

    void loadSupport();
    return () => { active = false; };
  }, [refreshKey, userId]);

  useEffect(() => {
    if (!selectedQuestionId || !supabase) {
      setReplies([]);
      return;
    }

    let active = true;
    const client = supabase;

    async function loadReplies() {
      setThreadLoading(true);
      setThreadError("");
      try {
        const { data, error } = await client.from("academic_replies")
          .select(REPLY_COLUMNS)
          .eq("question_id", selectedQuestionId)
          .order("created_at", { ascending: true })
          .limit(100);
        if (error) throw error;
        const loadedReplies = Array.isArray(data) ? data.filter(isReply) : [];
        if (!Array.isArray(data) || loadedReplies.length !== data.length) {
          throw new Error("The conversation returned invalid data.");
        }
        const repliesWithLinks = await Promise.all(loadedReplies.map(async (reply) => {
          if (!reply.attachment_path) return reply;
          const { data: signed, error: signedError } = await client.storage
            .from(STORAGE_BUCKET)
            .createSignedUrl(reply.attachment_path, 15 * 60);
          if (signedError) throw signedError;
          return { ...reply, attachment_url: signed.signedUrl };
        }));
        if (active) setReplies(repliesWithLinks);
      } catch (cause) {
        if (active) setThreadError(getErrorMessage(cause));
      } finally {
        if (active) setThreadLoading(false);
      }
    }

    void loadReplies();
    return () => { active = false; };
  }, [selectedQuestionId, threadRefreshKey]);

  if (loading) {
    return <p role="status" className="py-12 text-center text-slate-600">Loading your account...</p>;
  }
  if (!session) return <Navigate to="/login" replace />;

  const selectedQuestion = questions.find((item) => item.id === selectedQuestionId) ?? null;

  function validateFile(file: File | null) {
    if (!file) return "";
    if (!ALLOWED_FILE_TYPES.includes(file.type)) return "Choose a PDF, JPG, or PNG file.";
    if (file.size > MAX_FILE_BYTES) return "Attachments must be 20 MB or smaller.";
    return "";
  }

  async function uploadAndReply(questionId: string, text: string, file: File | null) {
    if (!supabase || !userId) throw new Error("Your account is unavailable.");
    const fileError = validateFile(file);
    if (fileError) throw new Error(fileError);

    let attachmentPath: string | null = null;
    if (file) {
      attachmentPath = `${questionId}/${userId}/${crypto.randomUUID()}-${safeAttachmentName(file.name)}`;
      const { error } = await supabase.storage.from(STORAGE_BUCKET).upload(attachmentPath, file, {
        contentType: file.type,
        upsert: false,
      });
      if (error) throw error;
    }

    try {
      const { error } = await supabase.from("academic_replies").insert({
        question_id: questionId,
        sender_id: userId,
        body: text.trim() || "Attachment added.",
        attachment_path: attachmentPath,
      });
      if (error) throw error;
    } catch (cause) {
      if (attachmentPath) {
        const { error: cleanupError } = await supabase.storage.from(STORAGE_BUCKET).remove([attachmentPath]);
        if (cleanupError) {
          throw new Error(`${getErrorMessage(cause)} The uploaded attachment could not be removed: ${cleanupError.message}`);
        }
      }
      throw cause;
    }
  }

  async function submitQuestion(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setActionError("");
    setNotice("");
    if (!supabase || !userId) {
      setActionError("Your account is unavailable.");
      return;
    }
    const fileError = validateFile(questionFile);
    if (fileError) {
      setActionError(fileError);
      return;
    }

    setSavingQuestion(true);
    try {
      const { data, error } = await supabase.from("academic_questions").insert({
        learner_id: userId,
        subject_slug: subject,
        topic: topic.trim(),
        question: questionText.trim(),
      }).select(QUESTION_COLUMNS).single();
      if (error) throw error;
      if (!isQuestion(data)) throw new Error("The submitted question returned invalid data.");

      if (questionFile) {
        try {
          await uploadAndReply(data.id, "", questionFile);
        } catch (cause) {
          setNotice(`Your question was submitted, but its attachment could not be added: ${getErrorMessage(cause)}`);
        }
      } else {
        setNotice("Your question was submitted.");
      }

      setTopic("");
      setQuestionText("");
      setQuestionFile(null);
      setSelectedQuestionId(data.id);
      setRefreshKey((current) => current + 1);
      setThreadRefreshKey((current) => current + 1);
    } catch (cause) {
      setActionError(`Your question could not be submitted: ${getErrorMessage(cause)}`);
    } finally {
      setSavingQuestion(false);
    }
  }

  async function submitReply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setActionError("");
    setNotice("");
    if (!selectedQuestion) {
      setActionError("Choose a question before replying.");
      return;
    }
    const fileError = validateFile(replyFile);
    if (fileError) {
      setActionError(fileError);
      return;
    }
    if (!replyText.trim() && !replyFile) {
      setActionError("Write a reply or choose an attachment.");
      return;
    }

    setSendingReply(true);
    try {
      await uploadAndReply(selectedQuestion.id, replyText, replyFile);
      setReplyText("");
      setReplyFile(null);
      setNotice("Your reply was sent.");
      setThreadRefreshKey((current) => current + 1);
      setRefreshKey((current) => current + 1);
    } catch (cause) {
      setActionError(`Your reply could not be sent: ${getErrorMessage(cause)}`);
    } finally {
      setSendingReply(false);
    }
  }

  async function assignTutor(tutorId: string) {
    if (!supabase || !selectedQuestion) return;
    setAssigning(true);
    setActionError("");
    setNotice("");
    try {
      const { error } = await supabase.from("academic_questions")
        .update({
          assigned_tutor_id: tutorId || null,
          status: tutorId ? "assigned" : "open",
        })
        .eq("id", selectedQuestion.id);
      if (error) throw error;
      setNotice(tutorId ? "Tutor assignment updated." : "Question returned to the unassigned queue.");
      setRefreshKey((current) => current + 1);
    } catch (cause) {
      setActionError(`Tutor assignment could not be updated: ${getErrorMessage(cause)}`);
    } finally {
      setAssigning(false);
    }
  }

  const heading = role === "admin" ? "Tutor support inbox" : role === "tutor" ? "Learner questions" : "Ask a tutor";

  return (
    <div className="space-y-7">
      <header className="rounded-2xl bg-ink px-6 py-8 text-white sm:px-8">
        <p className="text-sm font-bold uppercase tracking-[0.16em] text-teal-200">Academic support</p>
        <h1 className="mt-2 text-3xl font-extrabold sm:text-4xl">{heading}</h1>
        <p className="mt-3 max-w-2xl text-slate-200">
          Ask questions and continue the conversation securely. Only you, your assigned tutor, and administrators can access a thread.
        </p>
      </header>

      {loadError && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{loadError}</p>}
      {notice && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900">{notice}</p>}
      {actionError && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{actionError}</p>}

      {pageLoading ? (
        <p role="status" className="py-8 text-center text-slate-600">Loading academic support...</p>
      ) : role === "student" ? (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-7">
          <h2 className="text-2xl font-extrabold">Start a conversation</h2>
          <p className="mt-2 text-sm text-slate-600">Share the topic and where you are stuck. You can attach one PDF or image up to 20 MB.</p>
          <form onSubmit={submitQuestion} className="mt-5 grid gap-4 sm:grid-cols-2">
            <label className="text-sm font-semibold">
              Subject
              <select value={subject} onChange={(event) => {
                if (event.target.value === "mathematics" || event.target.value === "life-sciences") setSubject(event.target.value);
              }} className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 font-normal">
                <option value="mathematics">Mathematics</option>
                <option value="life-sciences">Life Sciences</option>
              </select>
            </label>
            <label className="text-sm font-semibold">
              Topic
              <input required maxLength={120} value={topic} onChange={(event) => setTopic(event.target.value)}
                className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 font-normal" />
            </label>
            <label className="text-sm font-semibold sm:col-span-2">
              What would you like help with?
              <textarea required maxLength={5000} rows={5} value={questionText}
                onChange={(event) => setQuestionText(event.target.value)}
                className="mt-1 block w-full resize-y rounded-lg border border-slate-300 bg-white px-3 py-2.5 font-normal" />
            </label>
            <label className="text-sm font-semibold sm:col-span-2">
              Optional attachment
              <input type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                onChange={(event) => setQuestionFile(event.target.files?.[0] ?? null)}
                className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 font-normal" />
            </label>
            <button type="submit" disabled={savingQuestion}
              className="w-fit rounded-lg bg-ink px-5 py-3 font-semibold text-white hover:bg-slate-800 disabled:cursor-wait disabled:opacity-60">
              {savingQuestion ? "Submitting..." : "Submit question"}
            </button>
          </form>
        </section>
      ) : role === "tutor" ? (
        <p className="rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-900">
          You can view and reply to questions assigned to your tutor account. New tutor accounts must be assigned by an administrator.
        </p>
      ) : role === "admin" && tutors.length === 0 ? (
        <p className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
          No tutor accounts are available yet. An administrator must grant the tutor role to verified accounts in Supabase before assigning questions.
        </p>
      ) : null}

      {role && (
        <div className="grid gap-6 lg:grid-cols-[minmax(16rem,0.8fr)_minmax(0,1.4fr)]">
          <section aria-labelledby="questions-heading" className="rounded-2xl border border-slate-200 bg-white p-5">
            <h2 id="questions-heading" className="text-xl font-extrabold">
              {role === "admin" ? "All questions" : "Your conversations"}
            </h2>
            {questions.length === 0 ? (
              <p className="mt-4 rounded-xl border border-dashed border-slate-300 p-4 text-sm text-slate-600">
                {role === "student" ? "Your submitted questions will appear here." : "There are no questions in your queue yet."}
              </p>
            ) : (
              <ul className="mt-4 space-y-2">
                {questions.map((item) => (
                  <li key={item.id}>
                    <button type="button" onClick={() => setSelectedQuestionId(item.id)}
                      aria-current={item.id === selectedQuestionId ? "true" : undefined}
                      className={`w-full rounded-xl border p-4 text-left ${item.id === selectedQuestionId ? "border-teal bg-teal-50" : "border-slate-200 hover:bg-slate-50"}`}>
                      <span className="block font-bold">{item.topic}</span>
                      <span className="mt-1 block text-sm text-slate-600">
                        {item.subject_slug === "life-sciences" ? "Life Sciences" : "Mathematics"} · {item.status}
                      </span>
                      <span className="mt-2 block line-clamp-2 text-sm text-slate-700">{item.question}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section aria-labelledby="thread-heading" className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-7">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-sm font-bold uppercase tracking-wide text-teal">Conversation</p>
                <h2 id="thread-heading" className="mt-1 text-2xl font-extrabold">
                  {selectedQuestion?.topic ?? "Select a question"}
                </h2>
              </div>
              {role === "admin" && selectedQuestion && (
                <label className="text-sm font-semibold">
                  Assigned tutor
                  <select value={selectedQuestion.assigned_tutor_id ?? ""} disabled={assigning}
                    onChange={(event) => void assignTutor(event.target.value)}
                    className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-normal disabled:opacity-60">
                    <option value="">Unassigned</option>
                    {tutors.map((tutor) => <option key={tutor.id} value={tutor.id}>{tutor.display_name}</option>)}
                  </select>
                </label>
              )}
            </div>

            {threadError && <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-800">{threadError}</p>}
            {threadLoading ? (
              <p role="status" className="mt-5 text-sm text-slate-600">Loading conversation...</p>
            ) : selectedQuestion ? (
              <>
                <article className="mt-5 rounded-xl bg-slate-50 p-4">
                  <p className="text-xs font-bold uppercase text-slate-500">Original question</p>
                  <p className="mt-2 whitespace-pre-wrap text-sm text-slate-800">{selectedQuestion.question}</p>
                </article>
                <ol className="mt-4 max-h-[28rem] space-y-3 overflow-y-auto" aria-label="Replies">
                  {replies.map((reply) => (
                    <li key={reply.id} className={`rounded-xl p-4 ${reply.sender_id === userId ? "ml-4 bg-teal-50" : "mr-4 bg-slate-100"}`}>
                      <p className="text-xs font-bold text-slate-500">
                        {reply.sender_id === userId ? "You" : role === "student" ? "Tutor / support team" : "Learner / support team"}
                        {" · "}
                        {new Intl.DateTimeFormat("en-ZA", { dateStyle: "medium", timeStyle: "short" }).format(new Date(reply.created_at))}
                      </p>
                      <p className="mt-2 whitespace-pre-wrap text-sm">{reply.body}</p>
                      {reply.attachment_path && (reply.attachment_url ? (
                        <a className="mt-2 inline-flex font-semibold text-teal underline" href={reply.attachment_url}
                          target="_blank" rel="noreferrer">Open private attachment</a>
                      ) : (
                        <p role="alert" className="mt-2 text-sm text-red-700">This attachment could not be opened.</p>
                      ))}
                    </li>
                  ))}
                </ol>
                {selectedQuestion.status === "closed" ? (
                  <p className="mt-5 rounded-lg bg-slate-100 p-3 text-sm text-slate-700">This conversation is closed.</p>
                ) : (
                  <form onSubmit={submitReply} className="mt-5 space-y-3">
                    <label className="block text-sm font-semibold">
                      Reply
                      <textarea maxLength={5000} rows={3} value={replyText}
                        onChange={(event) => setReplyText(event.target.value)}
                        className="mt-1 block w-full resize-y rounded-lg border border-slate-300 bg-white px-3 py-2.5 font-normal" />
                    </label>
                    <label className="block text-sm font-semibold">
                      Optional attachment
                      <input type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                        onChange={(event) => setReplyFile(event.target.files?.[0] ?? null)}
                        className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-normal" />
                    </label>
                    <button type="submit" disabled={sendingReply}
                      className="rounded-lg bg-ink px-5 py-3 font-semibold text-white hover:bg-slate-800 disabled:cursor-wait disabled:opacity-60">
                      {sendingReply ? "Sending..." : "Send reply"}
                    </button>
                  </form>
                )}
              </>
            ) : (
              <p className="mt-5 text-sm text-slate-600">Choose a conversation to view its messages.</p>
            )}
          </section>
        </div>
      )}

      <p className="text-sm text-slate-500">
        Attachments are stored in a private bucket and shared only with conversation participants.{" "}
        <Link to="/contact" className="font-semibold text-teal underline">Contact Lumo Learn</Link> for account or platform help.
      </p>
    </div>
  );
}
