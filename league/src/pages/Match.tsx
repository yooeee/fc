import { Crest } from '../Crest'
import { MATCHES, fmtDate, fmtTime, headToHead } from '../data'
import type { Goal, Match } from '../data'
import { Compare, MatchRow, Section } from '../ui'

function ShotMap({ match }: { match: Match }) {
  // 왼쪽 골대는 홈 팀이 지키고, 두 팀의 슈팅은 각자 공격하는 골대 쪽에 찍는다.
  return (
    <svg className="shots" viewBox="0 0 600 372" role="img" aria-label="슈팅 위치">
      <rect width="600" height="372" fill="#12703f" />
      {[0, 2, 4, 6, 8].map((i) => <rect key={i} x={i * 60} width="60" height="372" fill="#fff" opacity=".055" />)}
      <g fill="none" stroke="#fff" strokeOpacity=".75" strokeWidth="2.5">
        <path d="M12 12h576v348H12zM300 12v348" /><circle cx="300" cy="186" r="50" />
        <path d="M12 88h88v196H12zM12 138h30v96H12zM588 88h-88v196h88zM588 138h-30v96h30z" />
      </g>
      {[...match.shots].sort((a, b) => Number(a.kind === 'goal') - Number(b.kind === 'goal')).map((s, i) => {
        const dx = 12 + s.x * 288
        const cx = s.side === 0 ? 600 - dx : dx
        const color = match.teams[s.side].crest.a
        return <circle key={i} cx={cx} cy={12 + s.y * 348} r={s.kind === 'goal' ? 11 : 7.5} fill={s.kind === 'off' ? 'none' : s.kind === 'goal' ? '#ffd21f' : '#fff'} stroke={s.kind === 'off' ? '#fff' : color} strokeWidth={s.kind === 'goal' ? 4 : 3} />
      })}
    </svg>
  )
}

const names = (goals: Goal[]) => {
  const map = new Map<string, number[]>()
  goals.forEach((g) => map.set(g.scorer, [...(map.get(g.scorer) ?? []), g.minute]))
  return [...map].map(([name, mins]) => <li key={name}>{name} {mins.map((m) => `${m}′`).join(', ')}</li>)
}

export default function MatchPage({ match }: { match: Match }) {
  const [a, b] = match.teams
  const [s, t] = match.stats
  const h = headToHead(a, b)
  const others = h.list.filter((m) => m !== match)
  const i = MATCHES.indexOf(match)
  return (
    <>
      <div className="masthead match-head">
        <div className="wrap">
          <p className="crumb"><a href="#matches">경기</a><span>{match.week}주차, {fmtDate(match.date)} {fmtTime(match.date)}</span></p>
          <div className="scoreline">
            <a href={`#team-${a.id}`}><Crest team={a} size={128} /><b>{a.name}</b></a>
            <h1 aria-label={`${a.name} ${match.score[0]} 대 ${match.score[1]} ${b.name}`}><b>{match.score[0]}</b><b>{match.score[1]}</b></h1>
            <a href={`#team-${b.id}`}><Crest team={b} size={128} /><b>{b.name}</b></a>
          </div>
          <div className="goal-names"><ul>{names(match.goals.filter((g) => !g.side))}</ul><ul>{names(match.goals.filter((g) => g.side))}</ul></div>
        </div>
      </div>
      <div className="wrap cols even">
        <Section title="경기 기록">
          <Compare label="점유율" a={s.possession} b={t.possession} unit="%" /><Compare label="슈팅" a={s.shots} b={t.shots} /><Compare label="유효 슈팅" a={s.onTarget} b={t.onTarget} />
          <Compare label="패스 성공률" a={s.pass} b={t.pass} unit="%" /><Compare label="코너킥" a={s.corners} b={t.corners} /><Compare label="파울" a={s.fouls} b={t.fouls} />
        </Section>
        <Section title="슈팅 위치">
          <ShotMap match={match} />
          <p className="shot-key"><span className="k-goal">골</span><span className="k-on">유효 슈팅</span><span className="k-off">빗나감</span><span>오른쪽 골대로 {a.name}, 왼쪽 골대로 {b.name}</span></p>
        </Section>
        <Section title="골 기록">
          {match.goals.length ? <ol className="goals">{match.goals.map((g, k) => {
            const now = match.goals.slice(0, k + 1).filter((x) => !x.side).length
            return <li key={k} className={g.side ? 'away' : ''}><b className="num">{g.minute}′</b><Crest team={match.teams[g.side]} size={26} /><span><b>{g.scorer}</b>{g.assist && <small>도움 {g.assist}</small>}</span><strong>{now}:{k + 1 - now}</strong></li>
          })}</ol> : <p className="note">양 팀 모두 골이 없었습니다.</p>}
        </Section>
        <Section title={`시즌 맞대결 ${a.name} ${h.w}승 ${h.d}무 ${h.l}패`}>
          {others.length ? others.map((m) => <MatchRow key={m.id} match={m} />) : <p className="note">이번 시즌 두 구단의 첫 경기입니다.</p>}
          <p className="pager">{MATCHES[i - 1] && <a className="btn" href={`#match-${match.id - 1}`}>이전 경기</a>}{MATCHES[i + 1] && <a className="btn" href={`#match-${match.id + 1}`}>다음 경기</a>}</p>
        </Section>
      </div>
    </>
  )
}
