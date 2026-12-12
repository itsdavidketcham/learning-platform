// DEMONSTRATION DATA. Topic titles are placeholders to show the structure and
// must be checked against the official CAPS documents before real use.
// In Stage 2 this file is replaced by queries to the Supabase `topics` table,
// so only the functions at the bottom need to change.

export type GradeNumber = 10 | 11 | 12;
export const GRADES: GradeNumber[] = [10, 11, 12];

export interface Subject { slug: string; name: string; blurb: string; color: string }
export interface Topic {
  slug: string; title: string; subject: string; grade: GradeNumber;
  intro: string; objectives: string[]; isDemo: boolean;
}

export const SUBJECTS: Subject[] = [
  { slug: "mathematics", name: "Mathematics", blurb: "Algebra, functions, calculus, probability and more.", color: "bg-sky-100 text-sky-900" },
  { slug: "life-sciences", name: "Life Sciences", blurb: "Cells, genetics, evolution and the environment.", color: "bg-emerald-100 text-emerald-900" },
];

const TITLES: Record<string, Record<GradeNumber, string[]>> = {
  mathematics: {
    10: ["Algebraic expressions", "Exponents", "Equations and inequalities", "Functions", "Trigonometry", "Probability"],
    11: ["Exponents and surds", "Quadratic equations", "Functions", "Trigonometry", "Analytical geometry", "Statistics"],
    12: ["Functions", "Number patterns", "Finance, growth and decay", "Differential calculus", "Analytical geometry", "Probability"],
  },
  "life-sciences": {
    10: ["The chemistry of life", "Cells", "Plant and animal tissues", "Biosphere to ecosystems"],
    11: ["Plant and animal nutrition", "Energy transfer", "Biodiversity", "Human impact"],
    12: ["DNA: the code of life", "Meiosis", "Genetics and inheritance", "Human evolution"],
  },
};

export const slugify = (s: string) =>
  s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");

export const getSubject = (slug?: string) => SUBJECTS.find((s) => s.slug === slug);

export function getTopics(subject: string, grade: GradeNumber): Topic[] {
  return (TITLES[subject]?.[grade] ?? []).map((title) => ({
    slug: slugify(title), title, subject, grade, isDemo: true,
    intro: "Demonstration entry. An administrator will add the real topic introduction.",
    objectives: [],
  }));
}

export const getTopic = (subject: string, grade: GradeNumber, slug?: string) =>
  getTopics(subject, grade).find((t) => t.slug === slug);

export const parseGrade = (g?: string): GradeNumber | undefined =>
  GRADES.find((x) => String(x) === g);
