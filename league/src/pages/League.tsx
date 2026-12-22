import { useMemo, useState } from 'react'
import type { CSSProperties } from 'react'
import { Crest } from '../Crest'
import { ASSISTERS, LEAGUE, MATCHES, RANK_BY_WEEK, RECENT, SCORERS, TABLE, TEAMS, TOTAL, UPCOMING, WEEKS, fmtDate, headToHead, signed, sideOf, teamById } from '../data'
import type { PlayerRow, Team } from '../data'
import { Compare, CopyButton, Form, MatchRow, Section, TeamLink, useWidth } from '../ui'

const TABS = [['league', '순위'], ['matches', '경기'], ['records', '선수 기록'], ['versus', '맞대결']]
const left = (t: Team) => (TEAMS.length - 1) * LEAGUE.legs - TABLE.find((r) => r.team === t)!.p

function titleRace() {
  const [first, ...rest] = TABLE
  const ceiling = Math.max(...rest.map((r) => r.pts + left(r.team) * 3))
  const need = ceiling + 1 - first.pts
  if (need <= 0) return `${first.team.name} 우승 확정`
  if (need <= left(first.team) * 3) return `${first.team.name}, ${Math.ceil(need / 3)}승만 더 하면 우승 확정`
  return `${first.team.name} 선두, 승점 ${first.pts - rest[0].pts}점 차`
}

export function LeagueHead({ tab }: { tab: string }) {
  const done = Math.round((MATCHES.length / TOTAL) * 100)
  return (
    <div className="masthead">
      <div className="wrap">
        <div className="mast-row">
          <Crest team={TABLE[0].team} size={76} />
          <div>
            <h1>{LEAGUE.name} {LEAGUE.season}</h1>
            <p>{fmtDate(LEAGUE.start)} ~ {fmtDate(LEAGUE.end)}, {TEAMS.length}명, 서로 {LEAGUE.legs}번씩</p>
          </div>
          <CopyButton className="btn yellow" text={() => window.location.href}>순위표 링크 복사</CopyButton>
        </div>
        <div className="progress"><div><i style={{ width: `${done}%` }} /></div><span>{TOTAL}경기 중 <b>{MATCHES.length}</b>경기 완료</span></div>
        <nav className="tabs" aria-label="리그 메뉴">{TABS.map(([id, label]) => <a key={id} href={`#${id}`} aria-current={tab === id ? 'page' : undefined}>{label}</a>)}</nav>
      </div>
    </div>
  )
}

function RankChart() {
  const [ref, w] = useWidth<HTMLDivElement>()
  const [pick, setPick] = useState(TABLE[0].team.id)
  const row = 38
  const h = TEAMS.length * row + 30
  const x = (i: number) => 26 + (i * (w - 70)) / (WEEKS.length - 1)
  const y = (rank: number) => 18 + (rank - 1) * row
  return (
    <div className="rank-chart" ref={ref}>
      <svg width={w} height={h} role="img" aria-label="주차별 순위 변동">
        {TEAMS.map((_, i) => <g key={i}><line x1="22" x2={w - 40} y1={y(i + 1)} y2={y(i + 1)} className="grid" /><text x="4" y={y(i + 1) + 5}>{i + 1}</text></g>)}
        {[...TABLE].sort((a, b) => Number(a.team.id === pick) - Number(b.team.id === pick)).map(({ team }) => {
          const pts = RANK_BY_WEEK.map((r, i) => [x(i), y(r[team.id])])
          const d = pts.map(([px, py], i) => {
            if (!i) return `M${px} ${py}`
            const mid = (pts[i - 1][0] + px) / 2
            return `C${mid} ${pts[i - 1][1]} ${mid} ${py} ${px} ${py}`
          }).join('')
          const on = team.id === pick
          return <g key={team.id} className={on ? 'on' : 'off'} style={{ '--c': team.crest.a } as CSSProperties}><path d={d} fill="none" />{on && pts.map(([px, py], i) => <circle key={i} cx={px} cy={py} r="5" />)}</g>
        })}
        {WEEKS.map((n, i) => <text key={n} x={x(i)} y={h - 2} textAnchor={i === WEEKS.length - 1 ? 'end' : 'middle'}>{i === WEEKS.length - 1 ? '현재' : `${n}주`}</text>)}
      </svg>
      <div className="rank-picks">{TABLE.map(({ team, rank }) => (
        <button key={team.id} type="button" style={{ top: y(rank) - 18 }} aria-pressed={pick === team.id} aria-label={`${team.name} 순위 변동 보기`} title={team.name} onClick={() => setPick(team.id)} onMouseEnter={() => setPick(team.id)}><Crest team={team} size={27} /></button>
      ))}</div>
      <p className="note"><b>{teamById(pick)!.name}</b> {RANK_BY_WEEK.map((r) => r[pick]).join(' → ')}위. 엠블럼을 누르면 다른 구단을 볼 수 있습니다.</p>
    </div>
  )
}

