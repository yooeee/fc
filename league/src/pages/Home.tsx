import { useState } from 'react'
import { Crest, CrestMark } from '../Crest'
import { Ball, Scene } from '../Scene'
import { LEAGUE, RECENT, SCORERS, TABLE, TEAMS, fmtDate, headToHead, signed } from '../data'
import type { CrestSpec } from '../data'
import { randomCrest } from '../crests'
import { Form, MatchRow } from '../ui'

const FAQ = [
  ['어떤 경기가 집계되나요?', '리그 기간 안에 참가자끼리 치른 클래식 1on1 친선 경기만 집계합니다. 공식경기나 감독모드 기록은 섞이지 않습니다.'],
  ['친구들도 전부 가입해야 하나요?', '아니요. 방장이 구단주명만 등록하면 됩니다. 친구들은 받은 링크로 순위를 바로 볼 수 있습니다.'],
  ['경기 결과를 직접 입력해야 하나요?', '입력하지 않습니다. 구단주별 최근 경기에서 참가자끼리 붙은 경기를 찾아 순위표에 더합니다.'],
  ['정해진 횟수보다 더 많이 붙으면요?', '리그를 만들 때 정한 맞대결 횟수까지만 순위에 넣고, 나머지는 상대 전적에만 남깁니다.'],
]

export default function Home() {
  const big = RECENT[0]
  const [a, b] = big.teams
  const h = headToHead(TEAMS[0], TEAMS[2])
  const [crests, setCrests] = useState<CrestSpec[]>(() => TEAMS.map((t) => t.crest))
  return (
    <>
      <section className="hero">
        <Scene />
        <div className="wrap hero-in">
          <div className="hero-copy">
            <h1><span>친구끼리 붙은 경기, </span><span>순위는 알아서 쌓입니다</span></h1>
            <p>구단주명만 등록해 두세요. FC 온라인에서 평소처럼 붙으면 순위표와 득점왕, 상대 전적이 저절로 채워집니다.</p>
            <div className="actions"><a className="btn yellow" href="#new">리그 만들기</a><a className="btn ghost" href="#league">예시 리그 보기</a></div>
          </div>
          <a className="versus" href={`#match-${big.id}`} aria-label={`${a.name} ${big.score[0]} 대 ${big.score[1]} ${b.name}, 경기 상세 보기`}>
            <span className="banner"><Crest team={a} size={190} /></span>
            <span className="board">
              <small>{fmtDate(big.date)}</small>
              <span><b>{big.score[0]}</b><b>{big.score[1]}</b></span>
              <span className="names"><i>{a.name}</i><i>{b.name}</i></span>
            </span>
            <span className="banner"><Crest team={b} size={190} /></span>
            <Ball />
          </a>
        </div>
      </section>

      <section className="band">
        <div className="wrap split">
          <div>
            <h2 className="big">한 판 끝날 때마다 순위표가 바뀝니다</h2>
            <p className="lead-text">승점, 골득실, 최근 5경기까지 계산해 둡니다. 순위표 링크 하나만 단톡방에 올려두면 됩니다.</p>
            <div className="mini-matches">{RECENT.slice(0, 4).map((m) => <MatchRow key={m.id} match={m} />)}</div>
          </div>
          <div className="mini-table">
            <header><CrestMark spec={TEAMS[0].crest} size={30} /><b>{LEAGUE.name} {LEAGUE.season}</b><a href="#league">전체 보기</a></header>
            <table>
              <thead><tr><th>순위</th><th>구단</th><th>득실</th><th className="hide-s">최근 5경기</th><th>승점</th></tr></thead>
              <tbody>{TABLE.map((r) => (
                <tr key={r.team.id} className={r.rank === 1 ? 'first' : r.rank === TABLE.length ? 'last' : ''}>
                  <td className="num">{r.rank}</td>
                  <td><a className="team-link" href={`#team-${r.team.id}`}><Crest team={r.team} size={24} /><b>{r.team.name}</b></a></td>
                  <td>{signed(r.gd)}</td><td className="hide-s"><Form list={r.form} /></td><td className="pts">{r.pts}</td>
                </tr>
              ))}</tbody>
            </table>
            <p className="penalty">꼴찌 벌칙 <b>{LEAGUE.penalty}</b></p>
          </div>
        </div>
      </section>

      <section className="band yellow-band">
        <div className="wrap rivalry">
          <div>
            <h2 className="big">“내가 너한테 더 많이 이겼어”를 숫자로 끝냅니다</h2>
            <p className="lead-text">둘 사이의 전적만 따로 모아 보여줍니다. 누가 천적이고 누가 승점 자판기인지 한눈에 보입니다.</p>
            <a className="btn dark" href="#versus">맞대결 전적 보기</a>
          </div>
          <div className="rivalry-card">
            <span><Crest team={TEAMS[0]} size={104} /><b>{TEAMS[0].name}</b></span>
            <span className="tally"><b>{h.w}</b><small>승</small><b>{h.d}</b><small>무</small><b>{h.l}</b><small>패</small></span>
            <span><Crest team={TEAMS[2]} size={104} /><b>{TEAMS[2].name}</b></span>
          </div>
        </div>
      </section>

      <section className="band">
        <div className="wrap">
          <div className="crest-head">
            <div>
              <h2 className="big">구단마다 엠블럼 하나씩</h2>
              <p className="lead-text">방패 모양, 무늬, 색, 문양을 골라 우리 구단 엠블럼을 만듭니다. 순위표와 경기 화면에 그대로 쓰입니다.</p>
            </div>
            <button type="button" className="btn" onClick={() => setCrests(crests.map(() => randomCrest()))}>새로 뽑기</button>
          </div>
          <div className="crest-wall">{crests.map((spec, i) => <CrestMark key={i} spec={spec} size={108} />)}</div>
        </div>
      </section>

      <section className="band steps-band">
        <div className="wrap steps">
          <div><h3>리그를 만듭니다</h3><p>이름과 기간, 맞대결 횟수, 꼴찌 벌칙을 정합니다.</p></div>
          <div><h3>구단주명을 등록합니다</h3><p>최대 12명까지. 친구가 가입하지 않아도 됩니다.</p></div>
          <div><h3>평소처럼 붙습니다</h3><p>친선 경기가 끝나면 결과를 찾아 순위에 더합니다.</p></div>
          <div><h3>시즌이 끝나면 시상합니다</h3><p>우승, 득점왕, 꼴찌가 정해집니다. 지금 득점 선두는 {SCORERS[0].team.name}의 {SCORERS[0].name}({SCORERS[0].goals}골).</p></div>
        </div>
      </section>

      <section className="band">
        <div className="wrap faq">
          <h2 className="big">자주 묻는 질문</h2>
          <div>{FAQ.map(([q, text], i) => <details key={q} open={i === 0}><summary>{q}</summary><p>{text}</p></details>)}</div>
        </div>
      </section>

      <section className="closing"><div className="wrap"><h2 className="big">이번 주 금요일부터 시작해 보세요</h2><a className="btn yellow" href="#new">리그 만들기</a></div></section>
    </>
  )
}
