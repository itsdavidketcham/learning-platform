import type { GradeNumber } from "./curriculum";

export type PastPaperSession = "November" | "August/September" | "May/June" | "June";

export interface ExternalPastPaperSource {
  id: string;
  grade: GradeNumber;
  year: number;
  session: PastPaperSession;
  title: string;
  sourceUrl: string;
}

const EC_EXAMS = "https://www.ecexams.co.za/";

export const EXTERNAL_PAST_PAPER_SOURCES: ExternalPastPaperSource[] = [
  {
    id: "2024-grade-12-november",
    grade: 12,
    year: 2024,
    session: "November",
    title: "November NSC Grade 12 Examinations",
    sourceUrl: `${EC_EXAMS}2024_November_Gr_12_NSC_DBE_Exams.htm`,
  },
  {
    id: "2024-grade-12-trials",
    grade: 12,
    year: 2024,
    session: "August/September",
    title: "August/September Grade 12 Preparatory Examinations",
    sourceUrl: `${EC_EXAMS}2024_September_Gr_12_Preparatory_Exams.htm`,
  },
  {
    id: "2024-grade-12-may-june",
    grade: 12,
    year: 2024,
    session: "May/June",
    title: "May/June Grade 12 NSC DBE Examinations",
    sourceUrl: `${EC_EXAMS}2024_MayJune_Gr_12_NSC_DBE_Exams.htm`,
  },
  {
    id: "2024-grade-12-june-common",
    grade: 12,
    year: 2024,
    session: "June",
    title: "June Grade 12 Provincial Common Examinations",
    sourceUrl: `${EC_EXAMS}2024_MayJune_Gr_12_NSC_Eastern_Cape_Exams25.htm`,
  },
  {
    id: "2024-grade-11-november",
    grade: 11,
    year: 2024,
    session: "November",
    title: "November Grade 11 Examinations",
    sourceUrl: `${EC_EXAMS}2024_November_Gr_11_Exams.htm`,
  },
  {
    id: "2023-grade-12-november",
    grade: 12,
    year: 2023,
    session: "November",
    title: "November NSC Grade 12 Examinations",
    sourceUrl: `${EC_EXAMS}2023_November_Gr_12_NSC_Exams_HPG.htm`,
  },
  {
    id: "2023-grade-12-trials",
    grade: 12,
    year: 2023,
    session: "August/September",
    title: "September Grade 12 Preparatory Examinations",
    sourceUrl: `${EC_EXAMS}2023_September_Gr_12_Preparatory_Exams.htm`,
  },
  {
    id: "2023-grade-12-may-june",
    grade: 12,
    year: 2023,
    session: "May/June",
    title: "May/June Grade 12 NSC DBE Examinations",
    sourceUrl: `${EC_EXAMS}2023_MayJune_Gr_12_NSC_DBE_Exams.htm`,
  },
  {
    id: "2023-grade-12-june-common",
    grade: 12,
    year: 2023,
    session: "June",
    title: "June Grade 12 Provincial Common Examinations",
    sourceUrl: `${EC_EXAMS}2023_June_Gr_12_Common_Exams.htm`,
  },
  {
    id: "2023-grade-11-november",
    grade: 11,
    year: 2023,
    session: "November",
    title: "November Grade 11 Examinations",
    sourceUrl: `${EC_EXAMS}2023_November_Gr_11_Exams.htm`,
  },
  {
    id: "2022-grade-12-november",
    grade: 12,
    year: 2022,
    session: "November",
    title: "November NSC Grade 12 Examinations",
    sourceUrl: `${EC_EXAMS}2022_November_NSC_Examinations.htm`,
  },
  {
    id: "2022-grade-12-trials",
    grade: 12,
    year: 2022,
    session: "August/September",
    title: "September Grade 12 Preparatory Examinations",
    sourceUrl: `${EC_EXAMS}2022_September_Gr_12_Preparatory_Exams.htm`,
  },
  {
    id: "2022-grade-12-may-june",
    grade: 12,
    year: 2022,
    session: "May/June",
    title: "May/June Grade 12 NSC DBE Examinations",
    sourceUrl: `${EC_EXAMS}2022_MayJune_Gr_12_NSC_DBE_Exams.htm`,
  },
  {
    id: "2022-grade-12-june-common",
    grade: 12,
    year: 2022,
    session: "June",
    title: "June Grade 12 Provincial Common Examinations",
    sourceUrl: `${EC_EXAMS}2022_June_Gr_12_Common_Exams.htm`,
  },
  {
    id: "2022-grade-11-november",
    grade: 11,
    year: 2022,
    session: "November",
    title: "November Grade 11 Examinations",
    sourceUrl: `${EC_EXAMS}2022_November_Gr_11_Exams.htm`,
  },
];
