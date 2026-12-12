import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../auth/AuthProvider";
import Crumbs from "../components/Crumbs";
import ExternalPastPaperArchive from "../components/ExternalPastPaperArchive";
import { GRADES, SUBJECTS, type GradeNumber } from "../data/curriculum";
import { EXTERNAL_PAST_PAPER_SOURCES } from "../data/externalPastPaperSources";
import { supabase } from "../lib/supabase";

type UserRole = "student" | "tutor" | "admin";
type PaperType = "question-paper" | "memorandum";

interface PastPaper {
  id: string;
  title: string;
  subject_slug: string;
  grade: GradeNumber;
  year: number;
  session: string;
  paper_number: string | null;
  paper_type: PaperType;
  storage_path: string;
  source_url: string | null;
}

const BUCKET = "past-papers";
const OFFLINE_PAPERS_CACHE = "lumo-offline-papers-v1";
const PAPER_LIST_CACHE_KEY = "lumo.pastPapers.v1";
const MAX_OFFLINE_PAPERS = 5;
const MAX_FILE_SIZE = 20 * 1024 * 1024;
const SESSIONS = ["March", "May/June", "June", "August/September", "November", "Supplementary", "Other"];
const PAPER_TYPES: { value: PaperType; label: string }[] = [
  { value: "question-paper", label: "Question paper" },
  { value: "memorandum", label: "Memorandum / marking guideline" },
];

function isRole(value: unknown): value is UserRole {
  return value === "student" || value === "tutor" || value === "admin";
}

function isPastPaper(value: unknown): value is PastPaper {
  if (!value || typeof value !== "object") return false;
  const paper = value as Record<string, unknown>;
  return (
    typeof paper.id === "string" &&
    typeof paper.title === "string" &&
    typeof paper.subject_slug === "string" &&
    SUBJECTS.some((subject) => subject.slug === paper.subject_slug) &&
    typeof paper.grade === "number" &&
    GRADES.some((grade) => grade === paper.grade) &&
    typeof paper.year === "number" &&
    Number.isInteger(paper.year) &&
    typeof paper.session === "string" &&
    (paper.paper_number === null || typeof paper.paper_number === "string") &&
    (paper.paper_type === "question-paper" || paper.paper_type === "memorandum") &&
    typeof paper.storage_path === "string" &&
    (paper.source_url === null || typeof paper.source_url === "string")
  );
}

function isExcludedAfrikaansQuestionPaper(paper: Pick<PastPaper, "title" | "paper_type">) {
  return paper.paper_type === "question-paper" && /\bafrikaans\b/i.test(paper.title);
}

function getErrorMessage(cause: unknown) {
  return cause instanceof Error ? cause.message : "An unexpected error occurred.";
}

function readCachedPapers() {
  const raw = window.localStorage.getItem(PAPER_LIST_CACHE_KEY);
  if (!raw) return null;
  const parsed: unknown = JSON.parse(raw);
  if (!Array.isArray(parsed) || !parsed.every(isPastPaper)) {
    throw new Error("The locally saved past-paper list is invalid.");
  }
  return parsed.filter((paper) => !isExcludedAfrikaansQuestionPaper(paper));
}

