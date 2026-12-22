import { useEffect } from 'react'
import { MATCHES, LEAGUE, teamById } from './data'
import Create from './pages/Create'
import Home from './pages/Home'
import { LeagueHead, Matches, Records, Table, Versus } from './pages/League'
import MatchPage from './pages/Match'
import TeamPage from './pages/Team'
import { useRoute } from './ui'

const VIEWS = { league: [Table, '순위'], matches: [Matches, '경기'], records: [Records, '선수 기록'], versus: [Versus, '맞대결'] } as const

const Logo = () => (
  <a className="logo" href="#home" aria-label="맞대결 첫 화면">
    <svg width="30" height="30" viewBox="0 0 64 64" aria-hidden="true"><path d="M8 8h22v48C16 51 8 42 8 30z" fill="#ffd21f" /><path d="M56 8H34v48c14-5 22-14 22-26z" fill="#fff" /></svg>
    맞대결
  </a>
)

function resolve(route: string) {
  if (route in VIEWS) {
    const [View, title] = VIEWS[route as keyof typeof VIEWS]
    return { title: `${LEAGUE.name} ${title}`, el: <><LeagueHead tab={route} /><View /></> }
  }
  const match = MATCHES.find((m) => route === `match-${m.id}`)
  if (match) return { title: `${match.teams[0].name} ${match.score.join(':')} ${match.teams[1].name}`, el: <MatchPage key={match.id} match={match} /> }
  const team = route.startsWith('team-') ? teamById(route.slice(5)) : undefined
  if (team) return { title: team.name, el: <TeamPage key={team.id} team={team} /> }
  if (route === 'new') return { title: '새 리그 만들기', el: <Create /> }
  return { title: '', el: <Home /> }
}

export default function App() {
  const route = useRoute()
  const { title, el } = resolve(route)
  useEffect(() => { document.title = title ? `${title} | 맞대결` : '맞대결 친구 리그' }, [title])
  return (
    <>
      <header className="top"><div className="wrap">
        <Logo />
        <nav aria-label="주 메뉴">{Object.entries(VIEWS).map(([id, [, label]]) => <a key={id} href={`#${id}`} aria-current={route === id ? 'page' : undefined}>{label}</a>)}</nav>
        <a className="btn yellow" href="#new">리그 만들기</a>
      </div></header>
      <main>{el}</main>
      <footer className="foot"><div className="wrap">
        <Logo />
        <p>디자인 미리보기입니다. 화면의 리그, 구단주, 경기 기록은 모두 예시로 만든 데이터이며 넥슨과 관계없는 개인 프로젝트입니다.</p>
        <nav aria-label="바닥 메뉴"><a href="#league">예시 리그</a><a href="#new">리그 만들기</a><a href="https://github.com/yooeee/fc">GitHub</a></nav>
      </div></footer>
    </>
  )
}
