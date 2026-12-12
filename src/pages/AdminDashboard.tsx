import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../auth/AuthProvider";
import Avatar from "../components/Avatar";
import QuizManager from "../components/QuizManager";
import { SUBJECTS } from "../data/curriculum";
import { getMessage, isUserRole, type UserRole } from "../lib/profiles";
import { supabase } from "../lib/supabase";

interface ManagedUser {
  user_id: string;
  email: string;
  display_name: string;
  role: UserRole;
  avatar_id: string | null;
  registered_at: string;
}

interface TutorPermission {
  tutor_id: string;
  subject_slug: string;
  can_manage_content: boolean;
  can_create_quizzes: boolean;
  can_view_performance: boolean;
  updated_at: string;
}

interface SupportEnquiry {
  id: string;
  sender_email: string;
  subject: string;
  message: string;
  status: "open" | "resolved";
  created_at: string;
}

function isSupportEnquiry(value: unknown): value is SupportEnquiry {
  if (!value || typeof value !== "object") return false;
  const row = value as Record<string, unknown>;
  return typeof row.id === "string" &&
    typeof row.sender_email === "string" &&
    typeof row.subject === "string" &&
    typeof row.message === "string" &&
    (row.status === "open" || row.status === "resolved") &&
    typeof row.created_at === "string";
}

function isManagedUser(value: unknown): value is ManagedUser {
  if (!value || typeof value !== "object") return false;
  const row = value as Record<string, unknown>;
  return typeof row.user_id === "string" &&
    typeof row.email === "string" &&
    typeof row.display_name === "string" &&
    isUserRole(row.role) &&
    (row.avatar_id === null || typeof row.avatar_id === "string") &&
    typeof row.registered_at === "string";
}

function isTutorPermission(value: unknown): value is TutorPermission {
  if (!value || typeof value !== "object") return false;
  const row = value as Record<string, unknown>;
  return typeof row.tutor_id === "string" &&
    typeof row.subject_slug === "string" &&
    SUBJECTS.some((subject) => subject.slug === row.subject_slug) &&
    typeof row.can_manage_content === "boolean" &&
    typeof row.can_create_quizzes === "boolean" &&
    typeof row.can_view_performance === "boolean" &&
    typeof row.updated_at === "string";
}