export function Table() {
  const big = [...MATCHES].slice(-14).sort((a, b) => b.score[0] + b.score[1] - a.score[0] - a.score[1])[0]
  return (
    <div className="wrap cols">
      <div>
        <Section title={titleRace()} more={<span className="muted">{fmtDate(MATCHES[MATCHES.length - 1].date)} 경기까지 반영</span>}>
          <table className="standing">
            <thead><tr><th>순위</th><th>구단</th><th>경기</th><th>승</th><th>무</th><th>패</th><th className="hide-m">득점</th><th className="hide-m">실점</th><th>득실</th><th className="hide-m">최근 5경기</th><th>승점</th></tr></thead>
            <tbody>{TABLE.map((r) => {
              const before = RANK_BY_WEEK[RANK_BY_WEEK.length - 3]?.[r.team.id] ?? r.rank
              const move = before - r.rank
              return (
                <tr key={r.team.id} className={r.rank === 1 ? 'first' : r.rank === TABLE.length ? 'last' : ''}>
                  <td className="num">{r.rank}<small className={move > 0 ? 'up' : move < 0 ? 'down' : ''}>{move > 0 ? `▲${move}` : move < 0 ? `▼${-move}` : ''}</small></td>
                  <td><TeamLink team={r.team} /></td>
                  <td>{r.p}</td><td>{r.w}</td><td>{r.d}</td><td>{r.l}</td><td className="hide-m">{r.gf}</td><td className="hide-m">{r.ga}</td><td>{signed(r.gd)}</td>
                  <td className="hide-m"><Form list={r.form} /></td><td className="pts">{r.pts}</td>
                </tr>
              )
            })}</tbody>
          </table>
          <p className="penalty">꼴찌 벌칙은 <b>{LEAGUE.penalty}</b>. 지금은 {TABLE[TABLE.length - 1].team.name} 차례입니다.</p>
        </Section>
        <Section title="주차별 순위 변동"><RankChart /></Section>
      </div>
      <aside>
        <a className="spot" href={`#match-${big.id}`}>
          <span>최근 가장 골이 많이 터진 경기</span>
          <span className="spot-main"><Crest team={big.teams[0]} size={62} /><b>{big.score[0]}</b><b>{big.score[1]}</b><Crest team={big.teams[1]} size={62} /></span>
          <span className="spot-names"><b>{big.teams[0].name}</b><b>{big.teams[1].name}</b></span>
        </a>
        <Section title="득점 순위" more={<a href="#records">전체</a>}><Scorers list={SCORERS.slice(0, 5)} by="goals" /></Section>
        <Section title="최근 경기" more={<a href="#matches">전체</a>}><div className="tight">{RECENT.slice(0, 5).map((m) => <MatchRow key={m.id} match={m} />)}</div></Section>
      </aside>
    </div>
  )
}

function Scorers({ list, by }: { list: PlayerRow[]; by: 'goals' | 'assists' }) {
  const max = list[0][by]
  return (
    <ol className="scorers">{list.map((p, i) => (
      <li key={p.team.id + p.name}>
        <span className="num">{list.findIndex((q) => q[by] === p[by]) + 1 || i + 1}</span><Crest team={p.team} size={26} />
        <span><b>{p.name}</b><small>{p.team.name}</small></span>
        <span className="bar" aria-hidden="true"><i style={{ width: `${(p[by] / max) * 100}%`, '--c': p.team.crest.a } as CSSProperties} /></span>
        <strong>{p[by]}</strong>
      </li>
    ))}</ol>
  )
}

export function Matches() {
  const [team, setTeam] = useState('all')
  const list = RECENT.filter((m) => team === 'all' || m.teams.some((t) => t.id === team))
  const next = UPCOMING.filter((p) => team === 'all' || p.some((t) => t.id === team))
  const days = useMemo(() => {
    const map = new Map<string, typeof list>()
    list.forEach((m) => map.set(fmtDate(m.date), [...(map.get(fmtDate(m.date)) ?? []), m]))
    return [...map]
  }, [team]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="wrap">
      <div className="chips" role="group" aria-label="구단 고르기">
        <button type="button" aria-pressed={team === 'all'} onClick={() => setTeam('all')}>전체</button>
        {TEAMS.map((t) => <button key={t.id} type="button" aria-pressed={team === t.id} onClick={() => setTeam(t.id)}><Crest team={t} size={20} />{t.name}</button>)}
      </div>
      <div className="cols">
        <Section title={`지난 경기 ${list.length}`}>{days.map(([day, ms]) => <div className="day" key={day}><h3>{day}</h3>{ms.map((m) => <MatchRow key={m.id} match={m} showDate={false} />)}</div>)}</Section>
        <aside>
          <Section title={`남은 맞대결 ${next.length}`}>
            <ul className="fixtures">{next.map(([a, b], i) => <li key={i}><b>{a.name}</b><Crest team={a} size={26} /><i>vs</i><Crest team={b} size={26} /><b>{b.name}</b></li>)}</ul>
            <p className="note">시간은 정하지 않습니다. {fmtDate(LEAGUE.end)}까지 붙으면 자동으로 집계됩니다.</p>
          </Section>
        </aside>
      </div>
    </div>
  )
}

