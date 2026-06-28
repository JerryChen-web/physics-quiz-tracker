import SecondaryButton from './SecondaryButton';

interface ChapterCardProps {
  chapterId: string;
  chapterTitle: string;
  total: number;
  pending: number;
  onPractice: () => void;
}

function splitChapterTitle(title: string): { lab: string; topic: string } {
  const match = title.match(/^(Lab[\d&]+)\s*(.*)$/i);
  if (!match) {
    return { lab: 'Practice', topic: title };
  }
  return { lab: match[1], topic: match[2] || title };
}

export default function ChapterCard({ chapterId, chapterTitle, total, pending, onPractice }: ChapterCardProps) {
  const { lab, topic } = splitChapterTitle(chapterTitle);
  const status = pending === 0 ? '可練習' : pending === total ? '真正待補' : '部分待補';

  return (
    <article className="chapter-card">
      <div className="chapter-card-top">
        <span className="chapter-lab">{lab}</span>
        <span className={pending === 0 ? 'status-pill ready' : 'status-pill pending'}>{status}</span>
      </div>
      <h3>{topic}</h3>
      <p>{chapterId}</p>
      <div className="chapter-card-bottom">
        <strong>{total} 題</strong>
        <SecondaryButton size="small" onClick={onPractice}>
          練習本章
        </SecondaryButton>
      </div>
    </article>
  );
}
