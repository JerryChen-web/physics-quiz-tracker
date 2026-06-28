import {
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import EmptyState from './EmptyState';
import type { QuizAttempt } from '../utils/quiz';
import { isSelfCheckQuestion } from '../utils/quiz';
import { formatDateTime } from '../utils/time';

type TrendMetric = 'score' | 'totalTimeMin' | 'avgTimeSec' | 'wrong' | 'selfCheck';

interface TrendChartProps {
  attempts: QuizAttempt[];
  metric: TrendMetric;
  title: string;
}

const metricConfig: Record<TrendMetric, { label: string; color: string; suffix: string }> = {
  score: { label: '成績', color: '#2f5f5b', suffix: ' 分' },
  totalTimeMin: { label: '總時間', color: '#9a6b3f', suffix: ' 分' },
  avgTimeSec: { label: '平均每題', color: '#3f7d5c', suffix: ' 秒' },
  wrong: { label: '錯題數', color: '#b94a48', suffix: ' 題' },
  selfCheck: { label: '自行核對', color: '#6d6a2e', suffix: ' 題' },
};

export default function TrendChart({ attempts, metric, title }: TrendChartProps) {
  const data = attempts
    .slice()
    .reverse()
    .map((attempt, index) => ({
      name: `${index + 1}`,
      date: formatDateTime(attempt.completedAt),
      score: attempt.score,
      totalTimeMin: Math.round((attempt.totalTimeSec / 60) * 10) / 10,
      avgTimeSec: attempt.averageTimeSec,
      wrong: attempt.wrongCount,
      selfCheck: attempt.results.filter((result) => (result.selfCheck ?? isSelfCheckQuestion(result.question)) && result.answered).length,
    }));
  const config = metricConfig[metric];

  if (data.length === 0) {
    return <EmptyState title="尚無測驗紀錄" />;
  }

  return (
    <div className="chart-shell">
      <div className="chart-title">
        <strong>{title}</strong>
        <span>{config.label}</span>
      </div>
      <ResponsiveContainer width="100%" height={240}>
        <LineChart data={data} margin={{ top: 16, right: 18, bottom: 8, left: -14 }}>
          <XAxis dataKey="name" tick={{ fill: '#756f65', fontSize: 12 }} axisLine={false} tickLine={false} />
          <YAxis tick={{ fill: '#756f65', fontSize: 12 }} axisLine={false} tickLine={false} />
          <Tooltip
            contentStyle={{ border: '1px solid #ded6c9', borderRadius: 8, background: '#fffdf8' }}
            labelFormatter={(label) => data.find((item) => item.name === String(label))?.date ?? String(label)}
            formatter={(value) => [`${Number(value).toFixed(metric === 'score' ? 1 : 0)}${config.suffix}`, config.label]}
          />
          <Line
            type="monotone"
            dataKey={metric}
            name={config.label}
            stroke={config.color}
            strokeWidth={3}
            dot={{ r: 3, strokeWidth: 2, fill: '#fffdf8' }}
            activeDot={{ r: 5 }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
