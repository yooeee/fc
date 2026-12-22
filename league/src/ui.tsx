import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Crest } from './Crest'
import { fmtDate, fmtTime } from './data'
import type { Match, Result, Team } from './data'

// claude.ai와 GitHub Pages 양쪽에서 동작하도록 라우팅은 단순한 #이름 해시만 쓴다.
export function useRoute() {
  const read = () => window.location.hash.replace(/^#/, '') || 'home'
  const [route, setRoute] = useState(read)
  useEffect(() => {
    const on = () => { setRoute(read()); window.scrollTo(0, 0) }
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  return route
}

export function useWidth<T extends Element>(initial = 640) {
  const ref = useRef<T>(null)
  const [width, setWidth] = useState(initial)
  useEffect(() => {
    if (!ref.current) return
    const watcher = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)))
    watcher.observe(ref.current)
    return () => watcher.disconnect()
  }, [])
  return [ref, width] as const
}

export function CopyButton({ text, children, className = 'btn' }: { text: () => string; children: ReactNode; className?: string }) {
  const [state, setState] = useState<'idle' | 'ok' | 'fail'>('idle')
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text())
      setState('ok')
    } catch {
      setState('fail')
    }
    window.setTimeout(() => setState('idle'), 1800)
  }
  return (
    <button type="button" className={className} onClick={copy} aria-live="polite">
      {state === 'ok' ? '복사했습니다' : state === 'fail' ? '복사가 막혀 있어요' : children}
    </button>
  )
}

const TONE: Record<Result, string> = { 승: 'win', 무: 'draw', 패: 'loss' }
export const Form = ({ list }: { list: Result[] }) => (
  <span className="form">{list.map((r, i) => <i key={i} className={TONE[r]}>{r}</i>)}</span>
)

export const TeamLink = ({ team, size = 28 }: { team: Team; size?: number }) => (
  <a className="team-link" href={`#team-${team.id}`}><Crest team={team} size={size} /><b>{team.name}</b></a>
)

export function MatchRow({ match, showDate = true }: { match: Match; showDate?: boolean }) {
  const [a, b] = match.teams
  const [x, y] = match.score
  return (
    <a className="match-row" href={`#match-${match.id}`}>
      <span className="when">{showDate && <>{fmtDate(match.date)} </>}{fmtTime(match.date)}</span>
      <span className={`side home${x < y ? ' lost' : ''}`}><b>{a.name}</b><Crest team={a} size={26} /></span>
      <span className="score"><b className={x < y ? 'lost' : ''}>{x}</b><b className={y < x ? 'lost' : ''}>{y}</b></span>
      <span className={`side${y < x ? ' lost' : ''}`}><Crest team={b} size={26} /><b>{b.name}</b></span>
    </a>
  )
}

export function Compare({ label, a, b, unit = '' }: { label: string; a: number; b: number; unit?: string }) {
  const sum = a + b || 1
  return (
    <div className="compare">
      <b className={a >= b ? 'lead' : ''}>{a}{unit}</b><span>{label}</span><b className={b >= a ? 'lead' : ''}>{b}{unit}</b>
      <div className="track" aria-hidden="true"><i style={{ width: `${(a / sum) * 100}%` }} /><i style={{ width: `${(b / sum) * 100}%` }} /></div>
    </div>
  )
}

export const Section = ({ title, more, children, className = '' }: { title: string; more?: ReactNode; children: ReactNode; className?: string }) => (
  <section className={`sec ${className}`}><header><h2>{title}</h2>{more}</header>{children}</section>
)
