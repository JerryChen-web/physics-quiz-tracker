import { useState } from 'react';
import ChapterStats from '../components/ChapterStats';
import EmptyState from '../components/EmptyState';
import ImageModal from '../components/ImageModal';
import NoticeBanner from '../components/NoticeBanner';
import PrimaryButton from '../components/PrimaryButton';
import ScoreSummary from '../components/ScoreSummary';
import SecondaryButton from '../components/SecondaryButton';
import type { QuestionResult, QuizAttempt } from '../utils/quiz';
import { SELF_CHECK_DONE_CHOICE, isSelfCheckQuestion, resolvePublicAsset } from '../utils/quiz';
import { formatDuration } from '../utils/time';

interface ResultPageProps {
  attempt: QuizAttempt;
  onHome: () => void;
  onReview: () => void;
  onStats: () => void;
  onRetry: () => void;
}

function formatAnswer(values: string[]): string {
  if (values.includes(SELF_CHECK_DONE_CHOICE)) {
    return '已自行作答';
  }
  return values.length > 0 ? values.join(', ') : '未作答';
}

function formatOfficialAnswer(result: QuestionResult): string {
  if (result.question.officialAnswerText.trim()) {
    return result.question.officialAnswerText;
  }
  return formatAnswer(result.question.answer);
}

export default function ResultPage({ attempt, onHome, onReview, onStats, onRetry }: ResultPageProps) {
  const [preview, setPreview] = useState<QuestionResult | null>(null);
  const wrongResults = attempt.results.filter((result) => result.autoGradable && !result.correct);
  const selfCheckResults = attempt.results.filter((result) => result.selfCheck || isSelfCheckQuestion(result.question));
  const pendingResults = attempt.results.filter((result) => result.pendingAnswer);

  return (
    <div className="page-stack result-page">
      <section className="result-hero">
        <div className="result-title">
          <p className="eyebrow">本次結果</p>
          <h1>{attempt.score.toFixed(1)}</h1>
          <span>分</span>
        </div>
        <div className="result-actions">
          <PrimaryButton onClick={onRetry}>再測 50 題</PrimaryButton>
          <SecondaryButton onClick={onReview}>錯題複習</SecondaryButton>
          <SecondaryButton onClick={onStats}>查看統計</SecondaryButton>
          <SecondaryButton onClick={onHome}>回首頁</SecondaryButton>
        </div>
      </section>

      {selfCheckResults.length > 0 && (
        <NoticeBanner variant="success" title="自行核對">
          本回合包含有官方標準答案但無法自動評分的題目，這些題目不納入分數，請依官方答案自行核對。
        </NoticeBanner>
      )}
      {pendingResults.length > 0 && (
        <NoticeBanner variant="warning" title="結果判讀">
          本回合仍有部分題目尚未建立官方答案，請後續補充。
        </NoticeBanner>
      )}
      {attempt.scoredQuestions === 0 && (
        <NoticeBanner variant="warning" title="沒有可評分題目">
          此回合沒有可自動評分題目，分數僅作為流程紀錄。
        </NoticeBanner>
      )}

      <ScoreSummary attempt={attempt} />

      <section className="content-section">
        <div className="section-heading">
          <h2>各章節答對率</h2>
          <span>{attempt.questionCount} 題</span>
        </div>
        <ChapterStats rows={attempt.chapterBreakdown} />
      </section>

      <section className="content-section">
        <div className="section-heading">
          <h2>錯題列表</h2>
          <SecondaryButton size="small" onClick={onReview}>
            錯題複習
          </SecondaryButton>
        </div>
        {wrongResults.length === 0 ? (
          <EmptyState title="沒有已評分錯題" message="若答案 key 尚未完成，題目會先列為待補答案，不納入錯題判斷。" />
        ) : (
          <div className="result-list">
            {wrongResults.map((result) => (
              <div className="result-row" key={result.questionId}>
                <div>
                  <strong>{result.question.questionText}</strong>
                  <span>{result.question.chapterTitle}</span>
                </div>
                <span>你的答案：{formatAnswer(result.selected)}</span>
                <span>正確答案：{formatOfficialAnswer(result)}</span>
                <span>作答時間：{formatDuration(result.timeSpentSec)}</span>
                <SecondaryButton size="small" onClick={() => setPreview(result)}>
                  查看題目
                </SecondaryButton>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="content-section">
        <div className="section-heading">
          <h2>官方答案自行核對</h2>
          <span>{selfCheckResults.length}</span>
        </div>
        {selfCheckResults.length === 0 ? (
          <EmptyState title="本回合沒有自行核對題" />
        ) : (
          <div className="result-list">
            {selfCheckResults.map((result) => (
              <div className="result-row self-check-result-row" key={result.questionId}>
                <div>
                  <strong>{result.question.questionText}</strong>
                  <span>{result.question.chapterTitle}</span>
                </div>
                <span>作答狀態：{formatAnswer(result.selected)}</span>
                <span>答案類型：{result.question.officialAnswerType}</span>
                <span>官方答案：{formatOfficialAnswer(result)}</span>
                <SecondaryButton size="small" onClick={() => setPreview(result)}>
                  查看題目
                </SecondaryButton>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="content-section">
        <div className="section-heading">
          <h2>真正待補答案題目</h2>
          <span>{pendingResults.length}</span>
        </div>
        {pendingResults.length === 0 ? (
          <EmptyState title="沒有真正待補答案題目" />
        ) : (
          <div className="result-list">
            {pendingResults.slice(0, 12).map((result) => (
              <div className="result-row" key={result.questionId}>
                <div>
                  <strong>{result.question.questionText}</strong>
                  <span>{result.question.chapterTitle}</span>
                </div>
                <span>你的答案：{formatAnswer(result.selected)}</span>
                <span>作答時間：{formatDuration(result.timeSpentSec)}</span>
                <span>{result.question.reviewNote || '尚未抽出官方答案文字，不納入分數'}</span>
              </div>
            ))}
          </div>
        )}
      </section>

      {preview && (
        <ImageModal
          src={resolvePublicAsset(preview.question.questionImage)}
          alt={preview.question.questionText}
          title={preview.question.chapterTitle}
          onClose={() => setPreview(null)}
        >
          <div className="preview-answer-grid">
            <span>你的答案：{formatAnswer(preview.selected)}</span>
            <span>官方答案：{formatOfficialAnswer(preview)}</span>
            <span>作答時間：{formatDuration(preview.timeSpentSec)}</span>
          </div>
        </ImageModal>
      )}
    </div>
  );
}
