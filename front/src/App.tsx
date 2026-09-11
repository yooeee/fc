import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom'
import Header from './components/Header'
import MatchCard from './components/MatchCard'
import SearchBox from './components/SearchBox'
import SectionTitle from './components/SectionTitle'
import StatCard from './components/StatCard'
import StatusMessage from './components/StatusMessage'
import { api, asArray, asNumber, asString, formatDate, formatNumber, getMatchIdList, isObject } from './api'
import type { JsonObject, MatchDetail, MatchType, PlayerSummary } from './types'

const fallbackMatchTypes: MatchType[] = [
  { matchtype: 50, desc: '공식경기 1vs1' },
  { matchtype: 52, desc: '공식경기 2vs2' },
  { matchtype: 30, desc: '친선 경기' },
]

function getMatchTypeId(item: MatchType): number {
  return asNumber(item.matchtype ?? item.matchType, 0)
}

function getMatchTypeName(item: MatchType): string {
  return asString(item.desc ?? item.name, `매치 ${getMatchTypeId(item)}`)
}

function HomePage() {
  return (
    <main>
      <section className="hero">
        <div className="hero-grid" aria-hidden="true" />
        <div className="hero-content page-shell">
          <div className="hero-copy">
            <span className="hero-kicker"><span className="pulse-dot" /> NEXON OPEN API / FC ONLINE</span>
            <h1>전적을 읽고,<br /><em>다음 경기</em>를 준비하다.</h1>
            <p>구단주명 하나로 기본 정보부터 매치 기록, 등급 이력까지<br className="desktop-only" /> 필요한 데이터를 한 화면에 모았습니다.</p>
            <SearchBox large />
            <div className="hero-footnote"><span>↳</span> 닉네임은 FC 온라인 구단주명과 정확히 일치해야 합니다.</div>
          </div>
          <div className="hero-panel">
            <div className="panel-header"><span>LIVE DATA</span><span className="panel-status">● CONNECTED</span></div>
            <div className="panel-number">04<span> / 08</span></div>
            <div className="panel-caption">API ENDPOINTS READY</div>
            <div className="panel-bars" aria-hidden="true">
              <span style={{ height: '42%' }} /><span style={{ height: '75%' }} /><span style={{ height: '53%' }} /><span style={{ height: '92%' }} /><span style={{ height: '65%' }} /><span style={{ height: '83%' }} /><span style={{ height: '48%' }} /><span style={{ height: '70%' }} />
            </div>
            <div className="panel-bottom"><span>match / player / ranker / meta</span><span>FC//SCAN</span></div>
          </div>
        </div>
      </section>

      <section className="page-shell intro-section">
        <div className="intro-label"><span className="eyebrow">WHY FC//SCAN</span><span className="intro-line" /></div>
        <div className="intro-copy"><h2>플레이 기록을<br /><span>데이터로 바라보는 법.</span></h2><p>공식 API 기반으로 수집한 데이터를 복잡한 숫자 대신, 빠르게 판단할 수 있는 흐름으로 보여줍니다.</p></div>
      </section>

      <section className="page-shell feature-grid">
        <article className="feature-card feature-dark"><span className="feature-index">01 / PLAYER</span><strong>구단주<br />프로필</strong><p>레벨, OUID, 역대 최고 등급을 한 번에 확인합니다.</p><span className="feature-icon">◎</span></article>
        <article className="feature-card"><span className="feature-index">02 / MATCH</span><strong>최근 경기<br />리포트</strong><p>승패와 주요 경기 지표를 최신순으로 정리합니다.</p><span className="feature-icon">↗</span></article>
        <article className="feature-card feature-green"><span className="feature-index">03 / DATA</span><strong>메타데이터<br />센터</strong><p>매치 종류, 시즌, 등급 정보를 기준표로 제공합니다.</p><span className="feature-icon">⌁</span></article>
      </section>

      <section className="page-shell api-strip">
        <div><span className="eyebrow">BUILT WITH OFFICIAL DATA</span><strong>NEXON OPEN API</strong></div>
        <div className="strip-list"><span>ACCOUNT</span><span>MATCH</span><span>RANKER</span><span>METADATA</span></div>
      </section>
    </main>
  )
}

