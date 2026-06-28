import type { AnswerKeyDraftMap, AnswerKeyPatch, OfficialAnswerType, QuestionType, QuizQuestion } from './quiz';
import {
  applyAnswerKeyOverlay,
  isAutoGradableQuestion,
  isPendingAnswerQuestion,
  isSelfCheckQuestion,
  normalizeAnswer,
  questionWithPatch,
} from './quiz';

export interface AnswerKeyExportItem {
  id: string;
  type: QuestionType;
  answer: string[];
  isAutoGradable: boolean;
  officialAnswerType: OfficialAnswerType;
  officialAnswerText: string;
  officialAnswerSource: string;
  needsAnswerReview: boolean;
  needsTypeReview: boolean;
  needsImageReview: boolean;
  reviewNote: string;
}

export interface AnswerKeyImportWarning {
  id?: string;
  message: string;
}

export interface AnswerKeyImportResult {
  drafts: AnswerKeyDraftMap;
  appliedCount: number;
  warnings: AnswerKeyImportWarning[];
}

export interface AnswerKeyChapterSummary {
  chapterId: string;
  chapterTitle: string;
  total: number;
  autoGradable: number;
  selfCheck: number;
  pending: number;
  completionRate: number;
}

export interface AnswerKeySummary {
  total: number;
  autoGradable: number;
  selfCheck: number;
  pending: number;
  multiple: number;
  needsImageReview: number;
  needsTypeReview: number;
  needsAnswerReview: number;
  chapters: AnswerKeyChapterSummary[];
}

interface ImportedAnswerItem {
  id?: unknown;
  questionId?: unknown;
  answer?: unknown;
  type?: unknown;
  needsAnswerReview?: unknown;
  isAutoGradable?: unknown;
  officialAnswerType?: unknown;
  officialAnswerText?: unknown;
  officialAnswerSource?: unknown;
  needsImageReview?: unknown;
  needsTypeReview?: unknown;
  reviewNote?: unknown;
}

function isQuestionType(value: unknown): value is QuestionType {
  return value === 'single' || value === 'multiple' || value === 'self_check';
}

function isOfficialAnswerType(value: unknown): value is OfficialAnswerType {
  return (
    value === 'choice' ||
    value === 'text' ||
    value === 'numeric' ||
    value === 'calculation' ||
    value === 'matching' ||
    value === 'drag_drop' ||
    value === 'ordering' ||
    value === 'image_label' ||
    value === 'self_check' ||
    value === 'unknown'
  );
}

