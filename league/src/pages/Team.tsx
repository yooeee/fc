import type { CSSProperties } from 'react'
import { Crest } from '../Crest'
import { PLAYERS, TABLE, TEAMS, headToHead, signed } from '../data'
import type { Team } from '../data'
import { Form, MatchRow, Section, TeamLink } from '../ui'

export default function TeamPage({ team }: { team: Team }) {
  const r = TABLE.find((x) => x.team === team)!
  const versus = TEAMS.filter((t) => t !== team).map((o) => ({ o, ...headToHead(team, o) }))
    .sort((x, y) => (y.w * 3 + y.d) / (y.list.length || 1) - (x.w * 3 + x.d) / (x.list.length || 1) || y.gf - y.ga - x.gf + x.ga)
  const prey = versus[0]
  const nemesis = versus[versus.length - 1]
  const squad = PLAYERS.filter((p) => p.team === team).sort((a, b) => b.goals - a.goals || b.assists - a.assists)
  return (
    <>
      <div className="masthead team-head" style={{ '--club': team.crest.a } as CSSProperties}>
        <div className="wrap">
          <span className="ghost-crest" aria-hidden="true"><Crest team={team} size={420} /></span>
          <p className="crumb"><a href="#league">순위</a><span>{r.rank}위</span></p>
          <div className="mast-row"><Crest team={team} size={120} /><div><h1>{team.name}</h1><p>{r.p}경기 {r.w}승 {r.d}무 {r.l}패</p><Form list={r.form} /></div></div>
          <dl className="team-facts"><div><dt>승점</dt><dd>{r.pts}</dd></div><div><dt>득점</dt><dd>{r.gf}</dd></div><div><dt>실점</dt><dd>{r.ga}</dd></div><div><dt>득실</dt><dd>{signed(r.gd)}</dd></div><div><dt>승률</dt><dd>{Math.round((r.w / r.p) * 100)}%</dd></div></dl>
        </div>
      </div>
      <div className="wrap cols">
        <div>
          <Section title={`${prey.o.name}에게 강하고, ${nemesis.o.name}에게 약합니다`}>
            <ul className="foes">{versus.map((v) => (
              <li key={v.o.id}><TeamLink team={v.o} /><span className="wdl" aria-hidden="true">{v.w > 0 && <i className="win" style={{ flex: v.w }} />}{v.d > 0 && <i className="draw" style={{ flex: v.d }} />}{v.l > 0 && <i className="loss" style={{ flex: v.l }} />}</span><span>{v.w}승 {v.d}무 {v.l}패</span></li>
            ))}</ul>
          </Section>
          <Section title="최근 경기">{[...r.matches].reverse().slice(0, 8).map((m) => <MatchRow key={m.id} match={m} />)}</Section>
        </div>
        <aside>
          <Section title="선수 기록">
            <table className="squad"><thead><tr><th>선수</th><th>골</th><th>도움</th></tr></thead><tbody>{squad.map((p) => <tr key={p.name}><td><b>{p.name}</b></td><td>{p.goals}</td><td>{p.assists}</td></tr>)}</tbody></table>
          </Section>
        </aside>
      </div>
    </>
  )
}