function LookupPage() {
  const location = useLocation()
  const navigate = useNavigate()
  const [error, setError] = useState('')
  const nickname = useMemo(() => new URLSearchParams(location.search).get('nickname')?.trim() ?? '', [location.search])

  useEffect(() => {
    if (!nickname) {
      navigate('/', { replace: true })
      return
    }
    let active = true
    setError('')
    api.searchPlayer(nickname)
      .then((result) => {
        if (!active) return
        if (!result.ouid) throw new Error('해당 구단주를 찾지 못했습니다.')
        navigate(`/player/${encodeURIComponent(result.ouid)}`, { replace: true, state: { nickname } })
      })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : '구단주 검색에 실패했습니다.')
      })
    return () => { active = false }
  }, [nickname, navigate])

  return (
    <main className="utility-page page-shell">
      {error ? <StatusMessage type="error" message={error} onRetry={() => navigate(`/search?nickname=${encodeURIComponent(nickname)}`)} /> : <StatusMessage type="loading" message={`${nickname} 구단주 데이터를 불러오는 중입니다.`} />}
      {error && <Link className="outline-button" to="/">처음으로 돌아가기</Link>}
    </main>
  )
}

function PlayerPage() {
  const { ouid = '' } = useParams()
  const location = useLocation()
  const [summary, setSummary] = useState<PlayerSummary | null>(null)
  const [matchTypes, setMatchTypes] = useState<MatchType[]>(fallbackMatchTypes)
  const [selectedMatchType, setSelectedMatchType] = useState(50)
  const [matches, setMatches] = useState<MatchDetail[]>([])
  const [loading, setLoading] = useState(true)
  const [matchesLoading, setMatchesLoading] = useState(true)
  const [error, setError] = useState('')
  const [matchesError, setMatchesError] = useState('')
  const matchRequestVersion = useRef(0)
  const stateNickname = (location.state as { nickname?: string } | null)?.nickname

  async function loadSummary() {
    setLoading(true)
    setError('')
    try {
      const playerSummary = await api.getPlayerSummary(ouid)
      const metadata = await api.getMetadata('matchtypes').catch(() => fallbackMatchTypes)
      const types = asArray(metadata) as MatchType[]
      setSummary(playerSummary)
      if (types.length) {
        setMatchTypes(types)
        const firstId = getMatchTypeId(types[0])
        setSelectedMatchType((current) => types.some((item) => getMatchTypeId(item) === current) ? current : firstId)
      }
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : '구단주 정보를 불러오지 못했습니다.')
    } finally {
      setLoading(false)
    }
  }

  async function loadMatches() {
    const requestVersion = ++matchRequestVersion.current
    setMatchesLoading(true)
    setMatchesError('')
    try {
      const ids = getMatchIdList(await api.getMatchIds(ouid, selectedMatchType, 10))
      if (requestVersion !== matchRequestVersion.current) return
      const details: MatchDetail[] = []
      for (const id of ids.slice(0, 10)) {
        if (requestVersion !== matchRequestVersion.current) return
        try {
          details.push(await api.getMatchDetail(id))
        } catch {
          // 일부 매치 상세가 만료된 경우 나머지 경기 기록은 계속 표시한다.
        }
        if (requestVersion !== matchRequestVersion.current) return
      }
      setMatches(details)
      if (ids.length > 0 && details.length === 0) {
        throw new Error('경기 상세 데이터를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.')
      }
    } catch (reason: unknown) {
      if (requestVersion !== matchRequestVersion.current) return
      setMatches([])
      setMatchesError(reason instanceof Error ? reason.message : '매치 기록을 불러오지 못했습니다.')
    } finally {
      if (requestVersion === matchRequestVersion.current) setMatchesLoading(false)
    }
  }

  useEffect(() => { void loadSummary() }, [ouid])
  useEffect(() => {
    if (loading || !summary) return
    void loadMatches()
    return () => { matchRequestVersion.current += 1 }
  }, [ouid, selectedMatchType, summary, loading])

  const basic = summary?.basic ?? {}
  const nickname = asString(basic.nickname, stateNickname ?? '구단주')
  const level = formatNumber(basic.level)
  const maxDivision = asArray(summary?.maxDivision)[0]
  const divisionName = asString(maxDivision?.divisionName ?? maxDivision?.division, '기록 없음')
  const divisionDate = formatDate(maxDivision?.achievementDate)

  if (loading) return <main className="utility-page page-shell"><StatusMessage type="loading" message="구단주 프로필을 불러오는 중입니다." /></main>
  if (error) return <main className="utility-page page-shell"><StatusMessage type="error" message={error} onRetry={() => void loadSummary()} /><Link className="outline-button" to="/">다른 구단주 검색</Link></main>

  return (
    <main className="player-page">
      <div className="page-shell breadcrumb"><Link to="/">전적 검색</Link><span>/</span><strong>{nickname}</strong></div>
      <section className="page-shell player-heading">
        <div>
          <span className="eyebrow">PLAYER PROFILE / {ouid.slice(0, 8)}…</span>
          <h1>{nickname}<span> 님의 기록</span></h1>
          <p>마지막으로 확인한 공식 데이터 기준입니다. 데이터는 넥슨 Open API 갱신 주기에 따라 달라질 수 있습니다.</p>
        </div>
        <Link className="outline-button" to="/">새로 검색 ↗</Link>
      </section>
      <section className="page-shell stats-grid">
        <StatCard label="구단주 레벨" value={level} detail="BASIC PROFILE" accent />
        <StatCard label="역대 최고 등급" value={divisionName} detail={divisionDate} />
        <StatCard label="계정 식별자" value={`${ouid.slice(0, 12)}…`} detail="OUID" />
        <StatCard label="API 상태" value="SYNCED" detail="NEXON OPEN API" />
      </section>
      <section className="page-shell match-section">
        <div className="section-toolbar">
          <SectionTitle eyebrow="RECENT MATCHES" title="최근 경기 기록" description="매치 상세 API를 바탕으로 최근 경기를 정리했습니다." />
          <label className="select-wrap">매치 종류<select value={selectedMatchType} onChange={(event) => setSelectedMatchType(Number(event.target.value))}>{matchTypes.map((item) => <option key={getMatchTypeId(item)} value={getMatchTypeId(item)}>{getMatchTypeName(item)}</option>)}</select></label>
        </div>
        {matchesLoading && <StatusMessage type="loading" message="매치 기록을 불러오는 중입니다." />}
        {!matchesLoading && matchesError && <StatusMessage type="error" message={matchesError} onRetry={() => void loadMatches()} />}
        {!matchesLoading && !matchesError && !matches.length && <StatusMessage type="empty" message="선택한 매치 종류의 기록이 없습니다." />}
        {!matchesLoading && !matchesError && matches.length > 0 && <div className="matches-list">{matches.map((match, index) => <MatchCard key={asString(match.matchId, String(index))} match={match} ouid={ouid} />)}</div>}
      </section>
    </main>
  )
}

