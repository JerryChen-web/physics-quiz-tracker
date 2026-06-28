import { useMemo, useState } from 'react';
import EmptyState from '../components/EmptyState';
import ImageModal from '../components/ImageModal';
import PrimaryButton from '../components/PrimaryButton';
import SecondaryButton from '../components/SecondaryButton';
import StatCard from '../components/StatCard';
import type { MistakeRecord } from '../utils/quiz';
import { resolvePublicAsset } from '../utils/quiz';
import { formatDateTime } from '../utils/time';

interface ReviewPageProps {
  mistakes: MistakeRecord[];
  onStartMistakes: () => void;
  onPracticeQuestion: (questionId: string) => void;
  onClearMistakes: () => void;
  onHome: () => void;
}

export default function ReviewPage({
  mistakes,
  onStartMistakes,
  onPracticeQuestion,
  onClearMistakes,
  onHome,
}: ReviewPageProps) {
  const [preview, setPreview] = useState<MistakeRecord | null>(null);
  const mostWrongChapter = useMemo(() => {
    const map = new Map<string, { title: string; count: number }>();
    for (const record of mistakes) {
      const current = map.get(record.question.chapterId) ?? { title: record.question.chapterTitle, count: 0 };
      current.count += record.wrongCount;
      map.set(record.question.chapterId, current);
    }
    return Array.from(map.values()).sort((a, b) => b.count - a.count)[0];
  }, [mistakes]);

  function clearMistakes() {
    if (window.confirm('確定清除錯題紀錄？')) {
      onClearMistakes();
    }
  }

  return (
    <div className="page-stack review-page">
      <section className="page-hero compact">
        <div>
          <p className="eyebrow">錯題複習</p>
          <h1>Review Notebook</h1>
          <p>整理歷次測驗中答錯的題目，優先回頭練習高頻錯誤章節。</p>
        </div>
        <div className="result-actions">
          <SecondaryButton onClick={onHome}>
            首頁
          </SecondaryButton>
          <PrimaryButton onClick={onStartMistakes} disabled={mistakes.length === 0}>
            只練習錯題
          </PrimaryButton>
          <SecondaryButton tone="danger" onClick={clearMistakes} disabled={mistakes.length === 0}>
            清除錯題
          </SecondaryButton>
        </div>
      </section>

      <section className="summary-grid">
        <StatCard label="錯題總數" value={mistakes.length} helper="目前錯題本" tone="danger" />
        <StatCard label="最常錯章節" value={mostWrongChapter?.title ?? '無'} helper={mostWrongChapter ? `${mostWrongChapter.count} 次錯誤` : '完成測驗後建立'} />
        <StatCard
          label="累積錯誤次數"
          value={mistakes.reduce((sum, record) => sum + record.wrongCount, 0)}
          helper="同一題可累計"
          tone="warning"
        />
      </section>

      {mistakes.length === 0 ? (
        <EmptyState title="目前沒有錯題紀錄，完成一次測驗後會自動建立。" />
      ) : (
        <div className="review-list">
          {mistakes.map((record) => (
            <article className="review-card" key={record.questionId}>
              <div>
                <span className="status-pill wrong">錯 {record.wrongCount} 次</span>
                <h2>{record.question.questionText}</h2>
                <p>{record.question.chapterTitle}</p>
              </div>
              <div className="review-card-meta">
                <span>最近錯誤時間：{formatDateTime(record.lastWrongAt)}</span>
                <span>上次選擇：{record.lastSelected.join(', ') || '未作答'}</span>
                <SecondaryButton size="small" onClick={() => onPracticeQuestion(record.questionId)}>
                  練習此題
                </SecondaryButton>
                <SecondaryButton size="small" onClick={() => setPreview(record)}>
                  查看題目
                </SecondaryButton>
              </div>
            </article>
          ))}
        </div>
      )}

      {preview && (
        <ImageModal
          src={resolvePublicAsset(preview.question.questionImage)}
          alt={preview.question.questionText}
          title={preview.question.chapterTitle}
          onClose={() => setPreview(null)}
        >
          <div className="preview-answer-grid">
            <span>錯誤次數：{preview.wrongCount}</span>
            <span>上次選擇：{preview.lastSelected.join(', ') || '未作答'}</span>
            <span>最近錯誤：{formatDateTime(preview.lastWrongAt)}</span>
          </div>
        </ImageModal>
      )}
    </div>
  );
}
