import { useEffect, useState } from 'react';
import { formatDuration } from '../utils/time';

interface TimerProps {
  startedAt: number;
}

export default function Timer({ startedAt }: TimerProps) {
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  return <span className="timer-text">{formatDuration((now - startedAt) / 1000)}</span>;
}
