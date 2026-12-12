export type PracticeSubjectSlug = "mathematics" | "life-sciences";

export interface PracticeQuestion {
  prompt: string;
  options: string[];
  answerIndex: number;
  explanation: string;
}

export const PRACTICE_ASSESSMENTS: Record<PracticeSubjectSlug, {
  title: string;
  questions: PracticeQuestion[];
}> = {
  mathematics: {
    title: "Mathematics quick check",
    questions: [
      {
        prompt: "Solve 3x - 7 = 11.",
        options: ["x = 4", "x = 6", "x = 8", "x = 18"],
        answerIndex: 1,
        explanation: "Add 7 to both sides, then divide 18 by 3. So x = 6.",
      },
      {
        prompt: "Simplify 2(x + 3) when x = 4.",
        options: ["10", "11", "14", "20"],
        answerIndex: 2,
        explanation: "Substitute 4: 2(4 + 3) = 2 × 7 = 14.",
      },
      {
        prompt: "What is the gradient between (1, 3) and (4, 9)?",
        options: ["1", "2", "3", "6"],
        answerIndex: 1,
        explanation: "Gradient = (9 - 3) ÷ (4 - 1) = 6 ÷ 3 = 2.",
      },
    ],
  },
  "life-sciences": {
    title: "Life Sciences quick check",
    questions: [
      {
        prompt: "Which organelle is the main site of aerobic cellular respiration?",
        options: ["Ribosome", "Mitochondrion", "Vacuole", "Golgi apparatus"],
        answerIndex: 1,
        explanation: "Most ATP from aerobic cellular respiration is produced in mitochondria.",
      },
      {
        prompt: "During transcription, which molecule is produced from a DNA template?",
        options: ["mRNA", "Amino acid", "Glucose", "Lipid"],
        answerIndex: 0,
        explanation: "Transcription uses a DNA template to build a complementary RNA strand, usually mRNA.",
      },
      {
        prompt: "What is the name for differential survival and reproduction of organisms with helpful inherited traits?",
        options: ["Osmosis", "Mutation", "Natural selection", "Meiosis"],
        answerIndex: 2,
        explanation: "Natural selection changes how common inherited traits are across generations.",
      },
    ],
  },
};
