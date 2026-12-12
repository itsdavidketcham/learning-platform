import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { GRADES, getSubject, getTopics, parseGrade } from "../data/curriculum";
import Crumbs from "../components/Crumbs";
import Empty from "../components/Empty";
import NotFound from "./NotFound";

export default function SubjectPage() {
  const p = useParams();
  const subject = getSubject(p.subject);
  const grade = parseGrade(p.grade);
  const [q, setQ] = useState("");
  if (!subject || !grade) return <NotFound />;
  const topics = getTopics(subject.slug, grade).filter((t) => t.title.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <>
      <Crumbs items={[{ label: "Home", to: "/" }, { label: "Subjects", to: "/subjects" }, { label: `${subject.name}, Grade ${grade}` }]} />
      <h1 className="text-3xl font-extrabold">{subject.name}: Grade {grade}</h1>
      <div className="mt-4 flex flex-wrap gap-2" aria-label="Change grade">
        {GRADES.map((g) => (
          <Link key={g} to={`/subjects/${subject.slug}/${g}`} aria-current={g === grade ? "page" : undefined}
            className={`rounded-lg px-4 py-2 text-sm font-semibold ${g === grade ? "bg-ink text-white" : "border border-slate-300 bg-white"}`}>
            Grade {g}
          </Link>
        ))}
      </div>
      <label className="mt-6 block">
        <span className="text-sm font-semibold">Search topics</span>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="e.g. probability"
          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 sm:max-w-sm" />
      </label>
      <p className="mt-4 rounded-md bg-mark/40 px-3 py-2 text-sm">Demonstration topic list: titles still need checking against the official curriculum.</p>
      <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {topics.map((t) => (
          <Link key={t.slug} to={`/subjects/${subject.slug}/${grade}/${t.slug}`} className="rounded-xl border border-slate-200 bg-white p-4 font-semibold hover:border-ink">
            {t.title}
          </Link>
        ))}
      </div>
      {topics.length === 0 && <div className="mt-6"><Empty title="No topics match your search">Try a shorter word, or clear the search box.</Empty></div>}
    </>
  );
}
