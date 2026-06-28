interface HeaderProps {
  activeView: string;
  onHome: () => void;
  onStartRandom: () => void;
  onStats: () => void;
  onReview: () => void;
  onAnswerKey: () => void;
  onQuickReview: () => void;
}

export default function Header({
  activeView,
  onHome,
  onStartRandom,
  onStats,
  onReview,
  onAnswerKey,
  onQuickReview,
}: HeaderProps) {
  return (
    <header className="site-header">
      <button className="brand-button" type="button" onClick={onHome} aria-label="回首頁">
        <span className="brand-mark">P</span>
        <span className="brand-copy">
          <strong>Physics Quiz Tracker</strong>
          <small>普通物理實驗自我測驗</small>
        </span>
      </button>
      <nav className="site-nav" aria-label="主要導覽">
        <button className={activeView === 'home' ? 'is-active' : ''} type="button" onClick={onHome}>
          首頁
        </button>
        <button className={activeView === 'quiz' ? 'is-active' : ''} type="button" onClick={onStartRandom}>
          隨機 50 題
        </button>
        <button className={activeView === 'stats' ? 'is-active' : ''} type="button" onClick={onStats}>
          統計
        </button>
        <button className={activeView === 'review' ? 'is-active' : ''} type="button" onClick={onReview}>
          錯題
        </button>
        <button className={activeView === 'answerKey' ? 'is-active' : ''} type="button" onClick={onAnswerKey}>
          答案校正
        </button>
        <button className={activeView === 'quickReview' ? 'is-active' : ''} type="button" onClick={onQuickReview}>
          考前速讀
        </button>
      </nav>
    </header>
  );
}
