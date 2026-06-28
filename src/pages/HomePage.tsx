import { useMemo } from 'react';
import ChapterCard from '../components/ChapterCard';
import NoticeBanner from '../components/NoticeBanner';
import PrimaryButton from '../components/PrimaryButton';
import SecondaryButton from '../components/SecondaryButton';
import StatCard from '../components/StatCard';
import type { MistakeRecord, QuizAttempt, QuizQuestion } from '../utils/quiz';
import { getQuestionBankSummary, groupQuestionsByChapter, isPendingAnswerQuestion } from '../utils/quiz';

interface HomePageProps {
  questions: QuizQuestion[];
  attempts: QuizAttempt[];
  mistakes: MistakeRecord[];
  onStartRandom: () => void;
  onStartChapter: (chapterId: string) => void;
  onStartMistakes: () => void;
  onOpenReview: () => void;
  onOpenStats: () => void;
  onOpenAnswerKey: () => void;
  onOpenQuickReview: () => void;
  onClearRecords: () => void;
}

export default function HomePage({
  questions,
  attempts,
  mistakes,
  onStartRandom,
  onStartChapter,
  onStartMistakes,
  onOpenReview,
  onOpenStats,
  onOpenAnswerKey,
  onOpenQuickReview,
  onClearRecords,
}: HomePageProps) {
  const chapters = useMemo(() => groupQuestionsByChapter(questions), [questions]);
  const summary = useMemo(() => getQuestionBankSummary(questions), [questions]);
  const pendingByChapter = useMemo(() => {
    const map = new Map<string, number>();
    for (const question of questions) {
      if (isPendingAnswerQuestion(question)) {
        map.set(question.chapterId, (map.get(question.chapterId) ?? 0) + 1);
      }
    }
    return map;
  }, [questions]);

  function clearRecords() {
    if (window.confirm('確定清除本機作答紀錄與錯題紀錄？')) {
      onClearRecords();
    }
  }

  return (
    <div className="page-stack home-page">
      <section className="home-hero">
        <div className="hero-copy">
          <p className="eyebrow">普通物理實驗自我測驗</p>
          <h1>Physics Quiz Tracker</h1>
          <p className="hero-subtitle">以 50 題隨機測驗、作答時間與錯題追蹤，量化每次複習表現。</p>
        </div>
        <div className="hero-action-panel" aria-label="快速開始">
          <PrimaryButton onClick={onStartRandom} disabled={questions.length === 0}>
            開始隨機 50 題
          </PrimaryButton>
          <SecondaryButton onClick={onOpenStats}>
            查看統計
          </SecondaryButton>
          <SecondaryButton onClick={onOpenReview}>
            錯題複習
          </SecondaryButton>
          <span>本機紀錄會保留在這台裝置，方便長期追蹤複習狀態。</span>
        </div>
      </section>

      <section className="summary-grid">
        <StatCard label="題庫總題數" value={summary.total} helper="目前可抽題範圍" tone="primary" />
        <StatCard label="可自動評分" value={summary.autoGradable} helper={`${chapters.length} 個單元`} tone="success" />
        <StatCard label="官方答案自行核對" value={summary.selfCheck} helper="交卷後顯示標準答案" />
        <StatCard label="真正待補答案" value={summary.pending} helper="缺官方答案文字" tone={summary.pending > 0 ? 'warning' : 'success'} />
        <StatCard label="圖片待檢查" value={summary.needsImageReview} helper="需人工確認題卡" tone={summary.needsImageReview > 0 ? 'warning' : 'success'} />
        <StatCard label="錯題紀錄" value={mistakes.length} helper={`${attempts.length} 次本機測驗`} tone="warning" />
      </section>

      {summary.pending > 0 && (
        <NoticeBanner variant="warning">
          目前有 {summary.pending} 題尚未建立官方答案文字，仍可進行流程測試與看題練習。
        </NoticeBanner>
      )}

      <section className="utility-strip" aria-label="複習工具">
        <div>
          <strong>複習工具</strong>
          <span>可直接抽錯題，或清除這台裝置上的練習紀錄。</span>
        </div>
        <div className="utility-actions">
          <SecondaryButton onClick={onStartMistakes} disabled={mistakes.length === 0}>
            開始錯題練習
          </SecondaryButton>
          <SecondaryButton tone="danger" onClick={clearRecords}>
            清除本機紀錄
          </SecondaryButton>
          <SecondaryButton onClick={onOpenAnswerKey}>
            答案校正
          </SecondaryButton>
          <SecondaryButton onClick={onOpenQuickReview}>
            考前速讀
          </SecondaryButton>
        </div>
      </section>

      <section className="chapter-list-section">
        <div className="section-heading">
          <h2>章節列表</h2>
          <span>{questions.length} 題</span>
        </div>
        <div className="chapter-grid">
          {chapters.map((chapter) => (
            <ChapterCard
              key={chapter.chapterId}
              chapterId={chapter.chapterId}
              chapterTitle={chapter.chapterTitle}
              total={chapter.total}
              pending={pendingByChapter.get(chapter.chapterId) ?? 0}
              onPractice={() => onStartChapter(chapter.chapterId)}
            />
          ))}
        </div>
      </section>
    </div>
  );
}
