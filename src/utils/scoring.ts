import type { ChapterScoreRow, QuestionResult, QuizAttempt, QuizQuestion } from './quiz';
import { isAutoGradableQuestion, isPendingAnswerQuestion, isSelfCheckQuestion } from './quiz';

export type AnswerMap = Record<string, string[]>;
export type TimeMap = Record<string, number>;

function normalizeAnswer(answer: string[]): string[] {
  return Array.from(new Set(answer)).sort();
}

export function sameAnswerSet(selected: string[], answer: string[]): boolean {
  const left = normalizeAnswer(selected);
  const right = normalizeAnswer(answer);
  return left.length === right.length && left.every((choice, index) => choice === right[index]);
}

function buildChapterBreakdown(results: QuestionResult[]): ChapterScoreRow[] {
  const map = new Map<string, ChapterScoreRow>();
  for (const result of results) {
    const { question } = result;
    const row =
      map.get(question.chapterId) ??
      {
        chapterId: question.chapterId,
        chapterTitle: question.chapterTitle,
        total: 0,
        scored: 0,
        correct: 0,
        wrong: 0,
        selfCheck: 0,
        pending: 0,
        accuracy: 0,
      };

    row.total += 1;
    if (result.pendingAnswer) {
      row.pending += 1;
    } else if (result.selfCheck) {
      row.selfCheck += 1;
    } else if (result.autoGradable) {
      row.scored += 1;
      if (result.correct) {
        row.correct += 1;
      } else {
        row.wrong += 1;
      }
    }
    row.accuracy = row.scored > 0 ? Math.round((row.correct / row.scored) * 1000) / 10 : 0;
    map.set(question.chapterId, row);
  }
  return Array.from(map.values()).sort((a, b) => a.chapterId.localeCompare(b.chapterId));
}

export function scoreQuizAttempt(
  questions: QuizQuestion[],
  answers: AnswerMap,
  times: TimeMap,
  startedAtMs: number,
  completedAtMs: number,
): QuizAttempt {
  const results: QuestionResult[] = questions.map((question) => {
    const pendingAnswer = isPendingAnswerQuestion(question);
    const autoGradable = isAutoGradableQuestion(question);
    const selfCheck = isSelfCheckQuestion(question);
    const selected = autoGradable ? normalizeAnswer(answers[question.id] ?? []) : answers[question.id] ?? [];
    return {
      questionId: question.id,
      question,
      selected,
      correct: autoGradable && sameAnswerSet(selected, question.answer),
      answered: selected.length > 0,
      autoGradable,
      selfCheck,
      pendingAnswer,
      timeSpentSec: Math.max(0, Math.round(times[question.id] ?? 0)),
    };
  });

  const scoredQuestions = results.filter((result) => result.autoGradable).length;
  const correctCount = results.filter((result) => result.autoGradable && result.correct).length;
  const wrongCount = results.filter((result) => result.autoGradable && !result.correct).length;
  const unansweredCount = results.filter((result) => !result.answered).length;
  const pendingAnswerQuestions = results.filter((result) => result.pendingAnswer).length;
  const selfCheckQuestions = results.filter((result) => result.selfCheck).length;
  const totalTimeSec = Math.max(0, Math.round((completedAtMs - startedAtMs) / 1000));

  return {
    id: `attempt_${completedAtMs}`,
    startedAt: new Date(startedAtMs).toISOString(),
    completedAt: new Date(completedAtMs).toISOString(),
    totalTimeSec,
    averageTimeSec: questions.length > 0 ? Math.round(totalTimeSec / questions.length) : 0,
    questionCount: questions.length,
    score: scoredQuestions > 0 ? Math.round((correctCount / scoredQuestions) * 1000) / 10 : 0,
    correctCount,
    wrongCount,
    unansweredCount,
    pendingAnswerQuestions,
    selfCheckQuestions,
    scoredQuestions,
    chapterBreakdown: buildChapterBreakdown(results),
    results,
  };
}
