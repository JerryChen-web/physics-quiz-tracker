interface ChoiceButtonProps {
  choice: string;
  selected: boolean;
  disabled?: boolean;
  tone?: 'neutral' | 'correct' | 'wrong' | 'pending';
  onClick: () => void;
}

export default function ChoiceButton({ choice, selected, disabled = false, tone = 'neutral', onClick }: ChoiceButtonProps) {
  const className = ['choice-button', selected ? 'is-selected' : '', tone !== 'neutral' ? `is-${tone}` : '']
    .filter(Boolean)
    .join(' ');

  return (
    <button className={className} type="button" disabled={disabled} onClick={onClick} aria-pressed={selected}>
      <span>{choice}</span>
    </button>
  );
}