function RankersPage() {
  const [matchType, setMatchType] = useState(52)
  const [players, setPlayers] = useState('[]')
  const [result, setResult] = useState<JsonObject | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setLoading(true)
    setError('')
    try {
      const parsed = JSON.parse(players)
      if (!Array.isArray(parsed)) throw new Error('선수 목록은 JSON 배열이어야 합니다.')
      setResult(await api.getRankerStats(matchType, JSON.stringify(parsed)))
    } catch (reason: unknown) {
      setResult(null)
      setError(reason instanceof Error ? reason.message : '랭커 통계를 불러오지 못했습니다.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="utility-page">
      <section className="page-shell content-header"><span className="eyebrow">RANKER LAB / TOP 10,000</span><h1>랭커가 선택한<br /><em>선수 데이터</em></h1><p>선수 식별자(SPID) 목록을 넣으면 해당 선수들이 상위 랭커 경기에서 기록한 통계를 조회합니다.</p></section>
      <section className="page-shell ranker-layout">
        <form className="ranker-form" onSubmit={submit}>
          <label>매치 종류<input type="number" value={matchType} onChange={(event) => setMatchType(Number(event.target.value))} min="1" /></label>
          <label>선수 SPID JSON 배열<textarea value={players} onChange={(event) => setPlayers(event.target.value)} placeholder='["10100001", "20100002"]' rows={6} /></label>
          <button className="primary-button" type="submit" disabled={loading}>{loading ? '조회 중…' : '랭커 통계 조회 ↗'}</button>
          <p className="form-help">공식 랭커 통계 API의 players 파라미터 형식(JSON 배열)을 그대로 사용합니다.</p>
        </form>
        <div className="json-panel">
          <div className="panel-header"><span>RANKER RESPONSE</span><span>JSON</span></div>
          {error && <StatusMessage type="error" message={error} />}
          {!error && !result && <StatusMessage type="empty" message="조회 결과가 이곳에 표시됩니다." />}
          {result && <pre>{JSON.stringify(result, null, 2)}</pre>}
        </div>
      </section>
    </main>
  )
}

function MetadataPage() {
  const [data, setData] = useState<Record<string, JsonObject[]>>({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  async function load() {
    setLoading(true)
    setError('')
    try {
      const [matchtypes, divisions, seasons, positions] = await Promise.all([
        api.getMetadata('matchtypes'), api.getMetadata('divisions'), api.getMetadata('seasons'), api.getMetadata('positions'),
      ])
      setData({ matchtypes: asArray(matchtypes), divisions: asArray(divisions), seasons: asArray(seasons), positions: asArray(positions) })
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : '메타데이터를 불러오지 못했습니다.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { void load() }, [])

  return (
    <main className="utility-page">
      <section className="page-shell content-header"><span className="eyebrow">DATA CENTER / METADATA</span><h1>게임을 이해하는<br /><em>기준표</em></h1><p>매치, 등급, 시즌, 포지션 메타데이터를 공식 API에서 읽어옵니다. 선수 SPID 전체 목록은 필요할 때만 별도로 조회합니다.</p></section>
      <section className="page-shell metadata-grid">
        {(['matchtypes', 'divisions', 'seasons', 'positions'] as const).map((key) => <article className="metadata-card" key={key}><span className="feature-index">{key.toUpperCase()}</span><strong>{loading ? '—' : formatNumber(data[key]?.length)}</strong><p>사용 가능한 항목</p></article>)}
      </section>
      <section className="page-shell metadata-table-section">
        <SectionTitle eyebrow="MATCH TYPES" title="매치 종류" description="전적 검색에서 선택할 수 있는 매치 분류입니다." />
        {loading && <StatusMessage type="loading" message="메타데이터를 불러오는 중입니다." />}
        {error && <StatusMessage type="error" message={error} onRetry={() => void load()} />}
        {!loading && !error && <div className="metadata-table">{(data.matchtypes ?? []).slice(0, 12).map((item, index) => <div className="metadata-row" key={`${asString(item.matchtype, String(index))}-${index}`}><strong>{asString(item.matchtype ?? item.matchType, '—')}</strong><span>{asString(item.desc ?? item.name, '설명 없음')}</span><span className="row-arrow">→</span></div>)}</div>}
      </section>
    </main>
  )
}

function NotFoundPage() {
  return <main className="utility-page page-shell"><StatusMessage type="empty" message="페이지를 찾을 수 없습니다." /><Link className="outline-button" to="/">홈으로 돌아가기</Link></main>
}

export default function App() {
  return (
    <div className="app-shell">
      <Header />
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/search" element={<LookupPage />} />
        <Route path="/player/:ouid" element={<PlayerPage />} />
        <Route path="/rankers" element={<RankersPage />} />
        <Route path="/metadata" element={<MetadataPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
      <footer className="site-footer"><div className="page-shell footer-inner"><span className="brand footer-brand"><span className="brand-mark">FC</span><span className="brand-slash">//</span>SCAN</span><span>FC//SCAN은 넥슨 Open API를 활용하는 비공식 서비스입니다.</span><span>DATA REFRESH / NEXON OPEN API</span></div></footer>
    </div>
  )
}
