import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import Crumbs from "../components/Crumbs";
import { GRADES, SUBJECTS, type GradeNumber, type Subject } from "../data/curriculum";
import {
  hasValidStudyResourceLinks,
  STUDY_RESOURCES,
  type StudyResource,
  type StudyResourceSubject,
  type StudyResourceType,
} from "../data/studyResources";

const GENERAL_TOPIC = "Topic not specified by DBE";
const RESOURCE_TYPES: StudyResourceType[] = ["Mind the Gap study guide", "Self-study guide"];

function isStudySubject(value: Subject): value is Subject & { slug: StudyResourceSubject } {
  return value.slug === "mathematics" || value.slug === "life-sciences";
}

function isStudyResourceType(value: string): value is StudyResourceType {
  return RESOURCE_TYPES.some((resourceType) => resourceType === value);
}

function getTopicLabel(resource: StudyResource) {
  return resource.topic ?? GENERAL_TOPIC;
}

export default function StudyResources() {
  const [subject, setSubject] = useState<StudyResourceSubject>("mathematics");
  const [grade, setGrade] = useState<GradeNumber>(10);
  const [search, setSearch] = useState("");
  const [topicFilter, setTopicFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState<"all" | StudyResourceType>("all");

  const validResources = useMemo(
    () => STUDY_RESOURCES.filter(hasValidStudyResourceLinks),
    [],
  );
  const invalidResourceCount = STUDY_RESOURCES.length - validResources.length;
  const matchingResources = useMemo(
    () => validResources.filter((resource) =>
      resource.subject === subject && resource.grades.includes(grade),
    ),
    [grade, subject, validResources],
  );
  const topicOptions = useMemo(
    () => [...new Set(matchingResources.map(getTopicLabel))].sort((a, b) => a.localeCompare(b)),
    [matchingResources],
  );

  useEffect(() => {
    setTopicFilter("all");
  }, [grade, subject]);

  const visibleResources = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return matchingResources.filter((resource) => {
      if (typeFilter !== "all" && resource.resourceType !== typeFilter) return false;
      if (topicFilter !== "all" && getTopicLabel(resource) !== topicFilter) return false;
      if (!query) return true;
      return [
        resource.title,
        resource.topic ?? "",
        resource.description,
        resource.resourceType,
        resource.language,
        resource.gradeNote,
      ].some((value) => value.toLocaleLowerCase().includes(query));
    });
  }, [matchingResources, search, topicFilter, typeFilter]);

  function clearFilters() {
    setSearch("");
    setTopicFilter("all");
    setTypeFilter("all");
  }

  return (
    <div className="space-y-7">
      <Crumbs items={[{ label: "Home", to: "/" }, { label: "Study Resources" }]} />

      <section className="graph-paper rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <p className="text-sm font-bold uppercase tracking-[0.16em] text-teal">Official DBE materials</p>
        <h1 className="mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl">Study Resources</h1>
        <p className="mt-3 max-w-3xl text-slate-700">
          Browse verified Department of Basic Education study guides for Mathematics and Life Sciences.
          PDFs open from the official DBE website; Lumo Learn does not rehost these documents.
        </p>
        <p className="mt-3 text-sm text-slate-600">
          A guide listed in the DBE Grades 10-12 collection is shown across that grade range only when
          the DBE listing does not state its exact grade. Mind the Gap resources are shown only for Grade 12.
        </p>
      </section>

      {invalidResourceCount > 0 && (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-900">
          {invalidResourceCount} resource{invalidResourceCount === 1 ? "" : "s"} hidden because its official DBE link did not pass URL validation.
          Please report this so the catalogue can be corrected.
        </p>
      )}

      <section aria-labelledby="subject-picker-heading">
        <h2 id="subject-picker-heading" className="text-xl font-bold">Choose a subject</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {SUBJECTS.filter(isStudySubject).map((item) => (
            <button
              key={item.slug}
              type="button"
              aria-pressed={subject === item.slug}
              onClick={() => setSubject(item.slug)}
              className={`rounded-2xl border p-4 text-left transition hover:-translate-y-0.5 hover:shadow-md ${
                subject === item.slug
                  ? "border-teal bg-teal-50 ring-2 ring-teal/20"
                  : "border-slate-200 bg-white hover:border-teal"
              }`}
            >
              <span className={`inline-flex rounded-full px-3 py-1 text-xs font-bold ${item.color}`}>{item.name}</span>
              <span className="mt-2 block text-sm text-slate-600">{item.blurb}</span>
            </button>
          ))}
        </div>
      </section>

      <section aria-labelledby="grade-picker-heading">
        <h2 id="grade-picker-heading" className="text-xl font-bold">Choose a grade</h2>
        <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Grade">
          {GRADES.map((item) => (
            <button
              key={item}
              type="button"
              aria-pressed={grade === item}
              onClick={() => setGrade(item)}
              className={`rounded-xl px-5 py-2.5 text-sm font-bold transition ${
                grade === item ? "bg-ink text-white" : "border border-slate-300 bg-white hover:border-teal"
              }`}
            >
              Grade {item}
            </button>
          ))}
        </div>
      </section>

      <section aria-labelledby="catalogue-heading" className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-sm font-bold uppercase tracking-wide text-teal">{visibleResources.length} resource{visibleResources.length === 1 ? "" : "s"}</p>
            <h2 id="catalogue-heading" className="mt-1 text-2xl font-extrabold">
              {subject === "mathematics" ? "Mathematics" : "Life Sciences"} · Grade {grade}
            </h2>
          </div>
          <Link
            to="/past-papers"
            className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold hover:border-teal hover:text-teal"
          >
            Browse past papers
          </Link>
        </div>

        <div className="mt-5 grid gap-3 md:grid-cols-3">
          <label className="text-sm font-semibold">
            Search resources
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search title or topic"
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 font-normal text-ink"
            />
          </label>
          <label className="text-sm font-semibold">
            Topic
            <select
              value={topicFilter}
              onChange={(event) => setTopicFilter(event.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 font-normal text-ink"
            >
              <option value="all">All topics</option>
              {topicOptions.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
          </label>
          <label className="text-sm font-semibold">
            Resource type
            <select
              value={typeFilter}
              onChange={(event) => {
                const value = event.target.value;
                setTypeFilter(value === "all" || isStudyResourceType(value) ? value : "all");
              }}
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 font-normal text-ink"
            >
              <option value="all">All resource types</option>
              {RESOURCE_TYPES.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
          </label>
        </div>

        {matchingResources.length === 0 ? (
          <p className="mt-5 rounded-xl border border-dashed border-slate-300 p-5 text-sm text-slate-600">
            No verified DBE resources are currently listed for this subject and grade. The catalogue only includes resources confirmed on the official DBE pages.
          </p>
        ) : visibleResources.length === 0 ? (
          <div className="mt-5 rounded-xl border border-dashed border-slate-300 p-5 text-sm text-slate-600">
            <p>No resources match these search and filter choices.</p>
            <button type="button" onClick={clearFilters} className="mt-2 font-semibold text-teal underline">
              Clear filters
            </button>
          </div>
        ) : (
          <ul className="mt-5 grid gap-4 md:grid-cols-2">
            {visibleResources.map((resource) => (
              <li key={resource.id} className="flex flex-col rounded-2xl border border-slate-200 p-5 transition hover:border-teal hover:shadow-sm">
                <div className="flex flex-wrap gap-2">
                  <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold">{resource.resourceType}</span>
                  {resource.publicationYear && (
                    <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold">{resource.publicationYear} collection</span>
                  )}
                  {resource.edition && (
                    <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold">{resource.edition}</span>
                  )}
                </div>
                <h3 className="mt-3 text-lg font-bold">{resource.title}</h3>
                <p className="mt-2 text-sm text-slate-600">{resource.description}</p>
                <dl className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
                  <div>
                    <dt className="font-semibold">Grade</dt>
                    <dd className="text-slate-600">{resource.gradeNote}</dd>
                  </div>
                  <div>
                    <dt className="font-semibold">Topic</dt>
                    <dd className="text-slate-600">{getTopicLabel(resource)}</dd>
                  </div>
                  <div>
                    <dt className="font-semibold">Language</dt>
                    <dd className="text-slate-600">{resource.language}</dd>
                  </div>
                  <div>
                    <dt className="font-semibold">Source</dt>
                    <dd className="text-slate-600">{resource.source}</dd>
                  </div>
                </dl>
                <div className="mt-auto flex flex-wrap gap-2 pt-5">
                  <a
                    href={resource.downloadUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rounded-lg bg-ink px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
                  >
                    Download PDF
                  </a>
                  <a
                    href={resource.sourcePage}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold hover:border-teal hover:text-teal"
                  >
                    Open DBE resource page
                  </a>
                </div>
                <p className="mt-3 text-xs text-slate-500">
                  If the PDF is unavailable, use the DBE resource page to locate the current file.
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <p className="text-xs text-slate-500">
        Resource links are restricted to HTTPS pages on www.education.gov.za. DBE listing details such as exact grade, language, or publication date are left unspecified when the source does not provide them.
      </p>
    </div>
  );
}
