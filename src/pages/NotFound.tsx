import { Link } from "react-router-dom";
export default function NotFound() {
  return (
    <div className="py-16 text-center">
      <h1 className="text-3xl font-extrabold">Page not found</h1>
      <p className="mt-2 text-slate-600">The link may be wrong or the page may have moved.</p>
      <Link to="/subjects" className="mt-6 inline-block rounded-lg bg-ink px-5 py-3 font-semibold text-white">Browse subjects</Link>
    </div>
  );
}
