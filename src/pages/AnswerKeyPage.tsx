import { useEffect, useMemo, useRef, useState } from 'react';
import EmptyState from '../components/EmptyState';
import ImageModal from '../components/ImageModal';
import NoticeBanner from '../components/NoticeBanner';
import PrimaryButton from '../components/PrimaryButton';
import SecondaryButton from '../components/SecondaryButton';
import StatCard from '../components/StatCard';
import type { AnswerKeyDraftMap, AnswerKeyPatch, OfficialAnswerType, QuestionType, QuizQuestion } from '../utils/quiz';
import {
  groupQuestionsByChapter,
  isAutoGradableQuestion,
  isPendingAnswerQuestion,
  isSelfCheckQuestion,
  questionWithPatch,
  resolvePublicAsset,
} from '../utils/quiz';
import {
  buildAnswerKeyExport,
  buildCorrectedQuestions,
  cleanAnswerKeyPatch,
  formatExportSummary,
  getAnswerKeySummary,
  parseAnswerKeyImport,
  type AnswerKeyImportWarning,
} from '../utils/answerKey';
import { downloadJson } from '../utils/export';
import { formatDateTime } from '../utils/time';

interface AnswerKeyPageProps {
  questions: QuizQuestion[];
  drafts: AnswerKeyDraftMap;
  onDraftsChange: (drafts: AnswerKeyDraftMap) => void;
  onHome: () => void;
}

type ReviewFilter = 'all' | 'auto' | 'selfCheck' | 'pending' | 'image' | 'type';
type ReviewMode = 'focus' | 'list';
type MessageVariant = 'success' | 'warning' | 'error';

function matchesFilter(question: QuizQuestion, reviewFilter: ReviewFilter): boolean {
  if (reviewFilter === 'auto') {
    return isAutoGradableQuestion(question);
  }
  if (reviewFilter === 'selfCheck') {
    return isSelfCheckQuestion(question);
  }
  if (reviewFilter === 'pending') {
    return isPendingAnswerQuestion(question);
  }
  if (reviewFilter === 'image') {
    return question.needsImageReview;
  }
  if (reviewFilter === 'type') {
    return question.needsTypeReview;
  }
  return true;
}

function formatAnswer(answer: string[]): string {
  return answer.length > 0 ? answer.join(', ') : '未確認';
}

const OFFICIAL_ANSWER_TYPES: OfficialAnswerType[] = [
  'choice',
  'text',
  'numeric',
  'calculation',
  'matching',
  'drag_drop',
  'ordering',
  'image_label',
  'self_check',
  'unknown',
];

function AnswerImage({ question, onOpen }: { question: QuizQuestion; onOpen: () => void }) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [question.id]);

  if (!question.questionImage) {
    return (
      <div className="answer-image-fallback">
        <strong>此題沒有圖片</strong>
        <span>{question.questionText}</span>
      </div>
    );
  }

  if (failed) {
    return (
      <div className="answer-image-fallback">
        <strong>題目圖片載入失敗</strong>
        <span>{question.questionImage}</span>
      </div>
    );
  }

  return (
    <button className="answer-image-button" type="button" onClick={onOpen} aria-label="放大題目圖片">
      <img src={resolvePublicAsset(question.questionImage)} alt={question.questionText} onError={() => setFailed(true)} />
    </button>
  );
}

interface EditorProps {
  question: QuizQuestion;
  originalQuestion: QuizQuestion;
  onUpdate: (question: QuizQuestion, patch: Partial<AnswerKeyPatch>) => void;
  onReset: (question: QuizQuestion) => void;
}

