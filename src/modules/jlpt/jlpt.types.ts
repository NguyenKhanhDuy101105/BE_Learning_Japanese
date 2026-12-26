import type {
  JlptAttemptStatus,
  JlptLevel,
  JlptScoringGroup,
  JlptSectionKey,
} from "@prisma/client";

export type { JlptAttemptStatus, JlptLevel, JlptScoringGroup, JlptSectionKey };

export interface CreateJlptExamInput {
  code: string;
  level: JlptLevel;
  title: string;
  description?: string | null;
  totalScore?: number;
  passTotalScore?: number;
  isPublished?: boolean;
}

export interface ImportQuestionInput {
  stimulusGroupIndex?: number | null;
  questionNumber: number;
  prompt: string;
  option1: string;
  option2: string;
  option3: string;
  option4: string;
  correctIndex: number; // 0..3
  points?: number;
  explanation?: string | null;
}

export interface ImportStimulusInput {
  title?: string | null;
  passageText?: string | null;
  passageTextB?: string | null;
  audioUrl?: string | null;
  imageUrl?: string | null;
  transcript?: string | null;
  orderIndex?: number;
}

export interface ImportMondaiInput {
  sectionKey: JlptSectionKey;
  mondaiCode: string;
  title: string;
  instruction?: string | null;
  orderIndex?: number;
  stimuli?: ImportStimulusInput[];
  questions: ImportQuestionInput[];
}

export interface ImportExamContentInput {
  replaceExisting?: boolean;
  mondais: ImportMondaiInput[];
}

export interface SaveAnswerInput {
  questionId: number;
  selectedIndex: number | null; // 0..3 hoặc null
}

export interface SubmitAttemptDetail {
  questionId: number;
  selectedIndex: number | null;
  correctIndex: number;
  isCorrect: boolean;
  explanation: string | null;
  transcript: string | null;
}

export interface SubmitAttemptResult {
  attemptId: number;
  status: "submitted";
  scoreLanguage: number;
  scoreReading: number;
  scoreListening: number;
  totalScore: number;
  isPassed: boolean;
  details: SubmitAttemptDetail[];
}

export class JlptHttpError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "JlptHttpError";
  }
}

export type UpdateJlptExamInput = Partial<CreateJlptExamInput> & {
  isPublished?: boolean;
};

export interface UpdateJlptSectionInput {
  title?: string;
  durationSeconds?: number;
  orderIndex?: number;
}

export interface CreateJlptMondaiInput {
  mondaiCode: string;
  title: string;
  instruction?: string | null;
  orderIndex?: number;
}

export interface UpdateJlptMondaiInput {
  mondaiCode?: string;
  title?: string;
  instruction?: string | null;
  orderIndex?: number;
}

export interface JlptStimulusInput {
  title?: string | null;
  passageText?: string | null;
  passageTextB?: string | null;
  audioUrl?: string | null;
  imageUrl?: string | null;
  transcript?: string | null;
  orderIndex?: number;
}

export interface CreateJlptQuestionInput {
  stimulusGroupId?: number | null;
  questionNumber: number;
  prompt: string;
  option1: string;
  option2: string;
  option3: string;
  option4: string;
  correctIndex: number;
  points?: number;
  explanation?: string | null;
}

export interface UpdateJlptQuestionInput {
  stimulusGroupId?: number | null;
  questionNumber?: number;
  prompt?: string;
  option1?: string;
  option2?: string;
  option3?: string;
  option4?: string;
  correctIndex?: number;
  points?: number;
  explanation?: string | null;
}