function asBoolean(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

export function cleanAnswerKeyPatch(question: QuizQuestion, patch: Partial<AnswerKeyPatch>): AnswerKeyPatch {
  const type = isQuestionType(patch.type) ? patch.type : question.type;
  const isAutoGradable = patch.isAutoGradable ?? (type !== 'self_check' && question.isAutoGradable);
  const normalizedAnswer = normalizeAnswer(patch.answer ?? question.answer);
  const answer = isAutoGradable ? (type === 'single' ? normalizedAnswer.slice(0, 1) : normalizedAnswer) : [];
  const officialAnswerText = patch.officialAnswerText ?? question.officialAnswerText;
  const needsAnswerReview =
    patch.needsAnswerReview ??
    (isAutoGradable ? answer.length === 0 : officialAnswerText.trim().length === 0);

  return {
    answer,
    type: isAutoGradable ? type : 'self_check',
    isAutoGradable,
    officialAnswerType: patch.officialAnswerType ?? (isAutoGradable ? 'choice' : question.officialAnswerType),
    officialAnswerText,
    officialAnswerSource: patch.officialAnswerSource ?? question.officialAnswerSource,
    needsAnswerReview,
    needsImageReview: patch.needsImageReview ?? question.needsImageReview,
    needsTypeReview: isAutoGradable ? patch.needsTypeReview ?? question.needsTypeReview : false,
    reviewNote: patch.reviewNote ?? question.reviewNote ?? '',
    updatedAt: patch.updatedAt || new Date().toISOString(),
  };
}

export function buildAnswerKeyExport(questions: QuizQuestion[], drafts: AnswerKeyDraftMap): AnswerKeyExportItem[] {
  return applyAnswerKeyOverlay(questions, drafts).map((question) => ({
    id: question.id,
    type: question.type,
    answer: question.answer,
    isAutoGradable: question.isAutoGradable,
    officialAnswerType: question.officialAnswerType,
    officialAnswerText: question.officialAnswerText,
    officialAnswerSource: question.officialAnswerSource,
    needsAnswerReview: isPendingAnswerQuestion(question),
    needsTypeReview: question.needsTypeReview,
    needsImageReview: question.needsImageReview,
    reviewNote: question.reviewNote ?? '',
  }));
}

export function buildCorrectedQuestions(questions: QuizQuestion[], drafts: AnswerKeyDraftMap): QuizQuestion[] {
  return questions.map((question) => questionWithPatch(question, drafts[question.id]));
}

export function getAnswerKeySummary(questions: QuizQuestion[], drafts: AnswerKeyDraftMap): AnswerKeySummary {
  const mergedQuestions = buildCorrectedQuestions(questions, drafts);
  const chapterMap = new Map<string, AnswerKeyChapterSummary>();

  for (const question of mergedQuestions) {
    const row =
      chapterMap.get(question.chapterId) ??
      {
        chapterId: question.chapterId,
        chapterTitle: question.chapterTitle,
        total: 0,
        autoGradable: 0,
        selfCheck: 0,
        pending: 0,
        completionRate: 0,
      };

    row.total += 1;
    if (isAutoGradableQuestion(question)) {
      row.autoGradable += 1;
    } else if (isSelfCheckQuestion(question)) {
      row.selfCheck += 1;
    }
    if (isPendingAnswerQuestion(question)) {
      row.pending += 1;
    }
    row.completionRate = row.total > 0 ? Math.round(((row.autoGradable + row.selfCheck) / row.total) * 1000) / 10 : 0;
    chapterMap.set(question.chapterId, row);
  }

  const autoGradable = mergedQuestions.filter(isAutoGradableQuestion).length;
  const selfCheck = mergedQuestions.filter(isSelfCheckQuestion).length;
  const pending = mergedQuestions.filter(isPendingAnswerQuestion).length;

  return {
    total: mergedQuestions.length,
    autoGradable,
    selfCheck,
    pending,
    multiple: mergedQuestions.filter((question) => question.type === 'multiple').length,
    needsImageReview: mergedQuestions.filter((question) => question.needsImageReview).length,
    needsTypeReview: mergedQuestions.filter((question) => question.needsTypeReview).length,
    needsAnswerReview: mergedQuestions.filter((question) => question.needsAnswerReview).length,
    chapters: Array.from(chapterMap.values()).sort((a, b) => a.chapterId.localeCompare(b.chapterId)),
  };
}

function patchFromImportedItem(
  item: ImportedAnswerItem,
  question: QuizQuestion,
  warnings: AnswerKeyImportWarning[],
): AnswerKeyPatch {
  const patch: Partial<AnswerKeyPatch> = {};

  if (isQuestionType(item.type)) {
    patch.type = item.type;
  } else if (item.type !== undefined) {
    warnings.push({ id: question.id, message: '題型不是 single、multiple 或 self_check，已保留目前題型。' });
  }

  if (Array.isArray(item.answer)) {
    patch.answer = item.answer.map(String);
  } else if (item.answer !== undefined) {
    warnings.push({ id: question.id, message: 'answer 不是陣列，已視為未確認答案。' });
    patch.answer = [];
  }

  patch.needsImageReview = asBoolean(item.needsImageReview, question.needsImageReview);
  patch.needsTypeReview = asBoolean(item.needsTypeReview, question.needsTypeReview);
  patch.needsAnswerReview = asBoolean(item.needsAnswerReview, question.needsAnswerReview);

  if (typeof item.isAutoGradable === 'boolean') {
    patch.isAutoGradable = item.isAutoGradable;
  }
  if (isOfficialAnswerType(item.officialAnswerType)) {
    patch.officialAnswerType = item.officialAnswerType;
  } else if (item.officialAnswerType !== undefined) {
    warnings.push({ id: question.id, message: 'officialAnswerType 不在允許清單內，已保留目前值。' });
  }
  if (typeof item.officialAnswerText === 'string') {
    patch.officialAnswerText = item.officialAnswerText;
  }
  if (typeof item.officialAnswerSource === 'string') {
    patch.officialAnswerSource = item.officialAnswerSource;
  }
  if (typeof item.reviewNote === 'string') {
    patch.reviewNote = item.reviewNote;
  }

  return cleanAnswerKeyPatch(question, patch);
}

function collectWrapperItems(payload: unknown): ImportedAnswerItem[] {
  if (Array.isArray(payload)) {
    return payload as ImportedAnswerItem[];
  }

  if (payload && typeof payload === 'object' && Array.isArray((payload as { answers?: unknown }).answers)) {
    return (payload as { answers: ImportedAnswerItem[] }).answers;
  }

  return [];
}

export function parseAnswerKeyImport(payload: unknown, questions: QuizQuestion[]): AnswerKeyImportResult {
  if (!payload || typeof payload !== 'object') {
    throw new Error('answer_key.json 格式錯誤：內容必須是陣列或包含 answers/patches 的物件。');
  }

  const questionMap = new Map(questions.map((question) => [question.id, question]));
  const drafts: AnswerKeyDraftMap = {};
  const warnings: AnswerKeyImportWarning[] = [];
  const items = collectWrapperItems(payload);

  for (const item of items) {
    const id = typeof item.id === 'string' ? item.id : typeof item.questionId === 'string' ? item.questionId : '';
    if (!id) {
      warnings.push({ message: '略過一筆沒有 id/questionId 的資料。' });
      continue;
    }

    const question = questionMap.get(id);
    if (!question) {
      warnings.push({ id, message: '匯入檔含未知題目 id，已略過。' });
      continue;
    }

    drafts[id] = patchFromImportedItem(item, question, warnings);
  }

  if (!Array.isArray(payload) && 'patches' in payload) {
    const patches = (payload as { patches?: unknown }).patches;
    if (patches && typeof patches === 'object' && !Array.isArray(patches)) {
      for (const [id, rawPatch] of Object.entries(patches as Record<string, Partial<AnswerKeyPatch>>)) {
        const question = questionMap.get(id);
        if (!question) {
          warnings.push({ id, message: 'patches 含未知題目 id，已略過。' });
          continue;
        }
        drafts[id] = cleanAnswerKeyPatch(question, rawPatch);
      }
    } else if (patches !== undefined) {
      warnings.push({ message: 'patches 不是物件，已略過。' });
    }
  }

  const appliedCount = Object.keys(drafts).length;
  if (appliedCount === 0) {
    throw new Error('匯入檔沒有可套用到目前題庫的答案資料。');
  }

  return { drafts, appliedCount, warnings };
}

export function formatExportSummary(summary: AnswerKeySummary): string {
  return [
    `可自動評分：${summary.autoGradable} 題`,
    `官方答案自行核對：${summary.selfCheck} 題`,
    `真正待補答案：${summary.pending} 題`,
    `多選題：${summary.multiple} 題`,
    `仍需圖片檢查：${summary.needsImageReview} 題`,
    `仍需題型檢查：${summary.needsTypeReview} 題`,
  ].join('\n');
}
