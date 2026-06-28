export type QuestionType = 'single' | 'multiple' | 'self_check';
export type OfficialAnswerType =
  | 'choice'
  | 'text'
  | 'numeric'
  | 'calculation'
  | 'matching'
  | 'drag_drop'
  | 'ordering'
  | 'image_label'
  | 'self_check'
  | 'unknown';
export type QuizMode = 'random' | 'chapter' | 'mistakes';
export const SELF_CHECK_DONE_CHOICE = 'SELF_CHECK_DONE';

export interface QuizQuestion {
  id: string;
  chapterId: string;
  chapterTitle: string;
  type: QuestionType;
  questionText: string;
  questionImage: string;
  choices: string[];
  answer: string[];
  isAutoGradable: boolean;
  officialAnswerType: OfficialAnswerType;
  officialAnswerText: string;
  officialAnswerSource: string;
  difficulty: 'easy' | 'medium' | 'hard';
  tags: string[];
  needsAnswerReview: boolean;
  needsTypeReview: boolean;
  needsImageReview: boolean;
  reviewNote?: string;
}

export interface QuizConfig {
  mode: QuizMode;
  chapterId?: string;
  questionIds?: string[];
  seed: number;
}

export interface ChapterQuestionCount {
  chapterId: string;
  chapterTitle: string;
  total: number;
}

export interface QuestionResult {
  questionId: string;
  question: QuizQuestion;
  selected: string[];
  correct: boolean;
  answered: boolean;
  autoGradable: boolean;
  selfCheck: boolean;
  pendingAnswer: boolean;
  timeSpentSec: number;
}

export interface ChapterScoreRow {
  chapterId: string;
  chapterTitle: string;
  total: number;
  scored: number;
  correct: number;
  wrong: number;
  selfCheck: number;
  pending: number;
  accuracy: number;
}

export interface QuizAttempt {
  id: string;
  startedAt: string;
  completedAt: string;
  totalTimeSec: number;
  averageTimeSec: number;
  questionCount: number;
  score: number;
  correctCount: number;
  wrongCount: number;
  unansweredCount: number;
  pendingAnswerQuestions: number;
  selfCheckQuestions: number;
  scoredQuestions: number;
  chapterBreakdown: ChapterScoreRow[];
  results: QuestionResult[];
}

export interface MistakeRecord {
  questionId: string;
  question: QuizQuestion;
  wrongCount: number;
  lastWrongAt: string;
  lastSelected: string[];
}

export interface AnswerKeyPatch {
  answer: string[];
  type: QuestionType;
  isAutoGradable: boolean;
  officialAnswerType: OfficialAnswerType;
  officialAnswerText: string;
  officialAnswerSource: string;
  needsAnswerReview: boolean;
  needsImageReview: boolean;
  needsTypeReview: boolean;
  reviewNote: string;
  updatedAt: string;
}

export type AnswerKeyDraftMap = Record<string, AnswerKeyPatch>;

export function normalizeAnswer(answer: string[]): string[] {
  return Array.from(
    new Set(
      answer
        .map((choice) => choice.trim().toUpperCase())
        .filter((choice) => /^[A-Z]$/.test(choice)),
    ),
  ).sort();
}

export function hasOfficialAnswerText(question: Pick<QuizQuestion, 'officialAnswerText'>): boolean {
  return (question.officialAnswerText ?? '').trim().length > 0;
}

export function isPendingAnswerQuestion(
  question: Pick<QuizQuestion, 'needsAnswerReview' | 'officialAnswerText'>,
): boolean {
  return question.needsAnswerReview === true || !hasOfficialAnswerText(question);
}

export function isSelfCheckQuestion(
  question: Pick<QuizQuestion, 'isAutoGradable' | 'needsAnswerReview' | 'officialAnswerText'>,
): boolean {
  return question.isAutoGradable === false && hasOfficialAnswerText(question) && question.needsAnswerReview !== true;
}

