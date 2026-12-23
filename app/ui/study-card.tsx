import { useEffect, useState, type ReactNode } from 'react'
import type { Card } from '../db/schema'
import { diffAnswer, type DiffResult, type HeadwordStatus } from '../lib/diff'
import { headwordInAnswer, sameAnswer, suggestGrade } from '../lib/evaluate'
import { highlightHeadword, polishHeadword } from '../lib/headword'
import { useT } from '../lib/i18n'
import { MAX_TEXT_CHARS } from '../lib/limits'
import type { Grade } from '../lib/srs'
import type { CheckResult } from '../routes/review-check'
import { AudioPlayer } from './audio-player'

// One card to answer, flipped or written. Shared by Review and Practice, which differ only
// in what follows the answer: the caller passes that as `actions`.
export type StudyCard = Pick<Card, 'id' | 'word' | 'wordPl' | 'explanationEn' | 'sentenceEn' | 'sentencePl' | 'decodeParts' | 'audioKey'>
export type StudyMode = 'write' | 'flip'

export function ModeSwitch({ mode, onChange }: { mode: StudyMode; onChange: (mode: StudyMode) => void }) {
  const t = useT().review
  return (
    <div className="segmented" role="group" aria-label={t.mode}>
      {(['write', 'flip'] as const).map((option) => (
        <button
          key={option}
          type="button"
          aria-pressed={mode === option}
          onClick={() => { if (mode !== option) onChange(option) }}
        >
          {option === 'flip' ? t.modeFlip : t.modeWrite}
        </button>
      ))}
    </div>
  )
}

function Sentence({ text, headword, lang, bold }: {
  text: string | null
  headword: string | null
  lang: string
  bold?: boolean
}) {
  if (!text) return null
  return (
    <p lang={lang} className={bold ? 'study answer' : 'study'}>
      {highlightHeadword(text, headword).map((s, i) =>
        s.head ? <b className="head" key={i}>{s.text}</b> : <span key={i}>{s.text}</span>,
      )}
    </p>
  )
}

export function FlipCard({ card, actions }: { card: StudyCard; actions: ReactNode }) {
  const t = useT().review
  const [revealed, setRevealed] = useState(false)
  useEffect(() => {
    if (revealed) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== ' ' && e.key !== 'Enter') return
      // a held-down Enter that answered the previous card must not reveal this one
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return
      const el = e.target
      if (el instanceof HTMLElement && ['BUTTON', 'A', 'INPUT', 'TEXTAREA'].includes(el.tagName)) return
      e.preventDefault() // Space must not scroll the page
      setRevealed(true)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [revealed])

  return (
    <>
      <div className="task-prompt">
        <p className="section-label">{t.promptFlip}</p>
        <Sentence text={card.sentencePl} headword={polishHeadword(card)} lang="pl" />
      </div>
      {!revealed ? (
        <div className="bottom-actions">
          <button className="primary-wide" onClick={() => setRevealed(true)}>{t.showAnswer}</button>
        </div>
      ) : (
        <>
          <div className="surface-card">
            <p className="section-label">{t.answer}</p>
            <Sentence text={card.sentenceEn} headword={card.word} lang="en" bold />
            <p className="muted">{card.word} = {card.wordPl} · {card.explanationEn}</p>
            {card.audioKey && <AudioPlayer autoPlay cardId={card.id} audioKey={card.audioKey} />}
          </div>
          <div className="bottom-actions">
            {actions}
          </div>
        </>
      )}
    </>
  )
}

