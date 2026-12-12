import type { GradeNumber } from "./curriculum";

export type StudyResourceSubject = "mathematics" | "life-sciences";
export type StudyResourceType = "Mind the Gap study guide" | "Self-study guide";

export interface StudyResource {
  id: string;
  title: string;
  subject: StudyResourceSubject;
  grades: GradeNumber[];
  gradeNote: string;
  topic: string | null;
  resourceType: StudyResourceType;
  language: string;
  description: string;
  source: "Department of Basic Education";
  sourcePage: string;
  downloadUrl: string;
  publicationYear?: number;
  edition?: string;
}

const MIND_THE_GAP_PAGE =
  "https://www.education.gov.za/Curriculum/LearningandTeachingSupportMaterials%28LTSM%29/MindtheGapStudyGuides.aspx";
const SELF_STUDY_PAGE = "https://www.education.gov.za/SelfStudyGuidesGrade10-12.aspx";
const SELF_STUDY_GRADE_NOTE =
  "Listed on the DBE Grades 10-12 page; the listing does not identify this PDF's exact grade.";

export const STUDY_RESOURCES: StudyResource[] = [
  {
    id: "mind-the-gap-mathematics",
    title: "Mathematics",
    subject: "mathematics",
    grades: [12],
    gradeNote: "Grade 12",
    topic: null,
    resourceType: "Mind the Gap study guide",
    language: "English",
    description: "The DBE's second-edition Grade 12 Mind the Gap guide. The DBE page describes this series as CAPS-aligned.",
    source: "Department of Basic Education",
    sourcePage: MIND_THE_GAP_PAGE,
    downloadUrl: "https://www.education.gov.za/LinkClick.aspx?fileticket=qcrl4lQ-Q5w%3d&tabid=670&portalid=0&mid=2498&forcedownload=true",
    edition: "Second edition",
  },
  {
    id: "mind-the-gap-life-sciences",
    title: "Life Sciences",
    subject: "life-sciences",
    grades: [12],
    gradeNote: "Grade 12",
    topic: null,
    resourceType: "Mind the Gap study guide",
    language: "English",
    description: "The DBE's second-edition Grade 12 Mind the Gap guide. The DBE page describes this series as CAPS-aligned.",
    source: "Department of Basic Education",
    sourcePage: MIND_THE_GAP_PAGE,
    downloadUrl: "https://www.education.gov.za/LinkClick.aspx?fileticket=uxQWvGa-ZA0%3d&tabid=670&portalid=0&mid=2498&forcedownload=true",
    edition: "Second edition",
  },
  {
    id: "self-study-mathematics-trigonometry-euclidean-geometry",
    title: "Mathematics: Trigonometry and Euclidean Geometry",
    subject: "mathematics",
    grades: [10, 11, 12],
    gradeNote: SELF_STUDY_GRADE_NOTE,
    topic: "Trigonometry and Euclidean Geometry",
    resourceType: "Self-study guide",
    language: "Not specified in the DBE listing",
    description: "A DBE self-study guide focused on trigonometry and Euclidean geometry.",
    source: "Department of Basic Education",
    sourcePage: SELF_STUDY_PAGE,
    downloadUrl: "https://www.education.gov.za/LinkClick.aspx?fileticket=z4Ho56ApGfQ%3d&tabid=728&portalid=0&mid=10046&forcedownload=true",
    publicationYear: 2022,
  },
  {
    id: "self-study-life-sciences-dna-meiosis",
    title: "Life Sciences: DNA Code of Life and Meiosis",
    subject: "life-sciences",
    grades: [10, 11, 12],
    gradeNote: SELF_STUDY_GRADE_NOTE,
    topic: "DNA Code of Life and Meiosis",
    resourceType: "Self-study guide",
    language: "Not specified in the DBE listing",
    description: "A DBE self-study guide focused on DNA and meiosis.",
    source: "Department of Basic Education",
    sourcePage: SELF_STUDY_PAGE,
    downloadUrl: "https://www.education.gov.za/LinkClick.aspx?fileticket=WCNQ0-feHKs%3d&tabid=728&portalid=0&mid=10046&forcedownload=true",
    publicationYear: 2022,
  },
  {
    id: "self-study-life-sciences-evolution",
    title: "Life Sciences: Evolution",
    subject: "life-sciences",
    grades: [10, 11, 12],
    gradeNote: SELF_STUDY_GRADE_NOTE,
    topic: "Evolution",
    resourceType: "Self-study guide",
    language: "Not specified in the DBE listing",
    description: "A DBE self-study guide focused on evolution.",
    source: "Department of Basic Education",
    sourcePage: SELF_STUDY_PAGE,
    downloadUrl: "https://www.education.gov.za/LinkClick.aspx?fileticket=XHogGuknMB4%3d&tabid=728&portalid=0&mid=10046&forcedownload=true",
    publicationYear: 2022,
  },
  {
    id: "self-study-life-sciences-genetics-inheritance",
    title: "Life Sciences: Genetics and Inheritance",
    subject: "life-sciences",
    grades: [10, 11, 12],
    gradeNote: SELF_STUDY_GRADE_NOTE,
    topic: "Genetics and Inheritance",
    resourceType: "Self-study guide",
    language: "Not specified in the DBE listing",
    description: "A DBE self-study guide focused on genetics and inheritance.",
    source: "Department of Basic Education",
    sourcePage: SELF_STUDY_PAGE,
    downloadUrl: "https://www.education.gov.za/LinkClick.aspx?fileticket=QbbI3TBC2-c%3d&tabid=728&portalid=0&mid=10046&forcedownload=true",
    publicationYear: 2022,
  },
  {
    id: "self-study-life-sciences-reproduction-homeostasis",
    title: "Life Sciences: Reproduction and Endocrine System and Homeostasis",
    subject: "life-sciences",
    grades: [10, 11, 12],
    gradeNote: SELF_STUDY_GRADE_NOTE,
    topic: "Reproduction, Endocrine System and Homeostasis",
    resourceType: "Self-study guide",
    language: "Not specified in the DBE listing",
    description: "A DBE self-study guide focused on reproduction, the endocrine system and homeostasis.",
    source: "Department of Basic Education",
    sourcePage: SELF_STUDY_PAGE,
    downloadUrl: "https://www.education.gov.za/LinkClick.aspx?fileticket=KLJSyP7Or8c%3d&tabid=728&portalid=0&mid=10046&forcedownload=true",
    publicationYear: 2022,
  },
  {
    id: "self-study-life-sciences-responding-to-environment",
    title: "Life Sciences: Responding to the Environment",
    subject: "life-sciences",
    grades: [10, 11, 12],
    gradeNote: SELF_STUDY_GRADE_NOTE,
    topic: "Responding to the Environment",
    resourceType: "Self-study guide",
    language: "Not specified in the DBE listing",
    description: "A DBE self-study guide focused on responding to the environment.",
    source: "Department of Basic Education",
    sourcePage: SELF_STUDY_PAGE,
    downloadUrl: "https://www.education.gov.za/LinkClick.aspx?fileticket=vD6Qn1x6bp4%3d&tabid=728&portalid=0&mid=10046&forcedownload=true",
    publicationYear: 2022,
  },
];

export function isOfficialDbeUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname === "www.education.gov.za";
  } catch {
    return false;
  }
}

export function hasValidStudyResourceLinks(resource: StudyResource) {
  return isOfficialDbeUrl(resource.sourcePage) && isOfficialDbeUrl(resource.downloadUrl);
}