export default function AdminDashboard() {
  const { session } = useAuth();
  const userId = session?.user.id;
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [permissions, setPermissions] = useState<TutorPermission[]>([]);
  const [enquiries, setEnquiries] = useState<SupportEnquiry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [permissionError, setPermissionError] = useState("");
  const [statsError, setStatsError] = useState("");
  const [supportError, setSupportError] = useState("");
  const [paperCount, setPaperCount] = useState<number | null>(null);
  const [attemptCount, setAttemptCount] = useState<number | null>(null);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<"all" | UserRole>("all");
  const [busyUserId, setBusyUserId] = useState("");
  const [message, setMessage] = useState("");
  const [tutorId, setTutorId] = useState("");
  const [subjectSlug, setSubjectSlug] = useState(SUBJECTS[0]?.slug ?? "");
  const [canManageContent, setCanManageContent] = useState(false);
  const [canCreateQuizzes, setCanCreateQuizzes] = useState(false);
  const [canViewPerformance, setCanViewPerformance] = useState(false);
  const [savingPermission, setSavingPermission] = useState(false);

  useEffect(() => {
    if (!userId || !supabase) {
      setLoading(false);
      setError("Administrator data is unavailable because Supabase is not configured.");
      return;
    }

    let active = true;
    const client = supabase;
    async function loadAdminData() {
      setLoading(true);
      setError("");
      setPermissionError("");
      setStatsError("");
      setSupportError("");
      try {
        const [usersResult, papersResult, attemptsResult, permissionsResult, enquiriesResult] = await Promise.all([
          client.rpc("admin_list_users"),
          client.from("past_papers").select("id", { count: "exact", head: true }),
          client.from("assessment_attempts").select("id", { count: "exact", head: true }),
          client.from("tutor_subject_permissions")
            .select("tutor_id, subject_slug, can_manage_content, can_create_quizzes, can_view_performance, updated_at")
            .order("updated_at", { ascending: false }),
          client.from("support_enquiries")
            .select("id, sender_email, subject, message, status, created_at")
            .order("created_at", { ascending: false }),
        ]);
        if (usersResult.error) throw usersResult.error;
        const loadedUsers = Array.isArray(usersResult.data) ? usersResult.data.filter(isManagedUser) : [];
        if (!Array.isArray(usersResult.data) || loadedUsers.length !== usersResult.data.length) {
          throw new Error("The administrator user list returned invalid data.");
        }
        const loadedPermissions = Array.isArray(permissionsResult.data)
          ? permissionsResult.data.filter(isTutorPermission)
          : [];
        if (permissionsResult.error) {
          setPermissionError(permissionsResult.error.message);
        } else if (!Array.isArray(permissionsResult.data) || loadedPermissions.length !== permissionsResult.data.length) {
          setPermissionError("Tutor permission data returned an invalid shape.");
        }
        if (papersResult.error) setStatsError(papersResult.error.message);
        if (attemptsResult.error) setStatsError((current) =>
          [current, attemptsResult.error?.message].filter(Boolean).join(" "));
        const loadedEnquiries = Array.isArray(enquiriesResult.data)
          ? enquiriesResult.data.filter(isSupportEnquiry)
          : [];
        if (enquiriesResult.error) {
          setSupportError(enquiriesResult.error.message);
        } else if (!Array.isArray(enquiriesResult.data) || loadedEnquiries.length !== enquiriesResult.data.length) {
          setSupportError("Support enquiry data returned an invalid shape.");
        }
        if (!active) return;
        setUsers(loadedUsers);
        setPermissions(loadedPermissions);
        setEnquiries(loadedEnquiries);
        setPaperCount(papersResult.error ? null : papersResult.count ?? 0);
        setAttemptCount(attemptsResult.error ? null : attemptsResult.count ?? 0);
        setTutorId((current) => current || loadedUsers.find((item) => item.role === "tutor")?.user_id || "");
      } catch (cause) {
        if (active) setError(getMessage(cause));
      } finally {
        if (active) setLoading(false);
      }
    }
    void loadAdminData();
    return () => { active = false; };
  }, [userId]);

  const filteredUsers = useMemo(() => {
    const query = search.trim().toLowerCase();
    return users.filter((user) =>
      (roleFilter === "all" || user.role === roleFilter) &&
      (!query || `${user.display_name} ${user.email}`.toLowerCase().includes(query)));
  }, [roleFilter, search, users]);

  async function changeRole(targetId: string, role: UserRole) {
    if (!supabase) return;
    setBusyUserId(targetId);
    setError("");
    setMessage("");
    try {
      const { error: updateError } = await supabase.rpc("admin_set_user_role", {
        p_user_id: targetId,
        p_role: role,
      });
      if (updateError) throw updateError;
      setUsers((current) => current.map((user) => user.user_id === targetId ? { ...user, role } : user));
      setMessage("The account role was updated.");
    } catch (cause) {
      setError(`The account role could not be updated: ${getMessage(cause)}`);
    } finally {
      setBusyUserId("");
    }
  }

  async function saveTutorPermission(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || !userId || !tutorId) {
      setPermissionError("Select a tutor before saving permissions.");
      return;
    }
    const tutor = users.find((user) => user.user_id === tutorId);
    if (!tutor || tutor.role !== "tutor") {
      setPermissionError("The selected account must have the tutor role.");
      return;
    }
    setSavingPermission(true);
    setPermissionError("");
    setMessage("");
    const permission: TutorPermission = {
      tutor_id: tutorId,
      subject_slug: subjectSlug,
      can_manage_content: canManageContent,
      can_create_quizzes: canCreateQuizzes,
      can_view_performance: canViewPerformance,
      updated_at: new Date().toISOString(),
    };
    try {
      const { error: saveError } = await supabase.from("tutor_subject_permissions")
        .upsert({ ...permission, assigned_by: userId }, { onConflict: "tutor_id,subject_slug" });
      if (saveError) throw saveError;
      setPermissions((current) => [
        permission,
        ...current.filter((item) => item.tutor_id !== tutorId || item.subject_slug !== subjectSlug),
      ]);
      setMessage("Tutor subject permissions were saved.");
    } catch (cause) {
      setPermissionError(`Tutor permissions could not be saved: ${getMessage(cause)}`);
    } finally {
      setSavingPermission(false);
    }
  }

  async function removeTutorPermission(permission: TutorPermission) {
    if (!supabase) return;
    setPermissionError("");
    try {
      const { error: deleteError } = await supabase.from("tutor_subject_permissions")
        .delete()
        .eq("tutor_id", permission.tutor_id)
        .eq("subject_slug", permission.subject_slug);
      if (deleteError) throw deleteError;
      setPermissions((current) => current.filter((item) =>
        item.tutor_id !== permission.tutor_id || item.subject_slug !== permission.subject_slug));
    } catch (cause) {
      setPermissionError(`Tutor assignment could not be removed: ${getMessage(cause)}`);
    }
  }

  async function resolveEnquiry(enquiryId: string) {
    if (!supabase) return;
    setSupportError("");
    try {
      const { data, error: updateError } = await supabase.from("support_enquiries")
        .update({ status: "resolved" })
        .eq("id", enquiryId)
        .select("id, sender_email, subject, message, status, created_at")
        .single();
      if (updateError) throw updateError;
      if (!isSupportEnquiry(data)) throw new Error("The updated enquiry returned an invalid shape.");
      setEnquiries((current) => current.map((item) => item.id === enquiryId ? data : item));
    } catch (cause) {
      setSupportError(`The enquiry could not be marked resolved: ${getMessage(cause)}`);
    }
  }

  const tutorUsers = users.filter((user) => user.role === "tutor");
  const permissionControls: { label: string; checked: boolean; setChecked: (checked: boolean) => void }[] = [
    { label: "Manage authorised learning materials", checked: canManageContent, setChecked: setCanManageContent },
    { label: "Create and manage quizzes", checked: canCreateQuizzes, setChecked: setCanCreateQuizzes },
    { label: "View relevant learner performance", checked: canViewPerformance, setChecked: setCanViewPerformance },
  ];

  return (
    <div className="space-y-7">
      <header className="rounded-3xl bg-ink px-6 py-8 text-white sm:px-8">
        <p className="text-sm font-bold uppercase tracking-[0.16em] text-teal-200">Platform administration</p>
        <h1 className="mt-2 text-3xl font-extrabold sm:text-4xl">Admin Dashboard</h1>
        <p className="mt-3 max-w-2xl text-slate-200">Manage account roles and tutor permissions. Sensitive changes are checked by Supabase, not only by this page.</p>
        <div className="mt-5 flex flex-wrap gap-3">
          <Link to="/past-papers" className="rounded-lg bg-white px-4 py-2.5 font-semibold text-ink">Manage past papers</Link>
          <Link to="/academic-support" className="rounded-lg border border-white/40 px-4 py-2.5 font-semibold text-white">Tutor support inbox</Link>
        </div>
      </header>

      {loading && <p role="status" className="text-slate-600">Loading administrator data...</p>}
      {error && <p role="alert" className="rounded-lg bg-red-50 p-4 text-sm text-red-800">{error}</p>}
      {message && <p role="status" className="rounded-lg bg-emerald-50 p-4 text-sm text-emerald-900">{message}</p>}

      <section aria-label="Platform overview" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        {[
          ["Registered accounts", users.length],
          ["Learners", users.filter((user) => user.role === "student").length],
          ["Tutors", tutorUsers.length],
          ["Subjects", SUBJECTS.length],
          ["Past papers", paperCount === null ? "Unavailable" : paperCount],
          ["Quiz attempts", attemptCount === null ? "Unavailable" : attemptCount],
        ].map(([label, value]) => (
          <article key={label} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-600">{label}</p>
            <p className="mt-2 text-3xl font-extrabold">{value}</p>
          </article>
        ))}
      </section>
      {statsError && <p role="status" className="text-sm text-amber-800">Some overview totals are unavailable: {statsError}</p>}

      <section aria-labelledby="users-heading" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-sm font-bold uppercase tracking-wide text-teal">Accounts</p>
            <h2 id="users-heading" className="mt-1 text-2xl font-extrabold">User Management</h2>
          </div>
          <p className="text-sm text-slate-600">{filteredUsers.length} user{filteredUsers.length === 1 ? "" : "s"}</p>
        </div>
        <div className="mt-5 grid gap-3 sm:grid-cols-[1fr_12rem]">
          <label className="text-sm font-semibold">
            Search users
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Name or email"
              className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 font-normal" />
          </label>
          <label className="text-sm font-semibold">
            Filter by role
            <select value={roleFilter} onChange={(event) => {
              const value = event.target.value;
              if (value === "all" || isUserRole(value)) setRoleFilter(value);
            }} className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 font-normal">
              <option value="all">All roles</option>
              <option value="student">Student</option>
              <option value="tutor">Tutor</option>
              <option value="admin">Administrator</option>
            </select>
          </label>
        </div>
        {filteredUsers.length === 0 && !loading ? (
          <p className="mt-5 rounded-xl border border-dashed border-slate-300 p-5 text-sm text-slate-600">No accounts match this search.</p>
        ) : (
          <ul className="mt-5 divide-y divide-slate-200">
            {filteredUsers.map((user) => (
              <li key={user.user_id} className="flex flex-wrap items-center justify-between gap-3 py-4">
                <div className="flex min-w-0 items-center gap-3">
                  <Avatar avatarId={user.avatar_id} name={user.display_name} size={44} />
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{user.display_name}</p>
                    <p className="truncate text-sm text-slate-600">{user.email}</p>
                    <p className="text-xs text-slate-500">Registered {new Intl.DateTimeFormat("en-ZA", { dateStyle: "medium" }).format(new Date(user.registered_at))}</p>
                  </div>
                </div>
                <label className="text-sm font-semibold">
                  Role
                  <select value={user.role} disabled={busyUserId === user.user_id || user.user_id === userId}
                    onChange={(event) => {
                      if (isUserRole(event.target.value)) void changeRole(user.user_id, event.target.value);
                    }}
                    className="ml-2 rounded-lg border border-slate-300 bg-white px-3 py-2 disabled:opacity-60">
                    <option value="student">Student</option>
                    <option value="tutor">Tutor</option>
                    <option value="admin">Administrator</option>
                  </select>
                </label>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="tutor-management-heading" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
        <p className="text-sm font-bold uppercase tracking-wide text-teal">Tutor access</p>
        <h2 id="tutor-management-heading" className="mt-1 text-2xl font-extrabold">Tutor Management</h2>
        <p className="mt-2 text-sm text-slate-600">Assign tutors to subjects and grant only the permissions they need. Promote an account to Tutor in User Management first.</p>
        {permissionError && <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-800">{permissionError}</p>}
        <form onSubmit={saveTutorPermission} className="mt-5 grid gap-4 sm:grid-cols-2">
          <label className="text-sm font-semibold">
            Tutor
            <select value={tutorId} onChange={(event) => setTutorId(event.target.value)}
              className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 font-normal">
              <option value="">Select a tutor</option>
              {tutorUsers.map((tutor) => <option key={tutor.user_id} value={tutor.user_id}>{tutor.display_name} · {tutor.email}</option>)}
            </select>
          </label>
          <label className="text-sm font-semibold">
            Subject
            <select value={subjectSlug} onChange={(event) => setSubjectSlug(event.target.value)}
              className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 font-normal">
              {SUBJECTS.map((subject) => <option key={subject.slug} value={subject.slug}>{subject.name}</option>)}
            </select>
          </label>
          <fieldset className="space-y-2 sm:col-span-2">
            <legend className="text-sm font-semibold">Tutor permissions</legend>
            {permissionControls.map(({ label, checked, setChecked }) => (
              <label key={label} className="flex items-start gap-2 text-sm">
                <input type="checkbox" checked={checked}
                  onChange={(event) => setChecked(event.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-teal" />
                <span>{label}</span>
              </label>
            ))}
          </fieldset>
          <button type="submit" disabled={savingPermission || tutorUsers.length === 0}
            className="w-fit rounded-lg bg-ink px-4 py-2.5 font-semibold text-white disabled:cursor-not-allowed disabled:opacity-60">
            {savingPermission ? "Saving permissions..." : "Save tutor assignment"}
          </button>
        </form>

        <h3 className="mt-7 text-lg font-bold">Current assignments</h3>
        {permissions.length === 0 ? (
          <p className="mt-2 text-sm text-slate-600">No tutor permissions have been assigned.</p>
        ) : (
          <ul className="mt-3 divide-y divide-slate-200">
            {permissions.map((permission) => {
              const tutor = users.find((user) => user.user_id === permission.tutor_id);
              const subject = SUBJECTS.find((item) => item.slug === permission.subject_slug);
              return (
                <li key={`${permission.tutor_id}:${permission.subject_slug}`} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div>
                    <p className="font-semibold">{tutor?.display_name ?? "Tutor"} · {subject?.name ?? permission.subject_slug}</p>
                    <p className="text-sm text-slate-600">
                      {[
                        permission.can_manage_content && "content",
                        permission.can_create_quizzes && "quizzes",
                        permission.can_view_performance && "learner performance",
                      ].filter(Boolean).join(", ") || "No optional permissions"}
                    </p>
                  </div>
                  <button type="button" onClick={() => void removeTutorPermission(permission)}
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold">
                    Remove assignment
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <QuizManager allowedSubjects={SUBJECTS} />

      <section aria-labelledby="support-inbox-heading" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
        <p className="text-sm font-bold uppercase tracking-wide text-teal">Platform support</p>
        <h2 id="support-inbox-heading" className="mt-1 text-2xl font-extrabold">Contact enquiries</h2>
        <p className="mt-2 text-sm text-slate-600">Enquiries are stored securely in this inbox. Replies are not emailed automatically.</p>
        {supportError && <p role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-800">{supportError}</p>}
        {!supportError && enquiries.length === 0 && !loading && (
          <p className="mt-3 rounded-xl border border-dashed border-slate-300 p-4 text-sm text-slate-600">No support enquiries have been submitted.</p>
        )}
        <ul className="mt-3 divide-y divide-slate-200">
          {enquiries.map((enquiry) => (
            <li key={enquiry.id} className="py-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-bold">{enquiry.subject}</p>
                  <a className="text-sm text-teal underline" href={`mailto:${enquiry.sender_email}`}>{enquiry.sender_email}</a>
                  <p className="text-xs text-slate-500">
                    {new Intl.DateTimeFormat("en-ZA", { dateStyle: "medium", timeStyle: "short" }).format(new Date(enquiry.created_at))}
                    {" · "}{enquiry.status}
                  </p>
                </div>
                {enquiry.status === "open" && (
                  <button type="button" onClick={() => void resolveEnquiry(enquiry.id)}
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold">Mark resolved</button>
                )}
              </div>
              <p className="mt-3 whitespace-pre-wrap text-sm text-slate-700">{enquiry.message}</p>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