export function WriteCard({ card, actions }: { card: StudyCard; actions: (typed: string, suggested: Grade | null) => ReactNode }) {
  const t = useT().review
  const [typed, setTyped] = useState('')
  // Computed on Check: instant, and the fallback when AI feedback is unavailable
  const [local, setLocal] = useState<{ diff: DiffResult; headword: HeadwordStatus } | null>(null)
  const [checked, setChecked] = useState<CheckResult | null>(null)
  const done = local !== null && checked !== null

  const check = async () => {
    if (!typed.trim() || local) return
    setLocal({
      diff: diffAnswer(card.sentenceEn ?? '', typed, card.word),
      headword: headwordInAnswer(typed, card.word),
    })
    const body = new FormData()
    body.set('cardId', String(card.id))
    body.set('typed', typed)
    try {
      const res = await fetch('/review/check', { method: 'POST', body })
      setChecked(res.ok ? ((await res.json()) as CheckResult) : { ok: false })
    } catch {
      setChecked({ ok: false }) // offline / dropped connection → local diff
    }
  }

  const evaluation = checked?.ok ? checked.evaluation : null
  const suggested: Grade | null = !local
    ? null
    : evaluation
      ? suggestGrade(evaluation.verdict, local.headword)
      : local.headword === 'missing' ? 'again' : local.diff.suggestedGrade

  return (
    <>
      <div className="task-prompt">
        <p className="section-label">{t.promptWrite}</p>
        <Sentence text={card.sentencePl} headword={polishHeadword(card)} lang="pl" />
      </div>
      {!local ? (
        <form className="write-form" onSubmit={(e) => { e.preventDefault(); check() }}>
          <textarea
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault()
                check()
              }
            }}
            placeholder={t.writePlaceholder}
            aria-label={t.yourAnswer}
            maxLength={MAX_TEXT_CHARS}
            autoFocus
            rows={3}
          />
          <div className="bottom-actions">
            <button type="submit" className="primary-wide" disabled={!typed.trim()}>{t.check}</button>
          </div>
        </form>
      ) : !done ? (
        <div className="surface-card">
          <p className="section-label">{t.yourAnswer}</p>
          <p lang="en" className="study typed-answer">{typed}</p>
          <p className="muted">{t.checking}</p>
        </div>
      ) : (
        <>
          <div className="surface-card">
            <p className="section-label">{t.yourAnswer}</p>
            {evaluation ? (
              <p lang="en" className="study typed-answer">{typed}</p>
            ) : (
              <p className="study typed-answer">
                {local.diff.tokens.map((t, i) => (
                  <span key={i} className={`diff-${t.kind}${t.head ? ' diff-head' : ''}`}>{t.text} </span>
                ))}
              </p>
            )}
          </div>
          {evaluation && (
            <div className={evaluation.verdict === 'wrong' ? 'verdict-block verdict-block-wrong' : 'verdict-block surface-card'}>
              <p lang="pl" className={`verdict verdict-${evaluation.verdict}`}>{evaluation.summaryPl}</p>
              {!sameAnswer(evaluation.corrected, typed) && (
                <Sentence text={evaluation.corrected} headword={card.word} lang="en" />
              )}
              {evaluation.notesPl.length > 0 && (
                <ul lang="pl" className="feedback-notes">
                  {evaluation.notesPl.map((note, i) => <li key={i}>{note}</li>)}
                </ul>
              )}
            </div>
          )}
          <div className="surface-card">
            <p className="section-label">{evaluation ? t.alternative : t.answer}</p>
            <Sentence text={card.sentenceEn} headword={card.word} lang="en" bold />
            {!evaluation && (
              <p className="muted">
                {`${Math.round(local.diff.score * 100)}%`} · {checked && !checked.ok && checked.reason === 'no-credits' ? t.aiNoCredits : t.aiUnavailable}
              </p>
            )}
            {local.headword === 'missing' && <p className="error">{t.headwordMissing} <b>{card.word}</b></p>}
            {local.headword === 'typo' && <p className="muted">{t.headwordTypo}</p>}
            {card.audioKey && <AudioPlayer autoPlay cardId={card.id} audioKey={card.audioKey} />}
          </div>
          <div className="bottom-actions">
            {actions(typed, suggested)}
          </div>
        </>
      )}
    </>
  )
}
