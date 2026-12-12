import { Link } from "react-router-dom";
import { GRADES, SUBJECTS } from "../data/curriculum";
import Crumbs from "../components/Crumbs";

export default function Subjects() {
  return (
    <>
      <Crumbs items={[{ label: "Home", to: "/" }, { label: "Subjects" }]} />
      <h1 className="text-3xl font-extrabold">Choose a subject and grade</h1>
      <Link
        to="/study-resources"
        className="mt-4 inline-flex rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold hover:border-teal hover:text-teal"
      >
        Browse official DBE Study Resources
      </Link>
      <div className="mt-6 grid gap-6 sm:grid-cols-2">
        {SUBJECTS.map((s) => (
          <section key={s.slug} className="rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="text-xl font-bold">{s.name}</h2>
            <p className="mt-1 text-slate-600">{s.blurb}</p>
            <div className="mt-4 flex gap-2">
              {GRADES.map((g) => (
                <Link key={g} to={`/subjects/${s.slug}/${g}`} className="rounded-lg bg-ink px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800">
                  Grade {g}
                </Link>
              ))}
            </div>
          </section>
        ))}
      </div>
    </>
  );
}
