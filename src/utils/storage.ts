import type { AnswerKeyDraftMap, MistakeRecord, QuizAttempt } from './quiz';

const ATTEMPTS_KEY = 'physicsQuizAttempts';
const MISTAKES_KEY = 'physicsQuizMistakes';
const SETTINGS_KEY = 'physicsQuizSettings';
export const ANSWER_KEY_DRAFTS_KEY = 'physicsQuizAnswerKeyDrafts';
const MAX_ATTEMPTS = 200;

function readJson<T>(key: string, fallback: T): T {
  try {
    const value = window.localStorage.getItem(key);
    return value ? (JSON.parse(value) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  window.localStorage.setItem(key, JSON.stringify(value));
}

export function getAttempts(): QuizAttempt[] {
  return readJson<QuizAttempt[]>(ATTEMPTS_KEY, []);
}

export function saveAttempt(attempt: QuizAttempt): QuizAttempt[] {
  const attempts = [attempt, ...getAttempts()].slice(0, MAX_ATTEMPTS);
  writeJson(ATTEMPTS_KEY, attempts);
  return attempts;
}

export function getMistakes(): MistakeRecord[] {
  return readJson<MistakeRecord[]>(MISTAKES_KEY, []);
}

export function getAnswerKeyDrafts(): AnswerKeyDraftMap {
  return readJson<AnswerKeyDraftMap>(ANSWER_KEY_DRAFTS_KEY, {});
}

export function saveAnswerKeyDrafts(drafts: AnswerKeyDraftMap): AnswerKeyDraftMap {
  writeJson(ANSWER_KEY_DRAFTS_KEY, drafts);
  return drafts;
}

export function updateMistakesFromAttempt(attempt: QuizAttempt): MistakeRecord[] {
  const map = new Map(getMistakes().map((record) => [record.questionId, record]));
  for (const result of attempt.results) {
    if (!result.autoGradable || result.pendingAnswer || result.correct) {
      continue;
    }
    const existing = map.get(result.questionId);
    map.set(result.questionId, {
      questionId: result.questionId,
      question: result.question,
      wrongCount: (existing?.wrongCount ?? 0) + 1,
      lastWrongAt: attempt.completedAt,
      lastSelected: result.selected,
    });
  }
  const mistakes = Array.from(map.values()).sort((a, b) => b.lastWrongAt.localeCompare(a.lastWrongAt));
  writeJson(MISTAKES_KEY, mistakes);
  return mistakes;
}

export function clearMistakes(): void {
  window.localStorage.removeItem(MISTAKES_KEY);
}

export function clearQuizStorage(): void {
  window.localStorage.removeItem(ATTEMPTS_KEY);
  window.localStorage.removeItem(MISTAKES_KEY);
  window.localStorage.removeItem(SETTINGS_KEY);
}