function AnswerEditor({ question, originalQuestion, onUpdate, onReset }: EditorProps) {
  const isAutoGradable = question.isAutoGradable;

  function toggleChoice(choice: string) {
    if (!isAutoGradable) {
      return;
    }
    if (question.type === 'multiple') {
      const answer = question.answer.includes(choice)
        ? question.answer.filter((item) => item !== choice)
        : [...question.answer, choice];
      onUpdate(originalQuestion, { answer });
      return;
    }
    onUpdate(originalQuestion, { answer: question.answer[0] === choice ? [] : [choice] });
  }

  function changeType(type: QuestionType) {
    if (type === 'self_check') {
      onUpdate(originalQuestion, {
        type,
        answer: [],
        isAutoGradable: false,
        officialAnswerType: question.officialAnswerType === 'choice' ? 'self_check' : question.officialAnswerType,
        needsAnswerReview: question.officialAnswerText.trim().length === 0,
        needsTypeReview: false,
      });
      return;
    }
    onUpdate(originalQuestion, {
      type,
      isAutoGradable: true,
      officialAnswerType: 'choice',
      answer: type === 'single' ? question.answer.slice(0, 1) : question.answer,
      needsAnswerReview: question.answer.length === 0,
      needsTypeReview: false,
    });
  }

  function toggleAutoGradable(checked: boolean) {
    onUpdate(originalQuestion, {
      isAutoGradable: checked,
      type: checked ? (question.type === 'multiple' ? 'multiple' : 'single') : 'self_check',
      officialAnswerType: checked ? 'choice' : question.officialAnswerType === 'choice' ? 'self_check' : question.officialAnswerType,
      answer: checked ? question.answer : [],
      needsAnswerReview: checked ? question.answer.length === 0 : question.officialAnswerText.trim().length === 0,
      needsTypeReview: checked ? question.needsTypeReview : false,
    });
  }

  return (
    <div className="answer-editor">
      <div className="answer-editor-row">
        <strong>題型</strong>
        <div className="segmented-control compact" role="group" aria-label={`${question.id} 題型`}>
          <button className={question.type === 'single' ? 'is-active' : ''} type="button" onClick={() => changeType('single')}>
            single
          </button>
          <button className={question.type === 'multiple' ? 'is-active' : ''} type="button" onClick={() => changeType('multiple')}>
            multiple
          </button>
          <button className={question.type === 'self_check' ? 'is-active' : ''} type="button" onClick={() => changeType('self_check')}>
            self_check
          </button>
        </div>
      </div>

      <label className="answer-editor-field inline-field">
        <input
          type="checkbox"
          checked={isAutoGradable}
          onChange={(event) => toggleAutoGradable(event.target.checked)}
        />
        <span>可自動評分</span>
      </label>

      {isAutoGradable ? (
        <div className="answer-choice-grid" aria-label={`${question.id} 答案選項`}>
          {question.choices.map((choice) => (
            <button
              key={choice}
              className={question.answer.includes(choice) ? 'is-selected' : ''}
              type="button"
              aria-pressed={question.answer.includes(choice)}
              onClick={() => toggleChoice(choice)}
            >
              {choice}
            </button>
          ))}
        </div>
      ) : (
        <div className="official-answer-preview">
          <strong>{question.officialAnswerType}</strong>
          <span>{question.officialAnswerText || '尚未建立官方答案文字'}</span>
        </div>
      )}

      <label className="answer-editor-field">
        <span>官方答案類型</span>
        <select
          value={question.officialAnswerType}
          onChange={(event) => onUpdate(originalQuestion, { officialAnswerType: event.target.value as OfficialAnswerType })}
        >
          {OFFICIAL_ANSWER_TYPES.map((type) => (
            <option key={type} value={type}>
              {type}
            </option>
          ))}
        </select>
      </label>

      <label className="answer-editor-field">
        <span>官方答案文字</span>
        <textarea
          value={question.officialAnswerText}
          rows={5}
          onChange={(event) => {
            const officialAnswerText = event.target.value;
            onUpdate(originalQuestion, {
              officialAnswerText,
              needsAnswerReview: question.isAutoGradable ? question.needsAnswerReview : officialAnswerText.trim().length === 0,
            });
          }}
        />
      </label>

      <label className="answer-editor-field">
        <span>答案來源</span>
        <input
          type="text"
          value={question.officialAnswerSource}
          onChange={(event) => onUpdate(originalQuestion, { officialAnswerSource: event.target.value })}
        />
      </label>

      <label className="answer-editor-field">
        <span>備註</span>
        <textarea
          value={question.reviewNote ?? ''}
          rows={3}
          onChange={(event) => onUpdate(originalQuestion, { reviewNote: event.target.value })}
        />
      </label>

      <div className="answer-review-toggles">
        <label>
          <input
            type="checkbox"
            checked={question.needsAnswerReview}
            onChange={(event) => onUpdate(originalQuestion, { needsAnswerReview: event.target.checked })}
          />
          真正待補答案
        </label>
        <label>
          <input
            type="checkbox"
            checked={question.needsImageReview}
            onChange={(event) => onUpdate(originalQuestion, { needsImageReview: event.target.checked })}
          />
          圖片待檢查
        </label>
        <label>
          <input
            type="checkbox"
            checked={question.needsTypeReview}
            onChange={(event) => onUpdate(originalQuestion, { needsTypeReview: event.target.checked })}
          />
          題型待檢查
        </label>
      </div>

      <div className="answer-editor-footer">
        <span>目前答案：{isAutoGradable ? formatAnswer(question.answer) : '自行核對'}</span>
        <SecondaryButton size="small" onClick={() => onUpdate(originalQuestion, { answer: [] })}>
          清空答案
        </SecondaryButton>
        <SecondaryButton size="small" onClick={() => onReset(originalQuestion)}>
          還原原始
        </SecondaryButton>
      </div>
    </div>
  );
}

