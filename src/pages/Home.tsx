import { Link } from "react-router-dom";
import { SUBJECTS } from "../data/curriculum";
import Empty from "../components/Empty";

const btn = "rounded-lg px-5 py-3 font-semibold";

export default function Home() {
  return (
    <div className="space-y-16">
      <section className="graph-paper -mx-4 rounded-2xl px-6 py-14 sm:px-12">
        <h1 className="rise max-w-2xl text-4xl font-extrabold leading-tight tracking-tight sm:text-5xl">
          Study smarter, one topic at a time.
        </h1>
        <p className="rise mt-4 max-w-xl text-lg text-slate-700">
          Pick your subject and grade, work through a topic, then test yourself with past exam questions. It runs well on a phone and keeps data use low.
        </p>
        <div className="rise mt-8 flex flex-wrap gap-3">
          <Link to="/subjects" className={`${btn} bg-ink text-white hover:bg-slate-800`}>Start learning</Link>
          <Link to="/subjects" className={`${btn} bg-mark text-ink hover:brightness-95`}>Explore subjects</Link>
          <Link to="/past-papers" className={`${btn} border border-ink bg-white`}>Access past papers</Link>
        </div>
      </section>

      <section aria-labelledby="subjects-h">
        <h2 id="subjects-h" className="text-2xl font-bold">Subjects</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {SUBJECTS.map((s) => (
            <Link key={s.slug} to="/subjects" className="rounded-xl border border-slate-200 bg-white p-5 hover:border-ink">
              <span className={`inline-block rounded-md px-2 py-1 text-xs font-semibold ${s.color}`}>Grades 10, 11, 12</span>
              <h3 className="mt-3 text-xl font-bold">{s.name}</h3>
              <p className="mt-1 text-slate-600">{s.blurb}</p>
            </Link>
          ))}
        </div>
      </section>

      <section aria-labelledby="how-h">
        <h2 id="how-h" className="text-2xl font-bold">How it works</h2>
        <ol className="mt-4 grid gap-4 sm:grid-cols-3">
          {[["Choose", "Select your subject and grade."], ["Learn", "Open a topic for guides, slides, notes and worked examples."], ["Test", "Practise with exam questions and quizzes, then check the memo."]].map(([t, d]) => (
            <li key={t} className="rounded-xl bg-white p-5 shadow-sm"><p className="font-bold">{t}</p><p className="mt-1 text-slate-600">{d}</p></li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="feat-h">
        <h2 id="feat-h" className="text-2xl font-bold">Featured resources</h2>
        <div className="mt-4">
          <Empty title="No featured resources yet">Approved study guides and presentations will appear here once they are uploaded.</Empty>
        </div>
      </section>

      <section aria-labelledby="ben-h" className="grid gap-8 sm:grid-cols-2">
        <div>
          <h2 id="ben-h" className="text-2xl font-bold">Why learners use it</h2>
          <ul className="mt-4 list-disc space-y-2 pl-5 text-slate-700">
            <li>Everything for a topic sits on one page.</li>
            <li>Past paper questions are grouped by topic, not just by year.</li>
            <li>Light pages that load on limited data.</li>
          </ul>
        </div>
        <div>
          <h2 className="text-2xl font-bold">Academic support</h2>
          <p className="mt-4 text-slate-700">
            Need help with your learning? Visit{" "}
            <Link to="/contact" className="font-semibold underline">Contact Us</Link> or email{" "}
            <a className="font-semibold underline" href="mailto:davidsarpong405@gmail.com">davidsarpong405@gmail.com</a>.
          </p>
        </div>
      </section>
    </div>
  );
}
