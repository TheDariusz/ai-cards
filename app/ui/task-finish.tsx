import { useEffect, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'
import { useT } from '../lib/i18n'
import { Icon } from './icons'

// The closing moment of Learn and Review: what was achieved, the streak once today counts, and the way back.
export function TaskFinish({ title, line, streak, children }: {
  title: string
  line: string | null
  streak: number | null
  children?: ReactNode // a secondary action under the way back
}) {
  const t = useT()
  const navigate = useNavigate()
  // Enter is the way back, as the main button. A held-down Enter (repeat) must not skip
  // this screen, and a focused control keeps its own Enter.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' || e.defaultPrevented || e.repeat || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || e.isComposing) return
      const el = e.target
      if (el instanceof HTMLElement && el.closest('a, button, input, textarea, select, [contenteditable]')) return
      e.preventDefault()
      navigate('/')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [navigate])
  return (
    <section className="task-finish">
      <span className="task-finish-mark"><Icon name="check" /></span>
      <h2>{title}</h2>
      {line && <p>{line}</p>}
      {streak !== null && (
        <p className="task-finish-streak">
          {t.streak.dayCounted}
          <span><Icon name="flame" />{streak} {t.streak.inARow(streak)}</span>
        </p>
      )}
      <Link to="/" className="finish-action">{t.common.backToToday}</Link>
      {children}
    </section>
  )
}
