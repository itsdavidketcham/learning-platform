import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../auth/AuthProvider";
import Crumbs from "../components/Crumbs";
import { GRADES, SUBJECTS, type GradeNumber } from "../data/curriculum";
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
const MAX_FILE_SIZE = 20 * 1024 * 1024;
const SESSIONS = ["March", "May/June", "August/September", "November", "Supplementary", "Other"];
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

function getErrorMessage(cause: unknown) {
  return cause instanceof Error ? cause.message : "An unexpected error occurred.";
}

export default function PastPapers() {
  const { session } = useAuth();
  const [papers, setPapers] = useState<PastPaper[]>([]);
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [userRole, setUserRole] = useState<UserRole | null>(null);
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
  const fileInput = useRef<HTMLInputElement>(null);

  const userId = session?.user.id;

  useEffect(() => {
    let active = true;
    if (!userId) {
      setUserRole(null);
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
          if (isRole(roleValue)) setUserRole(roleValue);
          else {
            setUserRole(null);
            setRoleError("Your account role could not be verified.");
          }
        }
      } catch (cause) {
        if (!active) return;
        setUserRole(null);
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
      setListError("Supabase is not configured, so the past-paper library cannot load.");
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
          setListError(error.message);
          setPapers([]);
        } else if (!data) {
          setPapers([]);
        } else {
          const validPapers = data.filter(isPastPaper);
          if (validPapers.length !== data.length) {
            setListError("Some past-paper records are incomplete. Ask an administrator to review them.");
            setPapers(validPapers);
          } else {
            setPapers(validPapers);
          }
        }
      } catch (cause) {
        if (!active) return;
        setListError(getErrorMessage(cause));
        setPapers([]);
      } finally {
        if (active) setListLoading(false);
      }
    }
    void loadPapers();
    return () => { active = false; };
  }, [refreshKey]);

  const years = useMemo(
    () => [...new Set(papers.map((paper) => paper.year))].sort((a, b) => b - a),
    [papers],
  );
  const sessions = useMemo(
    () => SESSIONS.filter((item) => papers.some((paper) => paper.session === item)),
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

  async function uploadPaper(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setUploadError("");
    setUploadMessage("");
    if (!supabase || !session) {
      setUploadError("Sign in with an administrator account before uploading.");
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

    const safeFileName = selectedFile.name
      .normalize("NFKC")
      .replace(/[^a-zA-Z0-9._-]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(-120) || "past-paper.pdf";
    const storagePath = `${session.user.id}/${crypto.randomUUID()}-${safeFileName}`;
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

  return (
    <>
      <Crumbs items={[{ label: "Home", to: "/" }, { label: "Past papers" }]} />
      <header className="rounded-2xl bg-ink px-6 py-8 text-white sm:px-8">
        <p className="text-sm font-bold uppercase tracking-[0.16em] text-teal-200">Practice makes progress</p>
        <h1 className="mt-2 text-3xl font-extrabold sm:text-4xl">Past paper centre</h1>
        <p className="mt-3 max-w-2xl text-slate-200">
          Find question papers and marking guidelines by subject, grade, exam session, and year.
        </p>
      </header>

      {session && roleLoading && <p role="status" className="mt-5 text-sm text-slate-600">Checking upload access...</p>}
      {roleError && <p role="alert" className="mt-5 rounded-lg bg-red-50 p-3 text-sm text-red-800">Upload access could not be checked: {roleError}</p>}
      {session && !roleLoading && !roleError && userRole !== "admin" && (
        <p className="mt-5 rounded-lg border border-slate-200 bg-white p-4 text-sm text-slate-700">
          Uploads are available to administrators only. Contact the site administrator if you need upload access.
        </p>
      )}
      {!session && (
        <p className="mt-5 rounded-lg border border-slate-200 bg-white p-4 text-sm text-slate-700">
          Have administrator access? <Link to="/login" className="font-semibold text-teal underline">Sign in to upload a paper.</Link>
        </p>
      )}

      {userRole === "admin" && (
        <section aria-labelledby="upload-heading" className="mt-6 rounded-2xl border border-teal-200 bg-teal-50/60 p-5 sm:p-6">
          <div className="max-w-3xl">
            <p className="text-sm font-bold uppercase tracking-wide text-teal">Administrator tools</p>
            <h2 id="upload-heading" className="mt-1 text-2xl font-extrabold">Upload a past paper</h2>
            <p className="mt-2 text-sm text-slate-700">
              Choose a PDF up to 20 MB and enter its exam details. Uploading publishes it for visitors to download.
              For EC Exams ZIP downloads, extract the PDF first.
            </p>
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
                {SUBJECTS.map((subject) => <option key={subject.slug} value={subject.slug}>{subject.name}</option>)}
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
                  {publicUrl && <a href={publicUrl} target="_blank" rel="noreferrer" className="font-semibold text-teal underline">Download PDF</a>}
                  {paper.source_url && <a href={paper.source_url} target="_blank" rel="noreferrer" className="text-sm font-medium text-slate-600 underline">Source</a>}
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </>
  );
}
