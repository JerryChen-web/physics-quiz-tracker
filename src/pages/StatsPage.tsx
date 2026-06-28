import { useMemo } from 'react';
import EmptyState from '../components/EmptyState';
import SecondaryButton from '../components/SecondaryButton';
import StatCard from '../components/StatCard';
import TrendChart from '../components/TrendChart';
import type { QuizAttempt, QuizQuestion } from '../utils/quiz';
import { getQuestionBankSummary, isSelfCheckQuestion } from '../utils/quiz';
import { formatDateTime, formatDuration } from '../utils/time';

interface StatsPageProps {
  attempts: QuizAttempt[];
  questions: QuizQuestion[];
  onHome: () => void;
}

interface ChapterPerformanceRow {
  chapterId: string;
  chapterTitle: string;
  answered: number;
  scored: number;
  correct: number;
  selfCheck: number;
  pending: number;
  totalTimeSec: number;
  accuracy: number;
  averageTimeSec: number;
}

export default function StatsPage({ attempts, questions, onHome }: StatsPageProps) {
  const aggregateRows = useMemo<ChapterPerformanceRow[]>(() => {
    const map = new Map<string, ChapterPerformanceRow>();
    for (const attempt of attempts) {
      for (const result of attempt.results) {
        const question = result.question;
        const current =
          map.get(question.chapterId) ??
          {
            chapterId: question.chapterId,
            chapterTitle: question.chapterTitle,
            answered: 0,
            scored: 0,
            correct: 0,
            selfCheck: 0,
            pending: 0,
            totalTimeSec: 0,
            accuracy: 0,
            averageTimeSec: 0,
          };
        current.answered += 1;
        current.totalTimeSec += result.timeSpentSec;
        const autoGradable = result.autoGradable ?? (!result.pendingAnswer && result.question.isAutoGradable !== false);
        const selfCheck = result.selfCheck ?? isSelfCheckQuestion(result.question);
        if (result.pendingAnswer) {
          current.pending += 1;
        } else if (selfCheck) {
          current.selfCheck += 1;
        } else if (autoGradable) {
          current.scored += 1;
          if (result.correct) {
            current.correct += 1;
          }
        }
        current.accuracy = current.scored > 0 ? Math.round((current.correct / current.scored) * 1000) / 10 : 0;
        current.averageTimeSec = current.answered > 0 ? Math.round(current.totalTimeSec / current.answered) : 0;
        map.set(question.chapterId, current);
      }
    }
    return Array.from(map.values()).sort((a, b) => a.chapterId.localeCompare(b.chapterId));
  }, [attempts]);

  const highestScore = attempts.length > 0 ? Math.max(...attempts.map((attempt) => attempt.score)) : 0;
  const averageScore =
    attempts.length > 0
      ? attempts.reduce((sum, attempt) => sum + attempt.score, 0) / attempts.length
      : 0;
  const totalAnswered = attempts.reduce((sum, attempt) => sum + attempt.questionCount, 0);
  const averageTime =
    totalAnswered > 0
      ? Math.round(attempts.reduce((sum, attempt) => sum + attempt.totalTimeSec, 0) / totalAnswered)
      : 0;
  const totalWrong = attempts.reduce((sum, attempt) => sum + attempt.wrongCount, 0);
  const selfCheckCompleted = attempts.reduce(
    (sum, attempt) =>
      sum + attempt.results.filter((result) => (result.selfCheck ?? isSelfCheckQuestion(result.question)) && result.answered).length,
    0,
  );
  const questionSummary = useMemo(() => getQuestionBankSummary(questions), [questions]);
  const recent = attempts.slice(0, 5);

  return (
    <div className="page-stack stats-page">
      <section className="page-hero compact">
        <div>
          <p className="eyebrow">作答統計</p>
          <h1>Learning Dashboard</h1>
          <p>用歷次測驗分數、時間與錯題曲線觀察複習狀態。</p>
        </div>
        <SecondaryButton onClick={onHome}>
          首頁
        </SecondaryButton>
      </section>

      <section className="summary-grid">
        <StatCard label="歷史最高分" value={highestScore.toFixed(1)} helper="已評分題目" tone="primary" />
        <StatCard label="平均分數" value={averageScore.toFixed(1)} helper={`${attempts.length} 次測驗`} />
        <StatCard label="累積測驗次數" value={attempts.length} helper="本機紀錄" />
        <StatCard label="累積作答題數" value={totalAnswered} helper={`題庫 ${questions.length} 題`} />
        <StatCard label="自行核對完成" value={selfCheckCompleted} helper="歷次 self-check 題" />
        <StatCard label="真正待補答案" value={questionSummary.pending} helper="目前題庫" tone={questionSummary.pending > 0 ? 'warning' : 'success'} />
        <StatCard label="平均每題時間" value={formatDuration(averageTime)} helper="歷次平均" tone="warning" />
        <StatCard label="累積錯題數" value={totalWrong} helper="只計已評分錯題" tone="danger" />
      </section>

      <section className="content-section">
        <div className="section-heading">
          <h2>趨勢曲線</h2>
          <span>{attempts.length} 次</span>
        </div>
        {attempts.length === 0 ? (
          <EmptyState title="尚無測驗紀錄" message="完成一次隨機 50 題後，這裡會自動建立學習趨勢。" />
        ) : (
          <div className="chart-grid">
            <TrendChart attempts={attempts} metric="score" title="自動評分成績曲線" />
            <TrendChart attempts={attempts} metric="totalTimeMin" title="總作答時間曲線" />
            <TrendChart attempts={attempts} metric="avgTimeSec" title="平均每題時間曲線" />
            <TrendChart attempts={attempts} metric="wrong" title="錯題數曲線" />
            <TrendChart attempts={attempts} metric="selfCheck" title="自行核對完成數" />
          </div>
        )}
      </section>

      {aggregateRows.length > 0 && (
        <section className="content-section">
          <div className="section-heading">
            <h2>章節表現</h2>
            <span>{aggregateRows.length} 章</span>
          </div>
          <div className="performance-table">
            {aggregateRows.map((row) => {
              const status =
                row.scored === 0
                  ? row.selfCheck > 0
                    ? '自行核對'
                    : '待補答案'
                  : row.accuracy >= 80
                    ? '穩定'
                    : row.accuracy >= 60
                      ? '可加強'
                      : '重點複習';
              return (
                <article className="performance-row" key={row.chapterId}>
                  <div>
                    <strong>{row.chapterTitle}</strong>
                    <span>{row.chapterId}</span>
                  </div>
                  <span>{row.answered} 題</span>
                  <span>自行核對 {row.selfCheck}</span>
                  <span>{row.scored > 0 ? `${row.accuracy.toFixed(1)}%` : '未評分'}</span>
                  <span>{formatDuration(row.averageTimeSec)}</span>
                  <span className={row.scored === 0 ? 'status-pill pending' : 'status-pill ready'}>{status}</span>
                </article>
              );
            })}
          </div>
        </section>
      )}

      <section className="content-section">
        <div className="section-heading">
          <h2>最近 5 次測驗</h2>
        </div>
        {recent.length === 0 ? (
          <EmptyState title="尚無測驗紀錄" message="先完成一次測驗，這裡會顯示最近作答結果。" />
        ) : (
          <div className="result-list">
            {recent.map((attempt) => (
              <div className="result-row" key={attempt.id}>
                <strong>{formatDateTime(attempt.completedAt)}</strong>
                <span>
                  {attempt.score.toFixed(1)} 分，{attempt.questionCount} 題，{formatDuration(attempt.totalTimeSec)}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