export function isAutoGradableQuestion(
  question: Pick<QuizQuestion, 'isAutoGradable' | 'needsAnswerReview' | 'officialAnswerText'>,
): boolean {
  return question.isAutoGradable === true && !isPendingAnswerQuestion(question);
}

export interface QuestionBankSummary {
  total: number;
  autoGradable: number;
  selfCheck: number;
  pending: number;
  needsImageReview: number;
  needsTypeReview: number;
  needsAnswerReview: number;
}

export function getQuestionBankSummary(questions: QuizQuestion[]): QuestionBankSummary {
  return {
    total: questions.length,
    autoGradable: questions.filter(isAutoGradableQuestion).length,
    selfCheck: questions.filter(isSelfCheckQuestion).length,
    pending: questions.filter(isPendingAnswerQuestion).length,
    needsImageReview: questions.filter((question) => question.needsImageReview).length,
    needsTypeReview: questions.filter((question) => question.needsTypeReview).length,
    needsAnswerReview: questions.filter((question) => question.needsAnswerReview).length,
  };
}

export function questionWithPatch(question: QuizQuestion, patch?: AnswerKeyPatch): QuizQuestion {
  if (!patch) {
    return question;
  }

  const type = patch.type ?? question.type;
  const isAutoGradable = patch.isAutoGradable ?? question.isAutoGradable;
  const answer = isAutoGradable && type !== 'self_check' ? normalizeAnswer(patch.answer ?? question.answer) : [];
  const officialAnswerText = patch.officialAnswerText ?? question.officialAnswerText;
  const patchedQuestion = {
    ...question,
    answer,
    type,
    isAutoGradable,
    officialAnswerType: patch.officialAnswerType ?? question.officialAnswerType,
    officialAnswerText,
    officialAnswerSource: patch.officialAnswerSource ?? question.officialAnswerSource,
    needsImageReview: patch.needsImageReview ?? question.needsImageReview,
    needsTypeReview: patch.needsTypeReview ?? question.needsTypeReview,
    needsAnswerReview: patch.needsAnswerReview ?? (isAutoGradable ? answer.length === 0 : officialAnswerText.trim().length === 0),
    reviewNote: patch.reviewNote ?? question.reviewNote,
  };
  return patchedQuestion;
}

export function applyAnswerKeyOverlay(questions: QuizQuestion[], drafts: AnswerKeyDraftMap): QuizQuestion[] {
  return questions.map((question) => questionWithPatch(question, drafts[question.id]));
}

export function resolvePublicAsset(path: string): string {
  const base = import.meta.env.BASE_URL.endsWith('/') ? import.meta.env.BASE_URL : `${import.meta.env.BASE_URL}/`;
  return `${base}${path.replace(/^\/+/, '')}`;
}

export function groupQuestionsByChapter(questions: QuizQuestion[]): ChapterQuestionCount[] {
  const map = new Map<string, ChapterQuestionCount>();
  for (const question of questions) {
    const current = map.get(question.chapterId);
    if (current) {
      current.total += 1;
    } else {
      map.set(question.chapterId, {
        chapterId: question.chapterId,
        chapterTitle: question.chapterTitle,
        total: 1,
      });
    }
  }
  return Array.from(map.values()).sort((a, b) => a.chapterId.localeCompare(b.chapterId));
}

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffled<T>(items: T[], seed: number): T[] {
  const random = mulberry32(seed);
  const copy = [...items];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(random() * (index + 1));
    [copy[index], copy[swapIndex]] = [copy[swapIndex], copy[index]];
  }
  return copy;
}

export function selectQuestions(questions: QuizQuestion[], config: QuizConfig, limit = 50): QuizQuestion[] {
  let pool = questions;
  if (config.mode === 'chapter' && config.chapterId) {
    pool = questions.filter((question) => question.chapterId === config.chapterId);
  }
  if (config.mode === 'mistakes' && config.questionIds?.length) {
    const ids = new Set(config.questionIds);
    pool = questions.filter((question) => ids.has(question.id));
  }
  return shuffled(pool, config.seed).slice(0, Math.min(limit, pool.length));
}
