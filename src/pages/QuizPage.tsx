import { useMemo, useRef, useState } from 'react';
import ImageModal from '../components/ImageModal';
import PrimaryButton from '../components/PrimaryButton';
import ProgressBar from '../components/ProgressBar';
import QuestionCard from '../components/QuestionCard';
import SecondaryButton from '../components/SecondaryButton';
import Timer from '../components/Timer';
import type { QuizAttempt, QuizConfig, QuizQuestion } from '../utils/quiz';
import {
  SELF_CHECK_DONE_CHOICE,
  isPendingAnswerQuestion,
  isSelfCheckQuestion,
  resolvePublicAsset,
  selectQuestions,
} from '../utils/quiz';
import { type AnswerMap, scoreQuizAttempt, type TimeMap } from '../utils/scoring';

interface QuizPageProps {
  questions: QuizQuestion[];
  config: QuizConfig;
  onComplete: (attempt: QuizAttempt) => void;
  onCancel: () => void;
}

export default function QuizPage({ questions, config, onComplete, onCancel }: QuizPageProps) {
  const sessionQuestions = useMemo(() => selectQuestions(questions, config, 50), [questions, config]);
  const [answers, setAnswers] = useState<AnswerMap>({});
  const [timeByQuestion, setTimeByQuestion] = useState<TimeMap>({});
  const [index, setIndex] = useState(0);
  const [zoomedImage, setZoomedImage] = useState<QuizQuestion | null>(null);
  const [startedAt] = useState(Date.now());
  const enteredAtRef = useRef(Date.now());
  const current = sessionQuestions[index];

  function commitCurrentTime(): TimeMap {
    if (!current) {
      return timeByQuestion;
    }
    const elapsed = (Date.now() - enteredAtRef.current) / 1000;
    const next = {
      ...timeByQuestion,
      [current.id]: (timeByQuestion[current.id] ?? 0) + elapsed,
    };
    setTimeByQuestion(next);
    enteredAtRef.current = Date.now();
    return next;
  }

  function moveTo(nextIndex: number) {
    commitCurrentTime();
    setIndex(Math.max(0, Math.min(sessionQuestions.length - 1, nextIndex)));
  }

  function selectChoice(choice: string) {
    if (!current) {
      return;
    }
    setAnswers((previous) => {
      const selected = previous[current.id] ?? [];
      if (current.type === 'self_check') {
        return {
          ...previous,
          [current.id]: selected.includes(SELF_CHECK_DONE_CHOICE) ? [] : [SELF_CHECK_DONE_CHOICE],
        };
      }
      if (current.type === 'multiple') {
        const nextSelected = selected.includes(choice)
          ? selected.filter((item) => item !== choice)
          : [...selected, choice].sort();
        return { ...previous, [current.id]: nextSelected };
      }
      return { ...previous, [current.id]: selected[0] === choice ? [] : [choice] };
    });
  }

  function submitQuiz() {
    const finalTimes = commitCurrentTime();
    const unanswered = sessionQuestions.filter((question) => (answers[question.id] ?? []).length === 0).length;
    if (unanswered > 0 && !window.confirm(`還有 ${unanswered} 題尚未作答，確定交卷？`)) {
      return;
    }
    onComplete(scoreQuizAttempt(sessionQuestions, answers, finalTimes, startedAt, Date.now()));
  }

  if (sessionQuestions.length === 0 || !current) {
    return (
      <div className="state-panel">
        <p>沒有可練習的題目。</p>
        <SecondaryButton onClick={onCancel}>
          回首頁
        </SecondaryButton>
      </div>
    );
  }

  const selected = answers[current.id] ?? [];
  const answeredCount = sessionQuestions.filter((question) => (answers[question.id] ?? []).length > 0).length;
  const unansweredCount = sessionQuestions.length - answeredCount;
  const currentIsSelfCheck = isSelfCheckQuestion(current);
  const currentIsPending = isPendingAnswerQuestion(current);
  const answerReminder = current.type === 'self_check'
    ? selected.includes(SELF_CHECK_DONE_CHOICE)
      ? '已標記自行作答'
      : '本題尚未標記'
    : selected.length === 0
      ? '本題尚未作答'
      : `已選擇 ${selected.join(', ')}`;

  return (
    <div className="quiz-page">
      <section className="quiz-status-bar" aria-label="測驗資訊">
        <div className="quiz-status-main">
          <SecondaryButton size="small" onClick={onCancel}>
            離開測驗
          </SecondaryButton>
          <div>
            <strong>
              第 {index + 1} 題 / 共 {sessionQuestions.length} 題
            </strong>
            <span>{current.chapterTitle}</span>
            {currentIsSelfCheck && <span className="status-pill self-check inline-status">自行核對</span>}
            {currentIsPending && <span className="status-pill pending inline-status">待補答案</span>}
          </div>
        </div>
        <div className="quiz-status-time">
          <span>計時</span>
          <Timer startedAt={startedAt} />
        </div>
        <ProgressBar current={index + 1} total={sessionQuestions.length} />
      </section>

      <section className="question-jump-strip" aria-label="題號導覽">
        <div>
          已作答 {answeredCount} 題，尚未作答 {unansweredCount} 題
        </div>
        <div className="question-jump-grid">
          {sessionQuestions.map((question, questionIndex) => (
            <button
              className={[
                'jump-dot',
                questionIndex === index ? 'is-current' : '',
                (answers[question.id] ?? []).length > 0 ? 'is-answered' : '',
              ]
                .filter(Boolean)
                .join(' ')}
              type="button"
              key={question.id}
              onClick={() => moveTo(questionIndex)}
            >
              {questionIndex + 1}
            </button>
          ))}
        </div>
      </section>

      <section className="quiz-main" aria-label="題目">
        <QuestionCard
          question={current}
          selected={selected}
          onChoice={selectChoice}
          onImageOpen={() => setZoomedImage(current)}
        />
        <div className="quiz-footer">
          <p className={selected.length === 0 ? 'answer-reminder is-unanswered' : 'answer-reminder'}>
            {answerReminder}
          </p>
          <div className="quiz-controls">
            <SecondaryButton onClick={() => moveTo(index - 1)} disabled={index === 0}>
            上一題
            </SecondaryButton>
            {index < sessionQuestions.length - 1 ? (
            <PrimaryButton onClick={() => moveTo(index + 1)}>
              下一題
            </PrimaryButton>
            ) : (
            <PrimaryButton onClick={submitQuiz}>
              交卷
            </PrimaryButton>
            )}
          </div>
        </div>
      </section>

      {zoomedImage && (
        <ImageModal
          src={resolvePublicAsset(zoomedImage.questionImage)}
          alt={zoomedImage.questionText}
          title={zoomedImage.chapterTitle}
          onClose={() => setZoomedImage(null)}
        />
      )}
    </div>
  );
}