export function Records() {
  const sum = (f: (i: number) => number) => TABLE.map((r) => ({ team: r.team, v: f(TABLE.indexOf(r)) }))
  const clean = sum((i) => TABLE[i].matches.filter((m) => m.score[1 - sideOf(m, TABLE[i].team)!] === 0).length).sort((a, b) => b.v - a.v)[0]
  const goals = MATCHES.reduce((s, m) => s + m.goals.length, 0)
  const late = MATCHES.reduce((s, m) => s + m.goals.filter((g) => g.minute >= 80).length, 0)
  const wide = [...MATCHES].sort((a, b) => Math.abs(b.score[0] - b.score[1]) - Math.abs(a.score[0] - a.score[1]))[0]
  return (
    <div className="wrap">
      <dl className="facts">
        <div><dt>총 득점</dt><dd>{goals}</dd><p>경기당 {(goals / MATCHES.length).toFixed(1)}골</p></div>
        <div><dt>80분 이후 골</dt><dd>{late}</dd><p>전체 골의 {Math.round((late / goals) * 100)}%</p></div>
        <div><dt>최다 무실점</dt><dd>{clean.v}</dd><p>{clean.team.name}</p></div>
        <div><dt>최다 점수 차</dt><dd>{Math.max(...wide.score)}:{Math.min(...wide.score)}</dd><p><a href={`#match-${wide.id}`}>{wide.teams[0].name} 대 {wide.teams[1].name}</a></p></div>
      </dl>
      <div className="cols even">
        <Section title="득점 순위"><Scorers list={SCORERS.slice(0, 12)} by="goals" /></Section>
        <Section title="도움 순위"><Scorers list={ASSISTERS.slice(0, 12)} by="assists" /></Section>
      </div>
    </div>
  )
}

export function Versus() {
  const [ids, setIds] = useState([TABLE[0].team.id, TABLE[1].team.id])
  const [a, b] = ids.map((id) => teamById(id)!)
  const h = headToHead(a, b)
  const choose = (i: 0 | 1, id: string) => setIds(ids[1 - i] === id ? [ids[1], ids[0]] : i ? [ids[0], id] : [id, ids[1]])
  const select = (i: 0 | 1) => (
    <span className="pick"><Crest team={i ? b : a} size={92} />
      <select id={`versus-${i}`} aria-label={i ? '오른쪽 구단' : '왼쪽 구단'} value={ids[i]} onChange={(e) => choose(i, e.target.value)}>{TEAMS.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
    </span>
  )
  return (
    <div className="wrap cols">
      <Section title={h.w === h.l ? '우열을 못 가렸습니다' : `${h.w > h.l ? a.name : b.name} 우세`} className="versus-main">
        <div className="duel">{select(0)}<span className="tally"><b>{h.w}</b><small>승</small><b>{h.d}</b><small>무</small><b>{h.l}</b><small>패</small></span>{select(1)}</div>
        <Compare label="승리" a={h.w} b={h.l} /><Compare label="득점" a={h.gf} b={h.ga} />
        <div className="tight">{[...h.list].reverse().map((m) => <MatchRow key={m.id} match={m} />)}</div>
      </Section>
      <Section title="전체 상성표">
        <table className="matrix">
          <thead><tr><th aria-label="구단" />{TABLE.map((r) => <th key={r.team.id}><Crest team={r.team} size={24} /></th>)}</tr></thead>
          <tbody>{TABLE.map((r) => (
            <tr key={r.team.id}><th><Crest team={r.team} size={24} /></th>{TABLE.map((o) => {
              if (o === r) return <td key={o.team.id} className="self" />
              const v = headToHead(r.team, o.team)
              const on = ids[0] === r.team.id && ids[1] === o.team.id
              return <td key={o.team.id}><button type="button" className={v.w > v.l ? 'win' : v.w < v.l ? 'loss' : 'draw'} aria-pressed={on} aria-label={`${r.team.name} 대 ${o.team.name}, ${v.w}승 ${v.d}무 ${v.l}패`} onClick={() => setIds([r.team.id, o.team.id])}>{v.w}-{v.l}</button></td>
            })}</tr>
          ))}</tbody>
        </table>
        <p className="note">가로줄 구단 기준 이긴 횟수와 진 횟수입니다. 칸을 누르면 두 구단의 전적이 나옵니다.</p>
      </Section>
    </div>
  )
}
