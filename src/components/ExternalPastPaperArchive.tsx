import {
  EXTERNAL_PAST_PAPER_SOURCES,
  type ExternalPastPaperSource,
} from "../data/externalPastPaperSources";

interface ExternalPastPaperArchiveProps {
  search: string;
  subjectFilter: string;
  gradeFilter: string;
  yearFilter: string;
  sessionFilter: string;
}

function isEcExamsUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname === "www.ecexams.co.za";
  } catch {
    return false;
  }
}

function matchesFilters(
  source: ExternalPastPaperSource,
  filters: ExternalPastPaperArchiveProps,
) {
  const query = filters.search.trim().toLocaleLowerCase();
  return (
    (filters.subjectFilter === "all" ||
      filters.subjectFilter === "mathematics" ||
      filters.subjectFilter === "life-sciences") &&
    (filters.gradeFilter === "all" || Number(filters.gradeFilter) === source.grade) &&
    (filters.yearFilter === "all" || Number(filters.yearFilter) === source.year) &&
    (filters.sessionFilter === "all" || filters.sessionFilter === source.session) &&
    (!query ||
      `${source.title} Mathematics Life Sciences ${source.year} ${source.session} ${source.grade}`.toLocaleLowerCase().includes(query))
  );
}

export default function ExternalPastPaperArchive(filters: ExternalPastPaperArchiveProps) {
  const validSources = EXTERNAL_PAST_PAPER_SOURCES.filter((source) => isEcExamsUrl(source.sourceUrl));
  const invalidSourceCount = EXTERNAL_PAST_PAPER_SOURCES.length - validSources.length;
  const sources = validSources.filter((source) => matchesFilters(source, filters));

  return (
    <section aria-labelledby="external-archive-heading" className="mt-10 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
      <div className="max-w-3xl">
        <p className="text-sm font-bold uppercase tracking-wide text-teal">External source links</p>
        <h2 id="external-archive-heading" className="mt-1 text-2xl font-extrabold">2022-2024 EC Exams archive</h2>
        <p className="mt-2 text-sm text-slate-600">
          These session pages list Mathematics and Life Sciences papers where available. Open the original
          EC Exams page to choose a paper or memorandum. Some downloads are ZIP archives; Lumo Learn
          does not copy or host these files.
        </p>
        <p className="mt-2 text-xs text-slate-500">
          This source-page list is not a DBE publication. The document-type filter applies only to the
          files in the Lumo Learn library, not to the linked archive pages.
        </p>
      </div>

      {invalidSourceCount > 0 && (
        <p role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-900">
          {invalidSourceCount} archive link{invalidSourceCount === 1 ? "" : "s"} hidden because the URL did not pass source validation.
        </p>
      )}

      {sources.length === 0 ? (
        <p className="mt-5 rounded-xl border border-dashed border-slate-300 p-4 text-sm text-slate-600">
          No verified EC Exams session pages match these filters. Check the year, grade, or session, or visit the full
          {" "}<a href="https://www.ecexams.co.za/ExaminationPapers.htm" target="_blank" rel="noopener noreferrer" className="font-semibold underline">examination-paper index</a>.
        </p>
      ) : (
        <ul className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {sources.map((source) => (
            <li key={source.id} className="flex flex-col rounded-xl border border-slate-200 p-4">
              <p className="text-xs font-bold uppercase tracking-wide text-teal">
                Grade {source.grade} · {source.year} · {source.session}
              </p>
              <h3 className="mt-2 font-bold">{source.title}</h3>
              <p className="mt-2 text-sm text-slate-600">Mathematics and Life Sciences</p>
              <a
                href={source.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-auto inline-flex pt-4 text-sm font-semibold text-teal underline"
              >
                Open EC Exams source page
              </a>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