export default function AnswerKeyPage({ questions, drafts, onDraftsChange, onHome }: AnswerKeyPageProps) {
  const [chapterId, setChapterId] = useState('all');
  const [reviewFilter, setReviewFilter] = useState<ReviewFilter>('all');
  const [mode, setMode] = useState<ReviewMode>('focus');
  const [activeIndex, setActiveIndex] = useState(0);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [messageVariant, setMessageVariant] = useState<MessageVariant>('success');
  const [warnings, setWarnings] = useState<AnswerKeyImportWarning[]>([]);
  const [preview, setPreview] = useState<QuizQuestion | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const chapters = useMemo(() => groupQuestionsByChapter(questions), [questions]);
  const originalQuestionMap = useMemo(() => new Map(questions.map((question) => [question.id, question])), [questions]);
  const mergedQuestions = useMemo(() => buildCorrectedQuestions(questions, drafts), [questions, drafts]);
  const summary = useMemo(() => getAnswerKeySummary(questions, drafts), [questions, drafts]);

  const filteredQuestions = useMemo(
    () =>
      mergedQuestions.filter((question) => {
        if (chapterId !== 'all' && question.chapterId !== chapterId) {
          return false;
        }
        return matchesFilter(question, reviewFilter);
      }),
    [chapterId, mergedQuestions, reviewFilter],
  );

  const activeQuestion = filteredQuestions[activeIndex] ?? null;

  useEffect(() => {
    setActiveIndex(0);
  }, [chapterId, reviewFilter]);

  useEffect(() => {
    if (activeIndex >= filteredQuestions.length) {
      setActiveIndex(Math.max(0, filteredQuestions.length - 1));
    }
  }, [activeIndex, filteredQuestions.length]);

  function showMessage(nextMessage: string, variant: MessageVariant = 'success') {
    setMessage(nextMessage);
    setMessageVariant(variant);
  }

  function updateDraft(question: QuizQuestion, patch: Partial<AnswerKeyPatch>) {
    const current = questionWithPatch(question, drafts[question.id]);
    const nextPatch = cleanAnswerKeyPatch(current, {
      answer: patch.answer ?? current.answer,
      type: patch.type ?? current.type,
      isAutoGradable: patch.isAutoGradable ?? current.isAutoGradable,
      officialAnswerType: patch.officialAnswerType ?? current.officialAnswerType,
      officialAnswerText: patch.officialAnswerText ?? current.officialAnswerText,
      officialAnswerSource: patch.officialAnswerSource ?? current.officialAnswerSource,
      needsAnswerReview: patch.needsAnswerReview ?? current.needsAnswerReview,
      needsImageReview: patch.needsImageReview ?? current.needsImageReview,
      needsTypeReview: patch.needsTypeReview ?? current.needsTypeReview,
      reviewNote: patch.reviewNote ?? current.reviewNote ?? '',
      updatedAt: new Date().toISOString(),
    });
    const nextDrafts = { ...drafts, [question.id]: nextPatch };
    onDraftsChange(nextDrafts);
    setSavedAt(new Date().toISOString());
    showMessage('已自動儲存到 localStorage');
  }

  function resetQuestion(question: QuizQuestion) {
    const nextDrafts = { ...drafts };
    delete nextDrafts[question.id];
    onDraftsChange(nextDrafts);
    setSavedAt(new Date().toISOString());
    showMessage('已還原此題的本機校正', 'warning');
  }

  function exportAnswerKey() {
    if (!window.confirm(`匯出 answer_key.json？\n\n${formatExportSummary(summary)}`)) {
      return;
    }
    downloadJson('answer_key.json', buildAnswerKeyExport(questions, drafts));
    showMessage('已匯出 answer_key.json');
  }

  function exportQuestionsJson() {
    if (!window.confirm(`匯出 questions.corrected.json？\n\n${formatExportSummary(summary)}`)) {
      return;
    }
    downloadJson('questions.corrected.json', buildCorrectedQuestions(questions, drafts));
    showMessage('已匯出 questions.corrected.json');
  }

  async function importAnswerKey(file: File) {
    const text = await file.text();
    const result = parseAnswerKeyImport(JSON.parse(text), questions);
    onDraftsChange({ ...drafts, ...result.drafts });
    setSavedAt(new Date().toISOString());
    setWarnings(result.warnings);
    showMessage(`已匯入 ${result.appliedCount} 筆答案校正`, result.warnings.length > 0 ? 'warning' : 'success');
  }

  return (
    <div className="page-stack answer-key-page">
      <section className="page-hero compact answer-key-hero">
        <div>
          <p className="eyebrow">本機答案校正</p>
          <h1>Answer Key Review</h1>
          <p>補答案、確認題型與圖片狀態。校正內容先存於 localStorage，再由匯出檔手動套用到正式題庫。</p>
        </div>
        <div className="answer-key-actions">
          <SecondaryButton onClick={onHome}>回首頁</SecondaryButton>
          <PrimaryButton onClick={exportAnswerKey}>匯出 answer_key.json</PrimaryButton>
          <SecondaryButton onClick={exportQuestionsJson}>匯出 questions.corrected.json</SecondaryButton>
          <SecondaryButton onClick={() => fileInputRef.current?.click()}>匯入 answer_key.json</SecondaryButton>
          <input
            ref={fileInputRef}
            className="visually-hidden"
            type="file"
            accept="application/json,.json"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) {
                importAnswerKey(file).catch((error: unknown) => {
                  setWarnings([]);
                  showMessage(error instanceof Error ? error.message : '匯入失敗', 'error');
                });
              }
              event.currentTarget.value = '';
            }}
          />
        </div>
      </section>

      {message && (
        <NoticeBanner variant={messageVariant} title="校正狀態">
          {message}
          {savedAt ? `，${formatDateTime(savedAt)}` : ''}
        </NoticeBanner>
      )}

      {warnings.length > 0 && (
        <NoticeBanner variant="warning" title="匯入提醒">
          <ul className="warning-list">
            {warnings.slice(0, 12).map((warning, index) => (
              <li key={`${warning.id ?? 'general'}-${index}`}>
                {warning.id ? `${warning.id}：` : ''}
                {warning.message}
              </li>
            ))}
          </ul>
          {warnings.length > 12 && <p>另有 {warnings.length - 12} 筆提醒未列出。</p>}
        </NoticeBanner>
      )}

      <section className="summary-grid answer-summary-grid">
        <StatCard label="總題數" value={summary.total} helper="目前載入題庫" tone="primary" />
        <StatCard label="可自動評分" value={summary.autoGradable} helper="納入正式計分" tone="success" />
        <StatCard label="官方答案自行核對" value={summary.selfCheck} helper="不納入分數" />
        <StatCard label="真正待補答案" value={summary.pending} helper="缺官方答案文字" tone={summary.pending > 0 ? 'warning' : 'success'} />
        <StatCard label="多選題" value={summary.multiple} helper="目前標記 multiple" />
        <StatCard label="圖片待檢查" value={summary.needsImageReview} helper="需人工確認" />
        <StatCard label="題型待檢查" value={summary.needsTypeReview} helper="single / multiple" />
        <StatCard label="needsAnswerReview" value={summary.needsAnswerReview} helper="人工標記待補" tone={summary.needsAnswerReview > 0 ? 'warning' : 'success'} />
      </section>

      <section className="answer-key-toolbar" aria-label="答案校正篩選">
        <label>
          <span>章節</span>
          <select value={chapterId} onChange={(event) => setChapterId(event.target.value)}>
            <option value="all">全部章節</option>
            {chapters.map((chapter) => (
              <option key={chapter.chapterId} value={chapter.chapterId}>
                {chapter.chapterTitle}
              </option>
            ))}
          </select>
        </label>
        <div className="segmented-control" role="group" aria-label="檢查狀態">
          {([
            ['all', '全部'],
            ['auto', '自動評分'],
            ['selfCheck', '自行核對'],
            ['pending', '真正待補'],
            ['image', '圖片待檢查'],
            ['type', '題型待檢查'],
          ] as const).map(([value, label]) => (
            <button
              key={value}
              className={reviewFilter === value ? 'is-active' : ''}
              type="button"
              onClick={() => setReviewFilter(value)}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="segmented-control" role="group" aria-label="校正模式">
          <button className={mode === 'focus' ? 'is-active' : ''} type="button" onClick={() => setMode('focus')}>
            快速校正
          </button>
          <button className={mode === 'list' ? 'is-active' : ''} type="button" onClick={() => setMode('list')}>
            列表瀏覽
          </button>
        </div>
      </section>

      <section className="chapter-progress-panel" aria-label="各章節補答案進度">
        <div className="section-heading">
          <h2>各章節補答案進度</h2>
          <span>{summary.chapters.length} 章</span>
        </div>
        <div className="chapter-progress-grid">
          {summary.chapters.map((chapter) => (
            <article className="chapter-progress-row" key={chapter.chapterId}>
              <div>
                <strong>{chapter.chapterTitle}</strong>
                <span>{chapter.chapterId}</span>
              </div>
              <span>{chapter.autoGradable + chapter.selfCheck}/{chapter.total}</span>
              <div className="chapter-bar-track" aria-hidden="true">
                <div className="chapter-bar-fill" style={{ width: `${chapter.completionRate}%` }} />
              </div>
              <span>{chapter.completionRate.toFixed(1)}%</span>
            </article>
          ))}
        </div>
      </section>

      {filteredQuestions.length === 0 ? (
        <EmptyState title="沒有符合條件的題目" message="切換章節或檢查狀態即可繼續校正。" />
      ) : mode === 'focus' && activeQuestion ? (
        <section className="answer-key-focus" aria-label="快速校正模式">
          <div className="focus-toolbar">
            <SecondaryButton onClick={() => setActiveIndex((index) => Math.max(0, index - 1))} disabled={activeIndex === 0}>
              上一題
            </SecondaryButton>
            <strong>
              第 {activeIndex + 1} / {filteredQuestions.length} 題
            </strong>
            <SecondaryButton
              onClick={() => setActiveIndex((index) => Math.min(filteredQuestions.length - 1, index + 1))}
              disabled={activeIndex >= filteredQuestions.length - 1}
            >
              下一題
            </SecondaryButton>
          </div>
          <AnswerKeyCard
            question={activeQuestion}
            originalQuestion={originalQuestionMap.get(activeQuestion.id) ?? activeQuestion}
            onUpdate={updateDraft}
            onReset={resetQuestion}
            onPreview={setPreview}
            focused
          />
        </section>
      ) : (
        <section className="answer-key-list" aria-label="答案校正題目列表">
          {filteredQuestions.map((question) => (
            <AnswerKeyCard
              key={question.id}
              question={question}
              originalQuestion={originalQuestionMap.get(question.id) ?? question}
              onUpdate={updateDraft}
              onReset={resetQuestion}
              onPreview={setPreview}
            />
          ))}
        </section>
      )}

      {preview && preview.questionImage && (
        <ImageModal
          src={resolvePublicAsset(preview.questionImage)}
          alt={preview.questionText}
          title={preview.chapterTitle}
          onClose={() => setPreview(null)}
        />
      )}
    </div>
  );
}

function AnswerKeyCard({
  question,
  originalQuestion,
  onUpdate,
  onReset,
  onPreview,
  focused = false,
}: EditorProps & {
  onPreview: (question: QuizQuestion) => void;
  focused?: boolean;
}) {
  const isPending = isPendingAnswerQuestion(question);
  const isSelfCheck = isSelfCheckQuestion(question);
  return (
    <article className={focused ? 'answer-key-card answer-key-card-focused' : 'answer-key-card'}>
      <div className="answer-card-main">
        <div className="answer-card-title">
          <div>
            <span className="chapter-lab">{question.id}</span>
            <h2>{question.questionText}</h2>
            <p>{question.chapterTitle}</p>
            {question.reviewNote && <p className="review-note">{question.reviewNote}</p>}
          </div>
          <div className="question-tags">
            {question.isAutoGradable && <span className="status-pill ready">自動評分</span>}
            {isSelfCheck && <span className="status-pill self-check">自行核對</span>}
            {isPending && <span className="status-pill pending">真正待補</span>}
            <span className="status-pill review">{question.officialAnswerType}</span>
            {question.needsImageReview && <span className="status-pill review">圖片待檢查</span>}
            {question.needsTypeReview && <span className="status-pill review">題型待檢查</span>}
          </div>
        </div>
        <AnswerImage question={question} onOpen={() => onPreview(question)} />
      </div>

      <AnswerEditor question={question} originalQuestion={originalQuestion} onUpdate={onUpdate} onReset={onReset} />
    </article>
  );
}
