import type { ReactNode } from 'react';
import Header from './Header';

interface AppShellProps {
  activeView: string;
  children: ReactNode;
  onHome: () => void;
  onStartRandom: () => void;
  onStats: () => void;
  onReview: () => void;
  onAnswerKey: () => void;
  onQuickReview: () => void;
}

export default function AppShell({
  activeView,
  children,
  onHome,
  onStartRandom,
  onStats,
  onReview,
  onAnswerKey,
  onQuickReview,
}: AppShellProps) {
  return (
    <div className="app-shell">
      <Header
        activeView={activeView}
        onHome={onHome}
        onStartRandom={onStartRandom}
        onStats={onStats}
        onReview={onReview}
        onAnswerKey={onAnswerKey}
        onQuickReview={onQuickReview}
      />
      <main className="main-frame">{children}</main>
    </div>
  );
}
