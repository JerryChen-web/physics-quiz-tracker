import type { ChapterScoreRow } from '../utils/quiz';

interface ChapterStatsProps {
  rows: ChapterScoreRow[];
  compact?: boolean;
}

export default function ChapterStats({ rows, compact = false }: ChapterStatsProps) {
  if (rows.length === 0) {
    return <div className="empty-panel">尚無章節資料</div>;
  }

  return (
    <div className={compact ? 'chapter-stats compact' : 'chapter-stats'}>
      {rows.map((row) => (
        <div className="chapter-stat-row" key={row.chapterId}>
          <div className="chapter-stat-main">
            <strong>{row.chapterTitle}</strong>
            <span>
              {row.correct}/{row.scored}，自行核對 {row.selfCheck}，待補 {row.pending}
            </span>
          </div>
          <div className="chapter-bar-track">
            <div className="chapter-bar-fill" style={{ width: `${Math.min(100, row.accuracy)}%` }} />
          </div>
          <span className="chapter-rate">{row.scored > 0 ? `${row.accuracy.toFixed(1)}%` : '未評分'}</span>
        </div>
      ))}
    </div>
  );
}
