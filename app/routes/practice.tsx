import { useEffect, useReducer, useState } from 'react'
import type { Route } from './+types/practice'
import { requireAuth } from '../lib/session'
import { createDb, getLearnedCards } from '../db/repo'
import { practiceStep, shuffle, startPractice, type PracticeAction, type PracticeState } from '../lib/practice'
import { useT } from '../lib/i18n'
import { ProgressBar } from '../ui/progress-bar'
import { TaskHead } from '../ui/task-head'
import { TaskFinish } from '../ui/task-finish'
import { FlipCard, ModeSwitch, WriteCard, type StudyCard, type StudyMode } from '../ui/study-card'

// Extra practice whenever the user wants it. There is deliberately no action: schedule() stretches the
// interval on every review however recent the last one was, so practice must not count as a review.
export async function loader({ request, context }: Route.LoaderArgs) {
  const env = context.cloudflare.env
  const userId = await requireAuth(request, env)
  const learned = await getLearnedCards(createDb(env.DB), userId)
  const deck: StudyCard[] = learned.map(({ id, word, wordPl, explanationEn, sentenceEn, sentencePl, decodeParts, audioKey }) =>
    ({ id, word, wordPl, explanationEn, sentenceEn, sentencePl, decodeParts, audioKey }))
  return { deck: shuffle(deck) }
}

function PracticeButtons({ onAnswer, suggestAgain }: { onAnswer: (action: PracticeAction) => void; suggestAgain?: boolean }) {
  const t = useT().practice
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return
      if (e.key !== '1' && e.key !== '2') return
      e.preventDefault()
      onAnswer(e.key === '1' ? 'again' : 'knew')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onAnswer])
  return (
    <div className="grades">
      <button type="button" className={suggestAgain === true ? 'grade-suggested' : undefined} onClick={() => onAnswer('again')}>
        {t.again} <kbd>1</kbd>
      </button>
      <button type="button" className={suggestAgain === false ? 'grade-suggested' : undefined} onClick={() => onAnswer('knew')}>
        {t.knew} <kbd>2</kbd>
      </button>
    </div>
  )
}

export default function Practice({ loaderData }: Route.ComponentProps) {
  const tAll = useT()
  const t = tAll.practice
  const [mode, setMode] = useState<StudyMode>('write')
  const [state, answer] = useReducer(practiceStep as (s: PracticeState<StudyCard>, a: PracticeAction) => PracticeState<StudyCard>, loaderData.deck, startPractice)
  const { queue, size, turn } = state

  if (queue.length === 0) {
    return (
      <main className="page task-screen">
        <TaskHead to="/" label={t.close} icon="close"><h1>{t.title}</h1></TaskHead>
        {size === 0 ? <p className="muted">{t.empty}</p> : (
          <TaskFinish title={t.doneTitle} line={t.done(size)} streak={null}>
            <button type="button" className="soft-button" onClick={() => answer('round')}>{t.keepGoing}</button>
          </TaskFinish>
        )}
      </main>
    )
  }

  const card = queue[0]
  return (
    <main className="page task-screen">
      <h1 className="visually-hidden">{t.title}</h1>
      <TaskHead to="/" label={t.close} icon="close">
        <ProgressBar value={size - queue.length} max={size} label={t.progress} />
        <span className="muted">{tAll.review.left(queue.length)}</span>
      </TaskHead>
      <ModeSwitch mode={mode} onChange={setMode} />
      {mode === 'flip'
        ? <FlipCard key={turn} card={card} actions={<PracticeButtons onAnswer={answer} />} />
        : <WriteCard key={turn} card={card} actions={(_, suggested) => (
            <PracticeButtons onAnswer={answer} suggestAgain={suggested === 'again'} />
          )} />}
      <p className="muted">{t.note}</p>
    </main>
  )
}