export default function PastPapers() {
  const { session } = useAuth();
  const [papers, setPapers] = useState<PastPaper[]>([]);
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [userRole, setUserRole] = useState<UserRole | null>(null);
  const [tutorUploadSubjects, setTutorUploadSubjects] = useState<string[]>([]);
  const [roleLoading, setRoleLoading] = useState(Boolean(session));
  const [roleError, setRoleError] = useState("");
  const [search, setSearch] = useState("");
  const [subjectFilter, setSubjectFilter] = useState("all");
  const [gradeFilter, setGradeFilter] = useState("all");
  const [yearFilter, setYearFilter] = useState("all");
  const [sessionFilter, setSessionFilter] = useState("all");
  const [paperTypeFilter, setPaperTypeFilter] = useState("all");
  const [title, setTitle] = useState("");
  const [subjectSlug, setSubjectSlug] = useState(SUBJECTS[0]?.slug ?? "");
  const [grade, setGrade] = useState<GradeNumber>(10);
  const [year, setYear] = useState(new Date().getFullYear());
  const [sessionName, setSessionName] = useState("November");
  const [paperNumber, setPaperNumber] = useState("");
  const [paperType, setPaperType] = useState<PaperType>("question-paper");
  const [sourceUrl, setSourceUrl] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [uploadMessage, setUploadMessage] = useState("");
  const [cleaningAfrikaans, setCleaningAfrikaans] = useState(false);
  const [cleanupError, setCleanupError] = useState("");
  const [cleanupMessage, setCleanupMessage] = useState("");
  const [offlinePaperUrls, setOfflinePaperUrls] = useState<Set<string>>(() => new Set());
  const [offlineSavingId, setOfflineSavingId] = useState("");
  const [offlinePaperMessage, setOfflinePaperMessage] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);

  const userId = session?.user.id;

  useEffect(() => {
    if (!("caches" in window)) {
      setOfflinePaperMessage("Offline paper saving is not supported by this browser.");
      return;
    }

    let active = true;
    window.caches.open(OFFLINE_PAPERS_CACHE)
      .then((cache) => cache.keys())
      .then((requests) => {
        if (active) setOfflinePaperUrls(new Set(requests.map((request) => request.url)));
      })
      .catch((cause: unknown) => {
        if (active) setOfflinePaperMessage(`Saved offline papers could not be loaded: ${getErrorMessage(cause)}`);
      });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    if (!userId) {
      setUserRole(null);
      setTutorUploadSubjects([]);
      setRoleError("");
      setRoleLoading(false);
      return () => { active = false; };
    }
    if (!supabase) {
      setRoleError("Supabase is not configured, so upload permissions cannot be checked.");
      setRoleLoading(false);
      return () => { active = false; };
    }

    const client = supabase;
    setRoleLoading(true);
    setRoleError("");
    async function loadRole() {
      try {
        const { data, error } = await client
          .from("profiles")
          .select("role")
          .eq("id", userId)
          .single();
        if (!active) return;
        if (error) {
          setRoleError(error.message);
          setUserRole(null);
        } else {
          const roleValue = data && typeof data === "object"
            ? (data as Record<string, unknown>).role
            : null;
          if (isRole(roleValue)) {
            let uploadSubjects: string[] = [];
            if (roleValue === "tutor") {
              const { data: permissionData, error: permissionError } = await client
                .from("tutor_subject_permissions")
                .select("subject_slug")
                .eq("tutor_id", userId)
                .eq("can_manage_content", true);
              if (permissionError) throw permissionError;
              if (!Array.isArray(permissionData) || permissionData.some((row) =>
                !row || typeof row !== "object" || typeof row.subject_slug !== "string" ||
                !SUBJECTS.some((subject) => subject.slug === row.subject_slug))) {
                throw new Error("Your content-management permissions returned invalid data.");
              }
              uploadSubjects = permissionData.map((row) => row.subject_slug);
            }
            if (!active) return;
            setUserRole(roleValue);
            setTutorUploadSubjects(uploadSubjects);
          }
          else {
            setUserRole(null);
            setRoleError("Your account role could not be verified.");
          }
        }
      } catch (cause) {
        if (!active) return;
        setUserRole(null);
        setTutorUploadSubjects([]);
        setRoleError(getErrorMessage(cause));
      } finally {
        if (active) setRoleLoading(false);
      }
    }
    void loadRole();
    return () => { active = false; };
  }, [userId]);

  useEffect(() => {
    let active = true;
    if (!supabase) {
      try {
        const cached = readCachedPapers();
        if (cached) {
          setPapers(cached);
          setOfflinePaperMessage("Showing the past-paper list saved on this device.");
        } else {
          setListError("Supabase is not configured, so the past-paper library cannot load.");
        }
      } catch (cause) {
        setListError(`Supabase is not configured and the saved paper list could not be read: ${getErrorMessage(cause)}`);
      }
      setListLoading(false);
      return () => { active = false; };
    }

    const client = supabase;
    setListLoading(true);
    setListError("");
    async function loadPapers() {
      try {
        const { data, error } = await client
          .from("past_papers")
          .select("id, title, subject_slug, grade, year, session, paper_number, paper_type, storage_path, source_url")
          .order("year", { ascending: false })
          .order("subject_slug", { ascending: true });
        if (!active) return;
        if (error) {
          const cached = readCachedPapers();
          if (cached) {
            setPapers(cached);
            setOfflinePaperMessage("Showing a saved past-paper list because the library could not be reached. It may be out of date.");
          } else {
            setListError(error.message);
            setPapers([]);
          }
        } else if (!data) {
          setPapers([]);
        } else {
          const validPapers = data.filter(isPastPaper);
          const visiblePapers = validPapers.filter((paper) => !isExcludedAfrikaansQuestionPaper(paper));
          try {
            window.localStorage.setItem(PAPER_LIST_CACHE_KEY, JSON.stringify(visiblePapers));
          } catch (cause) {
            setOfflinePaperMessage(`Paper details loaded, but could not be saved for offline use: ${getErrorMessage(cause)}`);
          }
          if (validPapers.length !== data.length) {
            setListError("Some past-paper records are incomplete. Ask an administrator to review them.");
            setPapers(visiblePapers);
          } else {
            setPapers(visiblePapers);
          }
        }
      } catch (cause) {
        if (!active) return;
        try {
          const cached = readCachedPapers();
          if (cached) {
            setPapers(cached);
            setOfflinePaperMessage("Showing a saved past-paper list because the library could not be reached. It may be out of date.");
          } else {
            setListError(getErrorMessage(cause));
            setPapers([]);
          }
        } catch (cacheCause) {
          setListError(`${getErrorMessage(cause)} The saved paper list could not be read: ${getErrorMessage(cacheCause)}`);
          setPapers([]);
        }
      } finally {
        if (active) setListLoading(false);
      }
    }
    void loadPapers();
    return () => { active = false; };
  }, [refreshKey]);

  const years = useMemo(
    () => [...new Set([
      ...papers.map((paper) => paper.year),
      ...EXTERNAL_PAST_PAPER_SOURCES.map((source) => source.year),
    ])].sort((a, b) => b - a),
    [papers],
  );
  const sessions = useMemo(
    () => SESSIONS.filter((item) =>
      papers.some((paper) => paper.session === item) ||
      EXTERNAL_PAST_PAPER_SOURCES.some((source) => source.session === item),
    ),
    [papers],
  );
  const filteredPapers = useMemo(() => {
    const query = search.trim().toLowerCase();
    return papers.filter((paper) => {
      const subject = SUBJECTS.find((item) => item.slug === paper.subject_slug);
      const matchesSearch = !query || [
        paper.title,
        subject?.name ?? paper.subject_slug,
        paper.session,
        paper.paper_number ?? "",
        String(paper.year),
      ].some((value) => value.toLowerCase().includes(query));
      return (
        matchesSearch &&
        (subjectFilter === "all" || paper.subject_slug === subjectFilter) &&
        (gradeFilter === "all" || paper.grade === Number(gradeFilter)) &&
        (yearFilter === "all" || paper.year === Number(yearFilter)) &&
        (sessionFilter === "all" || paper.session === sessionFilter) &&
        (paperTypeFilter === "all" || paper.paper_type === paperTypeFilter)
      );
    });
  }, [gradeFilter, paperTypeFilter, papers, search, sessionFilter, subjectFilter, yearFilter]);
  const uploadSubjects = useMemo(
    () => userRole === "admin" ? SUBJECTS : SUBJECTS.filter((subject) => tutorUploadSubjects.includes(subject.slug)),
    [tutorUploadSubjects, userRole],
  );

  useEffect(() => {
    if (uploadSubjects.length > 0 && !uploadSubjects.some((subject) => subject.slug === subjectSlug)) {
      setSubjectSlug(uploadSubjects[0].slug);
    }
  }, [subjectSlug, uploadSubjects]);

  async function savePaperOffline(paperId: string, url: string) {
    setOfflineSavingId(paperId);
    setOfflinePaperMessage("");
    try {
      const cache = await window.caches.open(OFFLINE_PAPERS_CACHE);
      const existing = await cache.match(url);
      if (existing) {
        await cache.delete(url);
        setOfflinePaperUrls((current) => {
          const next = new Set(current);
          next.delete(url);
          return next;
        });
        setOfflinePaperMessage("This paper was removed from offline storage.");
        return;
      }

      const savedRequests = await cache.keys();
      if (savedRequests.length >= MAX_OFFLINE_PAPERS) {
        throw new Error(`You can save up to ${MAX_OFFLINE_PAPERS} papers on this device. Remove one before saving another.`);
      }

      const response = await fetch(url);
      if (!response.ok) throw new Error(`The PDF download failed with status ${response.status}.`);
      if (!response.headers.get("content-type")?.toLowerCase().includes("application/pdf")) {
        throw new Error("The selected file is not a PDF.");
      }
      await cache.put(url, response);
      setOfflinePaperUrls((current) => new Set(current).add(url));
      setOfflinePaperMessage("Paper saved for offline access on this device.");
    } catch (cause) {
      setOfflinePaperMessage(`Paper could not be saved offline: ${getErrorMessage(cause)}`);
    } finally {
      setOfflineSavingId("");
    }
  }

  async function openPaper(url: string) {
    const pdfWindow = window.open("about:blank", "_blank");
    if (!pdfWindow) {
      setOfflinePaperMessage("Allow pop-ups to open the PDF in a new tab.");
      return;
    }
    pdfWindow.opener = null;
    try {
      const cachedResponse = "caches" in window
        ? await (await window.caches.open(OFFLINE_PAPERS_CACHE)).match(url)
        : undefined;
      const response = cachedResponse ?? await fetch(url);
      if (!response.ok) throw new Error(`The PDF could not be opened (status ${response.status}).`);
      if (!response.headers.get("content-type")?.toLowerCase().includes("application/pdf")) {
        throw new Error("The selected file is not a PDF.");
      }
      const objectUrl = URL.createObjectURL(await response.blob());
      pdfWindow.location.replace(objectUrl);
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 5 * 60 * 1000);
    } catch (cause) {
      pdfWindow.close();
      setOfflinePaperMessage(`The PDF could not be opened: ${getErrorMessage(cause)}`);
    }
  }

  async function uploadPaper(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setUploadError("");
    setUploadMessage("");
    if (!supabase || !session ||
      (userRole !== "admin" && !(userRole === "tutor" && tutorUploadSubjects.includes(subjectSlug)))) {
      setUploadError("Your account does not have permission to upload papers for this subject.");
      return;
    }

    if (!selectedFile) {
      setUploadError("Choose a PDF file to upload.");
      return;
    }
    if (!selectedFile.name.toLowerCase().endsWith(".pdf") ||
      (selectedFile.type !== "" && selectedFile.type !== "application/pdf")) {
      setUploadError("Only PDF files are accepted.");
      return;
    }
    if (selectedFile.size > MAX_FILE_SIZE) {
      setUploadError("The PDF must be 20 MB or smaller.");
      return;
    }
    if (!SUBJECTS.some((subject) => subject.slug === subjectSlug)) {
      setUploadError("Choose a supported subject.");
      return;
    }
    if (!GRADES.some((supportedGrade) => supportedGrade === grade)) {
      setUploadError("Choose a supported grade.");
      return;
    }
    if (isExcludedAfrikaansQuestionPaper({ title: title.trim(), paper_type: paperType })) {
      setUploadError("Afrikaans question papers are excluded from the library. Memoranda remain available.");
      return;
    }

    const safeFileName = selectedFile.name
      .normalize("NFKC")
      .replace(/[^a-zA-Z0-9._-]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(-120) || "past-paper.pdf";
    const storagePath = `${session.user.id}/${subjectSlug}/${crypto.randomUUID()}-${safeFileName}`;
    const client = supabase;
    let objectUploaded = false;
    setUploading(true);

    try {
      const { error: storageError } = await client.storage
        .from(BUCKET)
        .upload(storagePath, selectedFile, {
          cacheControl: "3600",
          contentType: "application/pdf",
          upsert: false,
        });
      if (storageError) {
        setUploadError(storageError.message);
        return;
      }
      objectUploaded = true;

      const { error: metadataError } = await client.from("past_papers").insert({
        title: title.trim(),
        subject_slug: subjectSlug,
        grade,
        year,
        session: sessionName,
        paper_number: paperNumber.trim() || null,
        paper_type: paperType,
        storage_path: storagePath,
        source_url: sourceUrl.trim() || null,
        uploaded_by: session.user.id,
      });
      if (metadataError) {
        let cleanupMessage = "";
        try {
          const { error: cleanupError } = await client.storage.from(BUCKET).remove([storagePath]);
          if (cleanupError) cleanupMessage = ` The uploaded file could not be removed: ${cleanupError.message}`;
        } catch (cause) {
          cleanupMessage = ` The uploaded file could not be removed: ${getErrorMessage(cause)}`;
        }
        objectUploaded = false;
        setUploadError(`Paper details could not be saved: ${metadataError.message}.${cleanupMessage}`);
        return;
      }

      objectUploaded = false;
      setUploadMessage("Paper uploaded and published to the library.");
      setTitle("");
      setPaperNumber("");
      setSourceUrl("");
      setSelectedFile(null);
      if (fileInput.current) fileInput.current.value = "";
      setRefreshKey((current) => current + 1);
    } catch (cause) {
      let message = getErrorMessage(cause);
      if (objectUploaded) {
        try {
          const { error: cleanupError } = await client.storage.from(BUCKET).remove([storagePath]);
          if (cleanupError) message += ` The uploaded file could not be removed: ${cleanupError.message}`;
        } catch (cleanupCause) {
          message += ` The uploaded file could not be removed: ${getErrorMessage(cleanupCause)}`;
        }
      }
      setUploadError(message);
    } finally {
      setUploading(false);
    }
  }

  async function removeAfrikaansQuestionPapers() {
    if (!supabase || userRole !== "admin" || !userId) {
      setCleanupError("Administrator access is required to remove past papers.");
      return;
    }

    setCleanupError("");
    setCleanupMessage("");
    setCleaningAfrikaans(true);
    try {
      const { data, error } = await supabase.from("past_papers")
        .select("id, title, storage_path, paper_type")
        .eq("paper_type", "question-paper");
      if (error) throw error;
      if (!Array.isArray(data) || data.some((row) =>
        !row || typeof row.id !== "string" ||
        typeof row.title !== "string" ||
        typeof row.storage_path !== "string" ||
        row.paper_type !== "question-paper")) {
        throw new Error("The matching past-paper records returned an invalid shape.");
      }
      const targets = data.filter((paper) => isExcludedAfrikaansQuestionPaper(paper));
      if (targets.length === 0) {
        setCleanupMessage(`No Afrikaans question papers matched (${data.length} question papers checked).`);
        return;
      }
      if (targets.some((paper) => !paper.storage_path.startsWith(`${userId}/`))) {
        throw new Error("Some matching PDFs were uploaded by another account. No files or records were removed; use the Supabase Storage dashboard or ask the original uploader to remove them.");
      }
      const confirmed = window.confirm(
        `Permanently remove ${targets.length} Afrikaans question papers and their stored PDFs? This only targets records marked “Question paper” whose title contains “Afrikaans”. Memoranda will not be changed.`,
      );
      if (!confirmed) return;

      const paths = targets.map((paper) => paper.storage_path);
      const { error: storageError } = await supabase.storage.from(BUCKET).remove(paths);
      if (storageError) {
        throw new Error(`The PDF files could not all be removed, so their catalogue records were kept: ${storageError.message}`);
      }
      const { data: removedRows, error: deleteError } = await supabase.from("past_papers")
        .delete()
        .in("id", targets.map((paper) => paper.id))
        .select("id");
      if (deleteError) {
        throw new Error(`PDFs were removed, but their catalogue records could not be deleted: ${deleteError.message}`);
      }
      if (!Array.isArray(removedRows) || removedRows.length !== targets.length) {
        throw new Error(`The PDFs were removed, but only ${removedRows?.length ?? 0} of ${targets.length} catalogue records were deleted.`);
      }
      setCleanupMessage(`Removed ${targets.length} Afrikaans question papers and their PDFs. Memoranda were left untouched.`);
      setRefreshKey((current) => current + 1);
    } catch (cause) {
      setCleanupError(getErrorMessage(cause));
    } finally {
      setCleaningAfrikaans(false);
    }
  }

  return (
    <>
      <Crumbs items={[{ label: "Home", to: "/" }, { label: "Past papers" }]} />
      <header className="rounded-2xl bg-ink px-6 py-8 text-white sm:px-8">
        <p className="text-sm font-bold uppercase tracking-[0.16em] text-teal-200">Practice makes progress</p>
        <h1 className="mt-2 text-3xl font-extrabold sm:text-4xl">Past paper centre</h1>
        <p className="mt-3 max-w-2xl text-slate-200">
          Find question papers and marking guidelines by subject, grade, exam session, and year. Afrikaans question papers are excluded; memoranda are unaffected.
        </p>
      </header>

      {session && roleLoading && <p role="status" className="mt-5 text-sm text-slate-600">Checking upload access...</p>}
      {roleError && <p role="alert" className="mt-5 rounded-lg bg-red-50 p-3 text-sm text-red-800">Upload access could not be checked: {roleError}</p>}
      {session && !roleLoading && !roleError && userRole !== "admin" &&
        !(userRole === "tutor" && tutorUploadSubjects.length > 0) && (
        <p className="mt-5 rounded-lg border border-slate-200 bg-white p-4 text-sm text-slate-700">
          Uploads are available to administrators and tutors who have been assigned content-management permission. Contact an administrator if you need upload access.
        </p>
      )}
      {!session && (
        <p className="mt-5 rounded-lg border border-slate-200 bg-white p-4 text-sm text-slate-700">
          Have administrator access? <Link to="/login" className="font-semibold text-teal underline">Sign in to upload a paper.</Link>
        </p>
      )}

      {(userRole === "admin" || (userRole === "tutor" && tutorUploadSubjects.length > 0)) && (
        <section aria-labelledby="upload-heading" className="mt-6 rounded-2xl border border-teal-200 bg-teal-50/60 p-5 sm:p-6">
          <div className="max-w-3xl">
            <p className="text-sm font-bold uppercase tracking-wide text-teal">{userRole === "admin" ? "Administrator tools" : "Tutor tools"}</p>
            <h2 id="upload-heading" className="mt-1 text-2xl font-extrabold">Upload a past paper</h2>
            <p className="mt-2 text-sm text-slate-700">
              Choose a PDF up to 20 MB and enter its exam details. Uploading publishes it for visitors to download.
              {userRole === "tutor" ? " Only your administrator-assigned subjects are available." : ""}
              For EC Exams ZIP downloads, extract the PDF first.
            </p>
            {userRole === "admin" && (
              <div className="mt-4 rounded-lg border border-amber-300 bg-amber-50 p-4">
                <p className="text-sm text-amber-950">
                  Remove all matching Afrikaans question-paper records and PDFs. Memoranda are not affected.
                </p>
                {cleanupError && <p role="alert" className="mt-2 text-sm text-red-800">{cleanupError}</p>}
                {cleanupMessage && <p role="status" className="mt-2 text-sm text-emerald-900">{cleanupMessage}</p>}
                <button type="button" disabled={cleaningAfrikaans}
                  onClick={() => void removeAfrikaansQuestionPapers()}
                  className="mt-3 rounded-lg border border-amber-500 px-4 py-2 text-sm font-semibold text-amber-950 disabled:opacity-60">
                  {cleaningAfrikaans ? "Removing matching papers..." : "Permanently remove Afrikaans question papers"}
                </button>
              </div>
            )}
          </div>
          <form onSubmit={uploadPaper} className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <label className="lg:col-span-2">
              <span className="mb-1 block text-sm font-semibold">Paper title</span>
              <input required maxLength={180} value={title} onChange={(event) => setTitle(event.target.value)}
                placeholder="e.g. Mathematics Paper 1"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5" />
            </label>
            <label>
              <span className="mb-1 block text-sm font-semibold">Subject</span>
              <select value={subjectSlug} onChange={(event) => setSubjectSlug(event.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5">
                {uploadSubjects.map((subject) => <option key={subject.slug} value={subject.slug}>{subject.name}</option>)}
              </select>
            </label>
            <label>
              <span className="mb-1 block text-sm font-semibold">Grade</span>
              <select value={grade} onChange={(event) => {
                const nextGrade = Number(event.target.value);
                if (GRADES.some((supportedGrade) => supportedGrade === nextGrade)) {
                  setGrade(nextGrade as GradeNumber);
                }
              }} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5">
                {GRADES.map((item) => <option key={item} value={item}>Grade {item}</option>)}
              </select>
            </label>
            <label>
              <span className="mb-1 block text-sm font-semibold">Year</span>
              <input required type="number" min={2000} max={new Date().getFullYear()} value={year}
                onChange={(event) => setYear(Number(event.target.value))}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5" />
            </label>
            <label>
              <span className="mb-1 block text-sm font-semibold">Exam session</span>
              <select value={sessionName} onChange={(event) => setSessionName(event.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5">
                {SESSIONS.map((item) => <option key={item} value={item}>{item}</option>)}
              </select>
            </label>
            <label>
              <span className="mb-1 block text-sm font-semibold">Paper number <span className="font-normal text-slate-500">(optional)</span></span>
              <input maxLength={30} value={paperNumber} onChange={(event) => setPaperNumber(event.target.value)}
                placeholder="Paper 1, Paper 2..."
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5" />
            </label>
            <label>
              <span className="mb-1 block text-sm font-semibold">Document type</span>
              <select value={paperType} onChange={(event) => setPaperType(event.target.value as PaperType)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5">
                {PAPER_TYPES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
              </select>
            </label>
            <label className="lg:col-span-2">
              <span className="mb-1 block text-sm font-semibold">Source page <span className="font-normal text-slate-500">(optional, for attribution)</span></span>
              <input type="url" value={sourceUrl} onChange={(event) => setSourceUrl(event.target.value)}
                placeholder="https://www.ecexams.co.za/..."
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5" />
            </label>
            <label className="sm:col-span-2 lg:col-span-3">
              <span className="mb-1 block text-sm font-semibold">PDF file</span>
              <input
                ref={fileInput}
                required
                type="file"
                accept="application/pdf,.pdf"
                onChange={(event) => setSelectedFile(event.target.files?.[0] ?? null)}
                className="block w-full rounded-lg border border-slate-300 bg-white p-2 text-sm file:mr-3 file:rounded-md file:border-0 file:bg-slate-100 file:px-3 file:py-2 file:font-semibold"
              />
            </label>
            {uploadError && <p role="alert" className="sm:col-span-2 lg:col-span-3 rounded-lg bg-red-50 p-3 text-sm text-red-800">{uploadError}</p>}
            {uploadMessage && <p role="status" className="sm:col-span-2 lg:col-span-3 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900">{uploadMessage}</p>}
            <div className="sm:col-span-2 lg:col-span-3">
              <button type="submit" disabled={uploading}
                className="rounded-lg bg-ink px-5 py-3 font-semibold text-white hover:bg-slate-800 disabled:cursor-wait disabled:opacity-70">
                {uploading ? "Uploading..." : "Upload and publish"}
              </button>
            </div>
          </form>
        </section>
      )}

      <section aria-label="Filter past papers" className="mt-8 rounded-2xl border border-slate-200 bg-white p-5">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-7">
          <label className="lg:col-span-2">
            <span className="mb-1 block text-sm font-semibold">Search papers</span>
            <input value={search} onChange={(event) => setSearch(event.target.value)}
              placeholder="Search title, subject, or year"
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5" />
          </label>
          <label>
            <span className="mb-1 block text-sm font-semibold">Subject</span>
            <select value={subjectFilter} onChange={(event) => setSubjectFilter(event.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5">
              <option value="all">All subjects</option>
              {SUBJECTS.map((subject) => <option key={subject.slug} value={subject.slug}>{subject.name}</option>)}
            </select>
          </label>
          <label>
            <span className="mb-1 block text-sm font-semibold">Grade</span>
            <select value={gradeFilter} onChange={(event) => setGradeFilter(event.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5">
              <option value="all">All grades</option>
              {GRADES.map((item) => <option key={item} value={item}>Grade {item}</option>)}
            </select>
          </label>
          <label>
            <span className="mb-1 block text-sm font-semibold">Year</span>
            <select value={yearFilter} onChange={(event) => setYearFilter(event.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5">
              <option value="all">All years</option>
              {years.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
          </label>
          <label>
            <span className="mb-1 block text-sm font-semibold">Session</span>
            <select value={sessionFilter} onChange={(event) => setSessionFilter(event.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5">
              <option value="all">All sessions</option>
              {sessions.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
          </label>
          <label>
            <span className="mb-1 block text-sm font-semibold">Document type</span>
            <select value={paperTypeFilter} onChange={(event) => setPaperTypeFilter(event.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5">
              <option value="all">Question papers and memos</option>
              {PAPER_TYPES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
            </select>
          </label>
        </div>
      </section>

      <section aria-labelledby="papers-heading" className="mt-8">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 id="papers-heading" className="text-2xl font-extrabold">Available papers</h2>
          {!listLoading && <p className="text-sm text-slate-600">{filteredPapers.length} result{filteredPapers.length === 1 ? "" : "s"}</p>}
        </div>
        {listLoading && <p role="status" className="mt-4 text-slate-600">Loading papers...</p>}
        {listError && (
          <p role="alert" className="mt-4 rounded-lg bg-red-50 p-4 text-sm text-red-800">
            Past papers could not be loaded: {listError}. Apply the past-paper Supabase migration if this library has not been set up yet.
          </p>
        )}
        {offlinePaperMessage && (
          <p role="status" className="mt-4 rounded-lg bg-slate-100 p-3 text-sm text-slate-700">{offlinePaperMessage}</p>
        )}
        <p className="mt-4 text-sm text-slate-600">
          Save up to {MAX_OFFLINE_PAPERS} public PDFs on this device for offline reading. Browser storage limits still apply.
        </p>
        {!listLoading && !listError && filteredPapers.length === 0 && (
          <div className="mt-4 rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center">
            <h3 className="text-lg font-bold">{papers.length ? "No papers match those filters" : "No papers uploaded yet"}</h3>
            <p className="mt-2 text-sm text-slate-600">
              {papers.length ? "Try changing the subject, grade, year, or search text." : "An administrator can add the first paper using the upload form above."}
            </p>
            {papers.length === 0 && (
              <a href="https://www.ecexams.co.za/ExaminationPapers.htm" target="_blank" rel="noreferrer"
                className="mt-3 inline-block font-semibold text-teal underline">
                Browse the EC Exams examination-paper index
              </a>
            )}
          </div>
        )}
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {filteredPapers.map((paper) => {
            const subject = SUBJECTS.find((item) => item.slug === paper.subject_slug);
            const publicUrl = supabase?.storage.from(BUCKET).getPublicUrl(paper.storage_path).data.publicUrl;
            return (
              <article key={paper.id} className="rounded-2xl border border-slate-200 bg-white p-5">
                <div className="flex flex-wrap items-center gap-2 text-xs font-bold uppercase tracking-wide text-teal">
                  <span>{subject?.name ?? paper.subject_slug}</span>
                  <span aria-hidden="true">·</span>
                  <span>Grade {paper.grade}</span>
                  <span aria-hidden="true">·</span>
                  <span>{paper.year}</span>
                </div>
                <h3 className="mt-2 text-lg font-bold">{paper.title}</h3>
                <p className="mt-1 text-sm text-slate-600">
                  {paper.session}{paper.paper_number ? ` · ${paper.paper_number}` : ""} · {paper.paper_type === "question-paper" ? "Question paper" : "Memorandum"}
                </p>
                <div className="mt-4 flex flex-wrap items-center gap-4">
                  {publicUrl && (
                    <a href={publicUrl} target="_blank" rel="noreferrer"
                      onClick={(event) => {
                        event.preventDefault();
                        void openPaper(publicUrl);
                      }}
                      className="font-semibold text-teal underline">
                      Open / download PDF
                    </a>
                  )}
                  {publicUrl && (
                    <button type="button" disabled={offlineSavingId === paper.id}
                      onClick={() => void savePaperOffline(paper.id, publicUrl)}
                      className="font-semibold text-ink underline disabled:cursor-wait disabled:opacity-60">
                      {offlineSavingId === paper.id
                        ? "Saving..."
                        : offlinePaperUrls.has(publicUrl) ? "Remove offline copy" : "Save offline"}
                    </button>
                  )}
                  {paper.source_url && <a href={paper.source_url} target="_blank" rel="noreferrer" className="text-sm font-medium text-slate-600 underline">Source</a>}
                </div>
              </article>
            );
          })}
        </div>
      </section>

      <ExternalPastPaperArchive
        search={search}
        subjectFilter={subjectFilter}
        gradeFilter={gradeFilter}
        yearFilter={yearFilter}
        sessionFilter={sessionFilter}
      />
    </>
  );
}
