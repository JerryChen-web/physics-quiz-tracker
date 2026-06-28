import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import AppShell from './components/AppShell';
import HomePage from './pages/HomePage';
import type { AnswerKeyDraftMap, MistakeRecord, QuizAttempt, QuizConfig, QuizQuestion } from './utils/quiz';
import { applyAnswerKeyOverlay } from './utils/quiz';
import {
  clearQuizStorage,
  getAnswerKeyDrafts,
  getAttempts,
  getMistakes,
  saveAnswerKeyDrafts,
  saveAttempt,
  updateMistakesFromAttempt,
} from './utils/storage';

type ViewName = 'home' | 'quiz' | 'result' | 'review' | 'stats' | 'answerKey' | 'quickReview';

const QuizPage = lazy(() => import('./pages/QuizPage'));
const ResultPage = lazy(() => import('./pages/ResultPage'));
const ReviewPage = lazy(() => import('./pages/ReviewPage'));
const StatsPage = lazy(() => import('./pages/StatsPage'));
const AnswerKeyPage = lazy(() => import('./pages/AnswerKeyPage'));
const QuickReviewPage = lazy(() => import('./pages/QuickReviewPage'));

function questionsUrl(): string {
  const base = import.meta.env.BASE_URL.endsWith('/') ? import.meta.env.BASE_URL : `${import.meta.env.BASE_URL}/`;
  return `${base}questions.json`;
}

function questionLoadError(reason: unknown): string {
  const detail = reason instanceof Error ? reason.message : String(reason || '未知錯誤');
  return detail.startsWith('題庫載入失敗') ? detail : `題庫載入失敗：${detail}`;
}

function validateQuestions(data: unknown): QuizQuestion[] {
  if (!Array.isArray(data)) {
    throw new Error('questions.json 不是陣列格式');
  }
  return data as QuizQuestion[];
}

export default function App() {
  const [questions, setQuestions] = useState<QuizQuestion[]>([]);
  const [attempts, setAttempts] = useState<QuizAttempt[]>(() => getAttempts());
  const [mistakes, setMistakes] = useState<MistakeRecord[]>(() => getMistakes());
  const [answerKeyDrafts, setAnswerKeyDrafts] = useState<AnswerKeyDraftMap>(() => getAnswerKeyDrafts());
  const [view, setView] = useState<ViewName>('home');
  const [quizConfig, setQuizConfig] = useState<QuizConfig | null>(null);
  const [lastAttempt, setLastAttempt] = useState<QuizAttempt | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    fetch(questionsUrl(), { cache: 'no-store' })
      .then((response) => {
        if (!response.ok) {
          throw new Error(`HTTP ${response.status} ${response.statusText || ''}`.trim());
        }
        return response.json();
      })
      .then(validateQuestions)
      .then((data) => {
        if (alive) {
          setQuestions(data);
          setError(null);
        }
      })
      .catch((reason: unknown) => {
        if (alive) {
          setQuestions([]);
          setError(questionLoadError(reason));
          setView('home');
        }
      })
      .finally(() => {
        if (alive) {
          setLoading(false);
        }
      });
    return () => {
      alive = false;
    };
  }, []);

  const effectiveQuestions = useMemo(
    () => applyAnswerKeyOverlay(questions, answerKeyDrafts),
    [questions, answerKeyDrafts],
  );
  const questionIdsWithMistakes = useMemo(() => mistakes.map((record) => record.questionId), [mistakes]);

  function beginQuiz(config: Omit<QuizConfig, 'seed'>) {
    if (effectiveQuestions.length === 0) {
      setView('home');
      return;
    }
    setQuizConfig({ ...config, seed: Date.now() });
    setView('quiz');
  }

  function handleAttemptComplete(attempt: QuizAttempt) {
    const savedAttempts = saveAttempt(attempt);
    const savedMistakes = updateMistakesFromAttempt(attempt);
    setAttempts(savedAttempts);
    setMistakes(savedMistakes);
    setLastAttempt(attempt);
    setView('result');
  }

  function handleClearRecords() {
    clearQuizStorage();
    setAttempts([]);
    setMistakes([]);
    setLastAttempt(null);
  }

  function handleAnswerKeyDraftsChange(drafts: AnswerKeyDraftMap) {
    setAnswerKeyDrafts(saveAnswerKeyDrafts(drafts));
  }

  return (
    <AppShell
      activeView={view}
      onHome={() => setView('home')}
      onStartRandom={() => beginQuiz({ mode: 'random' })}
      onStats={() => setView('stats')}
      onReview={() => setView('review')}
      onAnswerKey={() => setView('answerKey')}
      onQuickReview={() => setView('quickReview')}
    >
        {view === 'home' && (
          <>
            {loading && <div className="state-panel">載入題庫中...</div>}
            {error && (
              <div className="state-panel error-state">
                <strong>題庫載入失敗</strong>
                <p>{error}</p>
              </div>
            )}
            <HomePage
              questions={effectiveQuestions}
              attempts={attempts}
              mistakes={mistakes}
              onStartRandom={() => beginQuiz({ mode: 'random' })}
              onStartChapter={(chapterId) => beginQuiz({ mode: 'chapter', chapterId })}
              onStartMistakes={() => beginQuiz({ mode: 'mistakes', questionIds: questionIdsWithMistakes })}
              onOpenReview={() => setView('review')}
              onOpenStats={() => setView('stats')}
              onOpenAnswerKey={() => setView('answerKey')}
              onOpenQuickReview={() => setView('quickReview')}
              onClearRecords={handleClearRecords}
            />
          </>
        )}
        {view !== 'home' && (
          <Suspense fallback={<div className="state-panel">載入頁面中...</div>}>
            {!loading && !error && view === 'quiz' && quizConfig && (
              <QuizPage
                questions={effectiveQuestions}
                config={quizConfig}
                onComplete={handleAttemptComplete}
                onCancel={() => setView('home')}
              />
            )}
            {!loading && !error && view === 'result' && lastAttempt && (
              <ResultPage
                attempt={lastAttempt}
                onHome={() => setView('home')}
                onReview={() => setView('review')}
                onStats={() => setView('stats')}
                onRetry={() => beginQuiz({ mode: 'random' })}
              />
            )}
            {!loading && !error && view === 'review' && (
              <ReviewPage
                mistakes={mistakes}
                onStartMistakes={() => beginQuiz({ mode: 'mistakes', questionIds: questionIdsWithMistakes })}
                onPracticeQuestion={(questionId) => beginQuiz({ mode: 'mistakes', questionIds: [questionId] })}
                onClearMistakes={() => {
                  window.localStorage.removeItem('physicsQuizMistakes');
                  setMistakes([]);
                }}
                onHome={() => setView('home')}
              />
            )}
            {!loading && !error && view === 'stats' && (
              <StatsPage attempts={attempts} questions={effectiveQuestions} onHome={() => setView('home')} />
            )}
            {!loading && !error && view === 'answerKey' && (
              <AnswerKeyPage
                questions={questions}
                drafts={answerKeyDrafts}
                onDraftsChange={handleAnswerKeyDraftsChange}
                onHome={() => setView('home')}
              />
            )}
            {!loading && !error && view === 'quickReview' && (
              <QuickReviewPage questions={effectiveQuestions} onHome={() => setView('home')} />
            )}
            {(loading || error) && (
              <div className={error ? 'state-panel error-state' : 'state-panel'}>
                {error || '載入題庫中...'}
              </div>
            )}
          </Suspense>
        )}
    </AppShell>
  );
}
