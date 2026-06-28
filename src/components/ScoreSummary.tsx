import StatCard from './StatCard';
import type { QuizAttempt } from '../utils/quiz';
import { formatDuration } from '../utils/time';

interface ScoreSummaryProps {
  attempt: QuizAttempt;
}

export default function ScoreSummary({ attempt }: ScoreSummaryProps) {
  return (
    <section className="summary-grid" aria-label="本次測驗摘要">
      <StatCard label="分數" value={attempt.score.toFixed(1)} helper="已評分題目" tone="primary" />
      <StatCard label="可自動評分" value={attempt.scoredQuestions} helper="納入分數" tone="success" />
      <StatCard label="自動答對" value={attempt.correctCount} helper={`${attempt.scoredQuestions} 題納入評分`} tone="success" />
      <StatCard label="自動答錯" value={attempt.wrongCount} helper="只計可評分題" tone="danger" />
      <StatCard label="官方答案自行核對" value={attempt.selfCheckQuestions} helper="不納入分數" />
      <StatCard label="未作答" value={attempt.unansweredCount} helper="交卷時空白" tone="warning" />
      <StatCard label="真正待補答案" value={attempt.pendingAnswerQuestions} helper="缺官方答案文字" />
      <StatCard label="總時間" value={formatDuration(attempt.totalTimeSec)} helper={`${attempt.questionCount} 題`} />
      <StatCard label="平均每題" value={formatDuration(attempt.averageTimeSec)} helper="整份測驗平均" />
    </section>
  );
}
