import { Link, useFetcher, useSearchParams } from 'react-router'
import { useEffect } from 'react'
import type { Route } from './+types/review'
import { requireAuth } from '../lib/session'
import { createDb, getDueCards, applyReview, countReviewsOn, completedDays } from '../db/repo'
import type { Grade } from '../lib/srs'
import { dayKey } from '../lib/streak'
import { finishSummary } from '../lib/today'
import { useT } from '../lib/i18n'
import { ProgressBar } from '../ui/progress-bar'
import { TaskHead } from '../ui/task-head'
import { TaskFinish } from '../ui/task-finish'
import { FlipCard, ModeSwitch, WriteCard } from '../ui/study-card'

const KEY_TO_GRADE: Record<string, 'again' | 'good' | 'easy'> = { '1': 'again', '2': 'good', '3': 'easy' }

export async function loader({ request, context }: Route.LoaderArgs) {
  const env = context.cloudflare.env
  const userId = await requireAuth(request, env)
  const db = createDb(env.DB)
  const now = Date.now()
  const today = dayKey(now)
  const [due, doneToday] = await Promise.all([getDueCards(db, userId, now), countReviewsOn(db, userId, today)])
  // Nothing left: the closing screen reports today's reviews and, once today counts, the streak.
  if (due.length === 0) return { due, doneToday, finish: finishSummary(doneToday, await completedDays(db, userId), today) }
  return { due, doneToday, finish: null }
}

export async function action({ request, context }: Route.ActionArgs) {
  const env = context.cloudflare.env
  const userId = await requireAuth(request, env)
  const form = await request.formData()
  const grade = String(form.get('grade'))
  const mode = form.get('mode') === 'write' ? 'write' : 'flip'
  const cardId = Number(form.get('cardId'))
  if (grade !== 'again' && grade !== 'good' && grade !== 'easy') return { ok: false as const }
  try {
    await applyReview(
      createDb(env.DB),
      userId,
      cardId,
      grade,
      mode,
      form.get('typed') ? String(form.get('typed')) : null,
      Date.now(),
    )
    return { ok: true as const }
  } catch (err) {
    console.error(`review submission failed: ${err}`)
    context.log.error('review submission failed', { user_id: userId, card_id: cardId }, err)
    return { ok: false as const }
  }
}

// useFetcher (not a navigating Form) so a network failure keeps the revealed card
// on screen — the grade is "held in memory" (spec) and the user just taps again.
function GradeButtons({ cardId, mode, typed, suggested }: { cardId: number; mode: string; typed?: string; suggested?: Grade }) {
  const t = useT().review
  const fetcher = useFetcher<typeof action>()
  const failed = fetcher.state === 'idle' && fetcher.data?.ok === false
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return
      const grade = KEY_TO_GRADE[e.key]
      if (!grade) return
      const el = e.target
      // the audio seek bar is an <input type=range> that takes focus on a click, yet ignores digits, so grading still works there
      if (el instanceof HTMLElement && ((el instanceof HTMLInputElement && el.type !== 'range') || el.tagName === 'TEXTAREA' || el.isContentEditable)) return
      if (fetcher.state !== 'idle') return
      e.preventDefault()
      fetcher.submit(
        { cardId: String(cardId), mode, grade, ...(typed !== undefined ? { typed } : {}) },
        { method: 'post' },
      )
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [fetcher, cardId, mode, typed])
  return (
    <fetcher.Form method="post" className="grades">
      <input type="hidden" name="cardId" value={cardId} />
      <input type="hidden" name="mode" value={mode} />
      {typed !== undefined && <input type="hidden" name="typed" value={typed} />}
      {(['again', 'good', 'easy'] as const).map((grade, i) => (
        <button
          key={grade}
          name="grade"
          value={grade}
          className={grade === suggested ? 'grade-suggested' : undefined}
          disabled={fetcher.state !== 'idle'}
        >
          {t.grades[grade]} <kbd>{i + 1}</kbd>
        </button>
      ))}
      {failed && <p className="error">{t.gradeFailed}</p>}
    </fetcher.Form>
  )
}

export default function Review({ loaderData }: Route.ComponentProps) {
  const tAll = useT()
  const t = tAll.review
  const [params, setParams] = useSearchParams()
  const mode = params.get('mode') === 'flip' ? 'flip' : 'write'
  const card = loaderData.due[0] // action revalidates the loader → next card appears

  if (loaderData.finish) {
    const { done, streak } = loaderData.finish
    return (
      <main className="page task-screen">
        <TaskHead to="/" label={t.close} icon="close"><h1>{t.title}</h1></TaskHead>
        <TaskFinish title={t.allDone} line={done !== null ? tAll.home.doneReviewed(done) : null} streak={streak}>
          {/* reviews done today mean there are learned cards to practise */}
          {done !== null && <Link to="/practice" className="soft-link">{tAll.practice.keepGoing}</Link>}
        </TaskFinish>
      </main>
    )
  }

  const { doneToday } = loaderData
  const left = loaderData.due.length

  return (
    <main className="page task-screen">
      <h1 className="visually-hidden">{t.title}</h1>
      <TaskHead to="/" label={t.close} icon="close">
        {/* an Again-graded card stays due, so doneToday can grow while left doesn't drop */}
        <ProgressBar value={doneToday} max={doneToday + left} label={t.progress} />
        <span className="muted">{t.left(left)}</span>
      </TaskHead>
      <ModeSwitch mode={mode} onChange={(option) => setParams({ mode: option })} />
      {mode === 'flip'
        ? <FlipCard key={card.id} card={card} actions={<GradeButtons cardId={card.id} mode="flip" />} />
        : <WriteCard key={card.id} card={card} actions={(typed, suggested) => (
            <>
              {suggested && <p className="section-label">{t.suggested} {t.grades[suggested].toLowerCase()}</p>}
              <GradeButtons cardId={card.id} mode="write" typed={typed} suggested={suggested ?? undefined} />
            </>
          )} />}
    </main>
  )
}

export function ErrorBoundary() {
  const t = useT().review
  return (
    <main className="page">
      <p className="error">{t.submitError}</p>
      <a href="/review">{t.backToReview}</a>
    </main>
  )
}
