import { useEffect, useState } from 'react';
import ChoiceButton from './ChoiceButton';
import type { QuizQuestion } from '../utils/quiz';
import {
  SELF_CHECK_DONE_CHOICE,
  isPendingAnswerQuestion,
  isSelfCheckQuestion,
  resolvePublicAsset,
} from '../utils/quiz';

interface QuestionCardProps {
  question: QuizQuestion;
  selected: string[];
  onChoice: (choice: string) => void;
  onImageOpen: () => void;
}

export default function QuestionCard({ question, selected, onChoice, onImageOpen }: QuestionCardProps) {
  const [imageError, setImageError] = useState(false);
  const isSelfCheck = isSelfCheckQuestion(question);
  const isPending = isPendingAnswerQuestion(question);
  const typeLabel = isSelfCheck || question.type === 'self_check'
    ? '自行核對題'
    : question.type === 'multiple'
      ? '多選題'
      : '單選題';
  const selfCheckDone = selected.includes(SELF_CHECK_DONE_CHOICE);

  useEffect(() => {
    setImageError(false);
  }, [question.id]);

  return (
    <article className="question-card">
      <div className="question-card-head">
        <div className="question-meta">
          <span>{question.chapterTitle}</span>
          <span>{typeLabel}</span>
          {question.officialAnswerType !== 'choice' && <span>{question.officialAnswerType}</span>}
        </div>
        <div className="question-tags">
          {isSelfCheck && <span className="status-pill self-check">自行核對</span>}
          {isPending && <span className="status-pill pending">待補答案</span>}
          {question.needsImageReview && <span className="status-pill review">圖片待檢查</span>}
        </div>
      </div>
      <h1 className="question-title">{question.questionText}</h1>
      {!question.questionImage ? (
        <div className="image-fallback">
          <strong>此題沒有圖片</strong>
          <span>{question.questionText}</span>
        </div>
      ) : imageError ? (
        <div className="image-fallback">
          <strong>題目圖片載入失敗</strong>
          <span>{question.questionImage}</span>
        </div>
      ) : (
        <button className="image-frame" type="button" onClick={onImageOpen} aria-label="放大題目圖片">
          <img
            src={resolvePublicAsset(question.questionImage)}
            alt={question.questionText}
            onError={() => setImageError(true)}
          />
        </button>
      )}
      {question.type === 'self_check' ? (
        <div className="self-check-panel">
          <div>
            <strong>{isPending ? '官方答案待補' : '交卷後核對官方答案'}</strong>
            <span>
              {isPending
                ? '本題尚未抽出官方答案文字，可先看題並保留作答狀態。'
                : '本題不納入自動分數，交卷後會顯示官方標準答案。'}
            </span>
          </div>
          <button
            className={selfCheckDone ? 'self-check-button is-selected' : 'self-check-button'}
            type="button"
            aria-pressed={selfCheckDone}
            onClick={() => onChoice(SELF_CHECK_DONE_CHOICE)}
          >
            {selfCheckDone ? '已標記自行作答' : '我已作答，交卷後核對官方答案'}
          </button>
        </div>
      ) : (
        <>
          <div className="choice-section-head">
            <strong>作答選項</strong>
            <span>{question.type === 'multiple' ? '可選擇多個答案' : '點選一個答案'}</span>
          </div>
          <div className="choice-grid" aria-label="作答選項">
            {question.choices.map((choice) => (
              <ChoiceButton
                key={choice}
                choice={choice}
                selected={selected.includes(choice)}
                onClick={() => onChoice(choice)}
              />
            ))}
          </div>
        </>
      )}
    </article>
  );
}
