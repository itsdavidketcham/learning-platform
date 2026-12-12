import { useParams } from "react-router-dom";
import { getSubject, getTopic, parseGrade } from "../data/curriculum";
import Crumbs from "../components/Crumbs";
import Empty from "../components/Empty";
import NotFound from "./NotFound";

const SECTIONS: [string, string, string][] = [
  ["objectives", "Learning objectives", "Objectives will be listed here once an administrator adds them."],
  ["guides", "Study guides", "No study guides yet. Uploads arrive with the document system (Stage 3)."],
  ["slides", "Teacher presentations and slides", "No presentations yet. Uploads arrive in Stage 3."],
  ["notes", "Summarised notes", "No notes yet. Uploads arrive in Stage 3."],
  ["examples", "Worked examples", "No worked examples yet. Content tools arrive in Stage 5."],
  ["exercises", "Practice exercises", "No exercises yet. Content tools arrive in Stage 5."],
  ["assessments", "Interactive assessments", "No quizzes yet. Assessments arrive in Stage 4."],
  ["exam", "Related past examination questions", "No questions linked to this topic yet. The past paper centre arrives in Stage 3."],
];

export default function TopicPage() {
  const p = useParams();
  const subject = getSubject(p.subject);
  const grade = parseGrade(p.grade);
  const topic = subject && grade ? getTopic(subject.slug, grade, p.topic) : undefined;
  if (!subject || !grade || !topic) return <NotFound />;
  return (
    <>
      <Crumbs items={[
        { label: "Home", to: "/" }, { label: "Subjects", to: "/subjects" },
        { label: `${subject.name}, Grade ${grade}`, to: `/subjects/${subject.slug}/${grade}` }, { label: topic.title },
      ]} />
      <h1 className="text-3xl font-extrabold">{topic.title}</h1>
      <p className="mt-1 text-slate-600">{subject.name} · Grade {grade}</p>
      <div className="mt-8 grid gap-8 lg:grid-cols-[14rem_1fr]">
        <nav aria-label="On this page" className="lg:sticky lg:top-20 lg:self-start">
          <ul className="flex flex-wrap gap-2 lg:flex-col lg:gap-1">
            {[["intro", "Introduction"], ...SECTIONS.map(([id, t]) => [id, t])].map(([id, t]) => (
              <li key={id}><a href={`#${id}`} className="block rounded-md px-2 py-1 text-sm hover:bg-slate-200">{t}</a></li>
            ))}
          </ul>
        </nav>
        <div className="space-y-8">
          <section id="intro" className="scroll-mt-24">
            <h2 className="text-xl font-bold">Topic introduction</h2>
            <p className="mt-2 text-slate-700">{topic.intro}</p>
            {topic.isDemo && <p className="mt-2 inline-block rounded-md bg-mark/40 px-2 py-1 text-xs font-semibold">Demonstration content</p>}
          </section>
          {SECTIONS.map(([id, title, msg]) => (
            <section key={id} id={id} className="scroll-mt-24">
              <h2 className="text-xl font-bold">{title}</h2>
              <div className="mt-2"><Empty title="Nothing here yet">{msg}</Empty></div>
            </section>
          ))}
        </div>
      </div>
    </>
  );
}
