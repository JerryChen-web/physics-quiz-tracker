import { useMemo } from 'react';
import EmptyState from '../components/EmptyState';
import SecondaryButton from '../components/SecondaryButton';
import type { QuizQuestion } from '../utils/quiz';
import { groupQuestionsByChapter } from '../utils/quiz';

export interface QuickReviewNote {
  chapterId: string;
  title: string;
  keyPoints: string[];
  formulas: string[];
  commonMistakes: string[];
}

interface QuickReviewPageProps {
  questions: QuizQuestion[];
  onHome: () => void;
}

const QUICK_REVIEW_NOTES: QuickReviewNote[] = [];

export default function QuickReviewPage({ questions, onHome }: QuickReviewPageProps) {
  const chapters = useMemo(() => groupQuestionsByChapter(questions), [questions]);
  const notesByChapter = useMemo(
    () => new Map(QUICK_REVIEW_NOTES.map((note) => [note.chapterId, note])),
    [],
  );

  return (
    <div className="page-stack quick-review-page">
      <section className="page-hero compact">
        <div>
          <p className="eyebrow">考前速讀</p>
          <h1>Quick Review</h1>
          <p>依 Lab 快速瀏覽重點筆記。此頁只提供架構，不會在沒有來源資料時自行編寫教材內容。</p>
        </div>
        <SecondaryButton onClick={onHome}>回首頁</SecondaryButton>
      </section>

      {chapters.length === 0 ? (
        <EmptyState title="尚未載入章節" message="題庫載入後會依章節顯示速讀筆記區塊。" />
      ) : (
        <section className="quick-review-grid" aria-label="考前速讀章節">
          {chapters.map((chapter) => {
            const note = notesByChapter.get(chapter.chapterId);
            const hasContent =
              note &&
              (note.keyPoints.length > 0 || note.formulas.length > 0 || note.commonMistakes.length > 0);

            return (
              <article className="quick-review-card" key={chapter.chapterId}>
                <div>
                  <span className="chapter-lab">{chapter.chapterId}</span>
                  <h2>{note?.title ?? chapter.chapterTitle}</h2>
                  <p>{chapter.total} 題</p>
                </div>
                {!hasContent ? (
                  <p className="quick-review-placeholder">
                    此章節速讀筆記尚未建立，可之後從講義或課本補充。
                  </p>
                ) : (
                  <div className="quick-review-notes">
                    <QuickReviewList title="重點" items={note.keyPoints} />
                    <QuickReviewList title="公式" items={note.formulas} />
                    <QuickReviewList title="常見錯誤" items={note.commonMistakes} />
                  </div>
                )}
              </article>
            );
          })}
        </section>
      )}
    </div>
  );
}

function QuickReviewList({ title, items }: { title: string; items: string[] }) {
  if (items.length === 0) {
    return null;
  }

  return (
    <section>
      <h3>{title}</h3>
      <ul>
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </section>
  );
}
