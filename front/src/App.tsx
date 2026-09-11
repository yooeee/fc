import { useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, Route, Routes, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import Header from './components/Header'
import MatchCard from './components/MatchCard'
import SearchBox from './components/SearchBox'
import SectionTitle from './components/SectionTitle'
import StatCard from './components/StatCard'
import StatusMessage from './components/StatusMessage'
import { api, asArray, asNumber, asString, formatDate, formatNumber, formatRelativeDate, getMatchIdList, isObject } from './api'
import { decodeGoalTime, formatShootTime, getDetailNumber, getGoals, getMatchParticipant, getMatchParticipants, getMatchResult, getMatchResultClass, getOpponentParticipant, getShootDetails, getShotResultClass, getShotResultLabel, getShotTypeLabel } from './match'
import type {
  DivisionMeta,
  JsonObject,
  MatchDetail,
  MatchType,
  PlayerMeta,
  PlayerSummary,
  PositionMeta,
  RankerStat,
  SeasonMeta,
} from './types'

const fallbackMatchTypes: MatchType[] = [
  { matchtype: 50, desc: '공식경기' },
  { matchtype: 52, desc: '감독모드' },
  { matchtype: 30, desc: '리그 친선' },
]

const fallbackPositions: PositionMeta[] = [
  { spposition: 0, desc: 'GK' },
  { spposition: 5, desc: 'CB' },
  { spposition: 10, desc: 'CDM' },
  { spposition: 14, desc: 'CM' },
  { spposition: 18, desc: 'CAM' },
  { spposition: 21, desc: 'CF' },
  { spposition: 25, desc: 'ST' },
]

type MetadataKey = 'matchtypes' | 'divisions' | 'seasons' | 'positions'

const metadataDefinitions: Array<{ key: MetadataKey; label: string; description: string }> = [
  { key: 'matchtypes', label: '매치 종류', description: '전적과 랭커 분석에서 사용하는 경기 분류' },
  { key: 'divisions', label: '등급', description: '공식경기 등급별 식별자와 이름' },
  { key: 'seasons', label: '선수 시즌', description: '선수 카드 클래스와 시즌 이미지' },
  { key: 'positions', label: '포지션', description: '랭커 분석에 사용할 선수 포지션' },
]

function getMatchTypeId(item: MatchType): number {
  return asNumber(item.matchtype ?? item.matchType, 0)
}

function getMatchTypeName(item: MatchType): string {
  return asString(item.desc ?? item.name, `매치 ${getMatchTypeId(item)}`)
}

function getPositionId(item: PositionMeta): number {
  return asNumber(item.spposition, -1)
}

function getPositionName(item: PositionMeta): string {
  return asString(item.desc, `포지션 ${getPositionId(item)}`)
}

function getRankerStatId(stat: RankerStat): string {
  return asString(stat.spid ?? stat.spId, '')
}

function getRankerValue(stat: RankerStat, key: string): number | null {
  const status = isObject(stat.status) ? stat.status : {}
  const value = Number(status[key])
  return Number.isFinite(value) ? value : null
}

function formatMetric(value: number | null, maximumFractionDigits = 2): string {
  if (value === null || !Number.isFinite(value)) return '-'
  return value.toLocaleString('ko-KR', { maximumFractionDigits })
}

function averageRankerValue(rows: RankerStat[], key: string): number | null {
  const values = rows.map((row) => getRankerValue(row, key)).filter((value): value is number => value !== null)
  if (!values.length) return null
  return values.reduce((sum, value) => sum + value, 0) / values.length
}

function passRate(stat: RankerStat): number | null {
  const passTry = getRankerValue(stat, 'passTry')
  const passSuccess = getRankerValue(stat, 'passSuccess')
  if (passTry === null || passSuccess === null || passTry <= 0) return null
  return (passSuccess / passTry) * 100
}

function getRankerRows(value: unknown): RankerStat[] {
  if (Array.isArray(value)) return value.filter(isObject) as RankerStat[]
  if (!isObject(value)) return []

  for (const key of ['data', 'result', 'players', 'items']) {
    const rows = getRankerRows(value[key])
    if (rows.length) return rows
  }
  return []
}

type SavedOwner = {
  ouid: string
  nickname: string
}

const recentOwnerStorageKey = 'fc-scan.recent-owners'
const favoriteOwnerStorageKey = 'fc-scan.favorite-owners'

function readSavedOwners(storageKey: string): SavedOwner[] {
  if (typeof window === 'undefined') return []
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(storageKey) ?? '[]')
    if (!Array.isArray(value)) return []
    return value.filter((item): item is SavedOwner => isObject(item) && typeof item.ouid === 'string' && typeof item.nickname === 'string')
  } catch {
    return []
  }
}

function saveRecentOwner(owner: SavedOwner) {
  if (typeof window === 'undefined') return
  const owners = readSavedOwners(recentOwnerStorageKey).filter((item) => item.ouid !== owner.ouid)
  window.localStorage.setItem(recentOwnerStorageKey, JSON.stringify([owner, ...owners].slice(0, 6)))
}

function updateFavoriteOwner(owner: SavedOwner, shouldSave: boolean) {
  if (typeof window === 'undefined') return
  const owners = readSavedOwners(favoriteOwnerStorageKey).filter((item) => item.ouid !== owner.ouid)
  const nextOwners = shouldSave ? [owner, ...owners].slice(0, 8) : owners
  window.localStorage.setItem(favoriteOwnerStorageKey, JSON.stringify(nextOwners))
}

function isFavoriteOwner(ouid: string): boolean {
  return readSavedOwners(favoriteOwnerStorageKey).some((owner) => owner.ouid === ouid)
}

function getSeasonIdFromSpid(id: number): number {
  return Math.floor(id / 1_000_000)
}

type RecentMatchSummary = {
  total: number
  wins: number
  draws: number
  losses: number
  winRate: number
  goalsFor: number
  goalsAgainst: number
  averageGoalsFor: number
  averageGoalsAgainst: number
  flow: string[]
}

function summarizeMatches(matches: MatchDetail[], ouid: string): RecentMatchSummary {
  const summary = { total: matches.length, wins: 0, draws: 0, losses: 0, goalsFor: 0, goalsAgainst: 0, flow: [] as string[] }
  matches.forEach((match) => {
    const participant = getMatchParticipant(match, ouid)
    const opponent = getOpponentParticipant(match, ouid)
    const result = getMatchResult(participant)
    if (result === '승') summary.wins += 1
    else if (result === '무') summary.draws += 1
    else if (result === '패') summary.losses += 1
    summary.flow.push(result)
    summary.goalsFor += getGoals(participant) ?? 0
    summary.goalsAgainst += getGoals(opponent) ?? 0
  })

  return {
    ...summary,
    winRate: summary.total ? (summary.wins / summary.total) * 100 : 0,
    averageGoalsFor: summary.total ? summary.goalsFor / summary.total : 0,
    averageGoalsAgainst: summary.total ? summary.goalsAgainst / summary.total : 0,
  }
}

function HomeSavedOwners() {
  const [recentOwners, setRecentOwners] = useState<SavedOwner[]>([])
  const [favoriteOwners, setFavoriteOwners] = useState<SavedOwner[]>([])

  useEffect(() => {
    setRecentOwners(readSavedOwners(recentOwnerStorageKey))
    setFavoriteOwners(readSavedOwners(favoriteOwnerStorageKey))
  }, [])

  if (!recentOwners.length && !favoriteOwners.length) return null

  function ownerCard(owner: SavedOwner, favorite = false) {
    return <Link className="saved-owner-card" to={`/player/${encodeURIComponent(owner.ouid)}`} state={{ nickname: owner.nickname }} key={owner.ouid}><span className={`saved-owner-icon ${favorite ? 'is-favorite' : ''}`}>{favorite ? '★' : '↗'}</span><span><strong>{owner.nickname}</strong><small>구단주 전적 다시 보기</small></span><b>→</b></Link>
  }

  return (
    <section className="page-shell saved-section">
      <div className="saved-section-heading"><div><span className="eyebrow">QUICK ACCESS</span><h2>다시 보고 싶은 구단주</h2></div><span>이 브라우저에만 저장됩니다.</span></div>
      <div className="saved-columns">
        {favoriteOwners.length > 0 && <div className="saved-column"><div className="saved-column-title"><strong>즐겨찾기</strong><span>★</span></div>{favoriteOwners.slice(0, 4).map((owner) => ownerCard(owner, true))}</div>}
        {recentOwners.length > 0 && <div className="saved-column"><div className="saved-column-title"><strong>최근 검색</strong><span>최근 6개</span></div>{recentOwners.slice(0, 4).map((owner) => ownerCard(owner))}</div>}
      </div>
    </section>
  )
}

function HomePage() {
  return (
    <main>
      <section className="hero">
        <div className="hero-grid" aria-hidden="true" />
        <div className="hero-content page-shell">
          <div className="hero-copy">
            <span className="hero-kicker"><span className="pulse-dot" /> FC ONLINE DATA SERVICE</span>
            <h1>내 기록을 읽고,<br /><em>다음 경기</em>를 준비하다.</h1>
            <p>구단주명 하나로 레벨·등급·최근 경기 흐름을 확인하고,<br className="desktop-only" /> 랭커들이 쓰는 선수까지 한 화면에서 비교해 보세요.</p>
            <SearchBox large />
            <div className="hero-footnote"><span>↳</span> 닉네임은 FC 온라인 구단주명과 정확히 일치해야 합니다.</div>
          </div>
          <div className="hero-panel" aria-label="FC 스캔 이용 흐름">
            <div className="panel-header"><span>FC//SCAN</span><span className="panel-status">NEXON OPEN API</span></div>
            <div className="panel-main-copy"><span>SEARCH / ANALYZE / COMPARE</span><strong>복잡한 원본 데이터는<br />화면 뒤에 숨겼습니다.</strong></div>
            <div className="hero-path-list">
              <div><b>01</b><span>구단주 검색</span><i>기본 정보와 등급</i></div>
              <div><b>02</b><span>경기 흐름 확인</span><i>최근 매치 지표</i></div>
              <div><b>03</b><span>선수 비교</span><i>랭커 평균 스탯</i></div>
            </div>
            <div className="panel-bottom"><span>한눈에 보는 FC 데이터</span><span>FC//SCAN</span></div>
          </div>
        </div>
      </section>

      <HomeSavedOwners />

      <section className="page-shell intro-section">
        <div className="intro-label"><span className="eyebrow">START HERE</span><span className="intro-line" /></div>
        <div className="intro-copy"><h2>필요한 정보만,<br /><span>보기 쉽게.</span></h2><p>FC//SCAN은 넥슨 Open API의 원본 응답을 그대로 노출하지 않습니다. 사용자가 실제로 판단할 수 있는 이름과 지표로 정리해 보여줍니다.</p></div>
      </section>

      <section className="page-shell feature-grid">
        <Link to="/" className="feature-card feature-dark">
          <span className="feature-index">01 / SEARCH</span><strong>구단주<br />전적 검색</strong><p>레벨, 최고 등급, 최근 경기 결과를 빠르게 확인합니다.</p><span className="feature-icon">⌕</span>
        </Link>
        <Link to="/players" className="feature-card">
          <span className="feature-index">02 / PLAYER</span><strong>선수<br />검색</strong><p>같은 이름의 다른 시즌을 이미지와 함께 비교해 봅니다.</p><span className="feature-icon">⌕</span>
        </Link>
        <Link to="/rankers" className="feature-card feature-green">
          <span className="feature-index">03 / RANKER</span><strong>랭커<br />분석</strong><p>원하는 선수들을 골라 상위 랭커 평균 스탯을 비교합니다.</p><span className="feature-icon">↗</span>
        </Link>
      </section>

      <section className="page-shell api-strip">
        <div><span className="eyebrow">POWERED BY</span><strong>NEXON OPEN API</strong></div>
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
        saveRecentOwner({ nickname, ouid: result.ouid })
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
  const [divisions, setDivisions] = useState<DivisionMeta[]>([])
  const [selectedMatchType, setSelectedMatchType] = useState(50)
  const [matches, setMatches] = useState<MatchDetail[]>([])
  const [loading, setLoading] = useState(true)
  const [matchesLoading, setMatchesLoading] = useState(true)
  const [error, setError] = useState('')
  const [matchesError, setMatchesError] = useState('')
  const [favorite, setFavorite] = useState(() => isFavoriteOwner(ouid))
  const matchRequestVersion = useRef(0)
  const stateNickname = (location.state as { nickname?: string } | null)?.nickname

  async function loadSummary() {
    setLoading(true)
    setError('')
    try {
      const playerSummary = await api.getPlayerSummary(ouid)
      const [matchTypeMetadata, divisionMetadata] = await Promise.all([
        api.getMetadata('matchtypes').catch(() => fallbackMatchTypes),
        api.getMetadata('divisions').catch(() => []),
      ])
      const types = asArray(matchTypeMetadata) as MatchType[]
      const loadedDivisions = asArray(divisionMetadata) as DivisionMeta[]
      setSummary(playerSummary)
      setDivisions(loadedDivisions)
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
  const maxDivision = asArray(summary?.maxDivision)[0] ?? (isObject(summary?.maxDivision) ? summary.maxDivision : undefined)
  const divisionName = asString(maxDivision?.divisionName ?? maxDivision?.division, '기록 없음')
  const divisionDate = formatDate(maxDivision?.achievementDate)
  const divisionNames = new Map(divisions.map((item) => [String(item.divisionId), asString(item.divisionName)]))
  const recentSummary = summarizeMatches(matches, ouid)

  function toggleFavorite() {
    const nextFavorite = !favorite
    setFavorite(nextFavorite)
    updateFavoriteOwner({ nickname, ouid }, nextFavorite)
  }

  if (loading) return <main className="utility-page page-shell"><StatusMessage type="loading" message="구단주 프로필을 불러오는 중입니다." /></main>
  if (error) return <main className="utility-page page-shell"><StatusMessage type="error" message={error} onRetry={() => void loadSummary()} /><Link className="outline-button" to="/">다른 구단주 검색</Link></main>

  return (
    <main className="player-page">
      <div className="page-shell breadcrumb"><Link to="/">전적 검색</Link><span>/</span><strong>{nickname}</strong></div>
      <section className="page-shell player-heading">
        <div>
          <span className="eyebrow">PLAYER PROFILE / {ouid.slice(0, 8)}…</span>
          <h1>{nickname}<span> 님의 기록</span></h1>
          <p>기본 정보와 최근 매치를 한 화면에 정리했습니다. 매치 종류를 바꾸면 해당 모드의 기록을 다시 불러옵니다.</p>
        </div>
        <div className="player-actions"><button className={`save-button ${favorite ? 'is-saved' : ''}`} type="button" onClick={toggleFavorite}>{favorite ? '★ 즐겨찾기 저장됨' : '☆ 즐겨찾기'}</button><Link className="outline-button" to="/">새로 검색 ↗</Link></div>
      </section>
      <section className="page-shell stats-grid">
        <StatCard label="구단주 레벨" value={level} detail="BASIC PROFILE" accent />
        <StatCard label="역대 최고 등급" value={divisionName} detail={divisionDate} />
        <StatCard label={recentSummary.total ? `최근 ${recentSummary.total}경기 승률` : '최근 경기 승률'} value={`${formatMetric(recentSummary.winRate, 0)}%`} detail={`${recentSummary.wins}승 ${recentSummary.draws}무 ${recentSummary.losses}패`} />
        <StatCard label="평균 득점" value={formatMetric(recentSummary.averageGoalsFor, 1)} detail={`평균 실점 ${formatMetric(recentSummary.averageGoalsAgainst, 1)}`} accent />
      </section>
      <section className="page-shell form-summary-section">
        <div className="section-toolbar"><SectionTitle eyebrow="RECENT FORM" title="최근 경기 흐름" description="최근에 조회된 경기부터 승패와 득점 흐름을 보여줍니다." /><span className="summary-sample">최근 {recentSummary.total}경기 기준</span></div>
        <div className="form-summary-card">
          <div className="form-result-counts"><div><strong>{recentSummary.wins}</strong><span>승</span></div><div><strong>{recentSummary.draws}</strong><span>무</span></div><div><strong>{recentSummary.losses}</strong><span>패</span></div></div>
          <div className="form-flow"><span className="form-flow-label">최근 경기 순서</span><div className="flow-items">{recentSummary.flow.length ? recentSummary.flow.map((item, index) => <span className={`flow-item ${getMatchResultClass(item)}`} key={`${item}-${index}`}>{item}</span>) : <span className="flow-empty">경기 기록을 불러오면 흐름이 표시됩니다.</span>}</div></div>
          <div className="form-goals"><div><span>평균 득점</span><strong>{formatMetric(recentSummary.averageGoalsFor, 1)}</strong></div><div><span>평균 실점</span><strong>{formatMetric(recentSummary.averageGoalsAgainst, 1)}</strong></div></div>
        </div>
      </section>
      <section className="page-shell match-section">
        <div className="section-toolbar">
          <SectionTitle eyebrow="RECENT MATCHES" title="최근 경기 기록" description="매치 상세 API를 바탕으로 최근 경기를 정리했습니다." />
          <label className="select-wrap">매치 종류<select value={selectedMatchType} onChange={(event) => setSelectedMatchType(Number(event.target.value))}>{matchTypes.map((item) => <option key={getMatchTypeId(item)} value={getMatchTypeId(item)}>{getMatchTypeName(item)}</option>)}</select></label>
        </div>
        {matchesLoading && <StatusMessage type="loading" message="매치 기록을 불러오는 중입니다." />}
        {!matchesLoading && matchesError && <StatusMessage type="error" message={matchesError} onRetry={() => void loadMatches()} />}
        {!matchesLoading && !matchesError && !matches.length && <StatusMessage type="empty" message="선택한 매치 종류의 기록이 없습니다." />}
        {!matchesLoading && !matchesError && matches.length > 0 && <div className="matches-list">{matches.map((match, index) => { const participant = getMatchParticipant(match, ouid); const division = participant ? divisionNames.get(String(participant.division)) : undefined; const type = matchTypes.find((item) => getMatchTypeId(item) === asNumber(match.matchType, -1)); return <MatchCard key={asString(match.matchId, String(index))} match={match} ouid={ouid} matchTypeName={type ? getMatchTypeName(type) : undefined} divisionName={division} /> })}</div>}
      </section>
    </main>
  )
}

function getSeasonLabel(player: PlayerMeta, seasons: SeasonMeta[]): string {
  const seasonId = getSeasonIdFromSpid(player.id)
  const season = seasons.find((item) => asNumber(item.seasonId, -1) === seasonId)
  if (!season) return `시즌 ${seasonId}`
  const name = asString(season.className, `시즌 ${seasonId}`)
  const parenthesisIndex = name.indexOf(' (')
  return parenthesisIndex > 0 ? name.slice(0, parenthesisIndex) : name
}

function PlayerSearchPage() {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<PlayerMeta[]>([])
  const [seasons, setSeasons] = useState<SeasonMeta[]>([])
  const [searched, setSearched] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    api.getMetadata('seasons').then((data) => setSeasons(asArray(data) as SeasonMeta[])).catch(() => setSeasons([]))
  }, [])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const trimmedQuery = query.trim()
    if (!trimmedQuery) {
      setError('검색할 선수 이름을 입력해 주세요.')
      setResults([])
      setSearched(false)
      return
    }

    setLoading(true)
    setError('')
    setSearched(true)
    try {
      setResults(await api.searchPlayers(trimmedQuery, 24))
    } catch (reason: unknown) {
      setResults([])
      setError(reason instanceof Error ? reason.message : '선수 검색에 실패했습니다.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="utility-page player-search-page">
      <section className="page-shell content-header"><span className="eyebrow">PLAYER SEARCH / SQUAD BUILDER</span><h1>찾고 싶은 선수를<br /><em>이름으로 검색하세요.</em></h1><p>같은 선수의 여러 시즌을 이미지와 함께 비교하고, 마음에 드는 카드는 랭커 분석으로 바로 넘겨볼 수 있습니다.</p><form className="search-box player-search-box" onSubmit={submit}><span className="search-box-icon" aria-hidden="true">⌕</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="예: 호나우두, 음바페, 손흥민" aria-label="선수 이름 검색" /><button type="submit">선수 검색 <span aria-hidden="true">↗</span></button></form></section>
      <section className="page-shell player-results-section">
        <div className="results-section-heading"><div><span className="eyebrow">SEARCH RESULTS</span><h2>{searched ? `'${query.trim()}' 검색 결과` : '선수 카드를 찾아보세요'}</h2></div>{searched && <span>{results.length}개 결과</span>}</div>
        {loading && <StatusMessage type="loading" message="선수 카드를 찾는 중입니다." />}
        {!loading && error && <StatusMessage type="error" message={error} />}
        {!loading && !error && searched && !results.length && <StatusMessage type="empty" message="검색 결과가 없습니다. 선수 이름을 조금 다르게 입력해 보세요." />}
        {!loading && !error && results.length > 0 && <div className="player-card-grid">{results.map((player) => <article className="player-card" key={player.id}><div className="player-card-image"><img src={api.getPlayerImageUrl(player.id)} alt="" loading="lazy" onError={(event) => { event.currentTarget.style.display = 'none'; event.currentTarget.parentElement?.classList.add('is-missing') }} /><span>{player.name.slice(0, 1)}</span></div><div className="player-card-body"><span className="player-season-label">{getSeasonLabel(player, seasons)}</span><h3>{player.name}</h3><p>포지션은 분석 화면에서 직접 지정</p><Link className="card-action" to={`/rankers?playerId=${player.id}&playerName=${encodeURIComponent(player.name)}`}>랭커 비교에 추가 <span>↗</span></Link></div></article>)}</div>}
        {!searched && <div className="player-search-guide"><span className="guide-symbol">⌕</span><strong>선수 이름을 입력하면<br />시즌별 카드가 나타납니다.</strong><p>선수 데이터는 넥슨 Open API 메타데이터를 기준으로 검색합니다.</p></div>}
      </section>
    </main>
  )
}

type ShotPoint = {
  id: string
  x: number
  y: number
  team: 'mine' | 'opponent'
  playerName: string
  result: number
  goalTime: unknown
  timeSeconds: number | null
  type: unknown
}

function buildShotPoints(participants: JsonObject[], myOuid: string, playerNames: Record<string, string>): ShotPoint[] {
  return participants.flatMap((participant, participantIndex) => {
    const team: ShotPoint['team'] = asString(participant.ouid) === myOuid || (!myOuid && participantIndex === 0) ? 'mine' : 'opponent'
    return getShootDetails(participant).map((shot, shotIndex) => {
      const rawX = Number(shot.x)
      const rawY = Number(shot.y)
      const playerId = asString(shot.spId)
      return {
        id: `${team}-${participantIndex}-${shotIndex}`,
        x: Number.isFinite(rawX) ? Math.max(0, Math.min(1, rawX)) : 0.5,
        y: Number.isFinite(rawY) ? Math.max(0, Math.min(1, rawY)) : 0.5,
        team,
        playerName: playerNames[playerId] ?? '선수 정보 없음',
        result: asNumber(shot.result, 0),
        goalTime: shot.goalTime,
        timeSeconds: decodeGoalTime(shot.goalTime),
        type: shot.type,
      }
    })
  }).sort((left, right) => (left.timeSeconds ?? Number.MAX_SAFE_INTEGER) - (right.timeSeconds ?? Number.MAX_SAFE_INTEGER))
}

function ShootingMap({ shots }: { shots: ShotPoint[] }) {
  const [selectedShotId, setSelectedShotId] = useState<string | null>(shots[0]?.id ?? null)
  const selectedShot = shots.find((shot) => shot.id === selectedShotId) ?? shots[0]

  return (
    <div className="shooting-map-card">
      <div className="detail-block-heading"><div><span className="eyebrow">SHOT MAP</span><h2>슈팅 위치</h2></div><span>{shots.length}회</span></div>
      {!shots.length && <div className="detail-empty">이 경기에는 슈팅 위치 데이터가 없습니다.</div>}
      {shots.length > 0 && <>
        <div className="pitch-wrap"><div className="pitch"><span className="pitch-halfway" /><span className="pitch-center-circle" /><span className="pitch-center-dot" /><span className="pitch-box pitch-box-left" /><span className="pitch-box pitch-box-right" /><span className="pitch-goal pitch-goal-left" /><span className="pitch-goal pitch-goal-right" />{shots.map((shot) => <button type="button" key={shot.id} className={`shot-marker ${getShotResultClass(shot.result)} ${shot.team === 'opponent' ? 'is-opponent' : ''} ${shot.id === selectedShot?.id ? 'is-selected' : ''}`} style={{ left: `${shot.x * 100}%`, top: `${shot.y * 100}%` }} onClick={() => setSelectedShotId(shot.id)} aria-label={`${shot.playerName} ${formatShootTime(shot.goalTime)} ${getShotResultLabel(shot.result)}`}><span /></button>)}</div></div>
        <div className="shot-legend"><span><i className="legend-dot legend-goal" />골</span><span><i className="legend-dot legend-on-target" />유효 슈팅</span><span><i className="legend-dot legend-off-target" />일반 슈팅</span><span><i className="legend-line" />내 팀</span><span><i className="legend-line opponent" />상대</span></div>
        {selectedShot && <div className="selected-shot"><span className={`selected-shot-badge ${getShotResultClass(selectedShot.result)}`}>{getShotResultLabel(selectedShot.result)}</span><div><strong>{selectedShot.playerName}</strong><small>{formatShootTime(selectedShot.goalTime)} · {getShotTypeLabel(selectedShot.type)}</small></div></div>}
      </>}
    </div>
  )
}

function MatchTimeline({ shots }: { shots: ShotPoint[] }) {
  return (
    <section className="timeline-card">
      <div className="detail-block-heading"><div><span className="eyebrow">MATCH TIMELINE</span><h2>경기 흐름</h2></div><span>0' — 90'</span></div>
      {!shots.length && <div className="detail-empty">표시할 슈팅 타임라인이 없습니다.</div>}
      {shots.length > 0 && <><div className="timeline-track"><span className="timeline-label timeline-start">0'</span><span className="timeline-label timeline-mid">45'</span><span className="timeline-label timeline-end">90'</span><div className="timeline-line" />{shots.map((shot) => <button type="button" key={shot.id} className={`timeline-marker ${getShotResultClass(shot.result)} ${shot.team === 'opponent' ? 'is-opponent' : ''}`} style={{ left: `${Math.min((shot.timeSeconds ?? 0) / (90 * 60), 1) * 100}%` }} title={`${formatShootTime(shot.goalTime)} ${getShotResultLabel(shot.result)}`} aria-label={`${formatShootTime(shot.goalTime)} ${getShotResultLabel(shot.result)}`} />)}</div><div className="timeline-events">{shots.map((shot) => <div className="timeline-event" key={shot.id}><span className={`timeline-event-dot ${getShotResultClass(shot.result)} ${shot.team === 'opponent' ? 'is-opponent' : ''}`} /><strong>{formatShootTime(shot.goalTime)}</strong><span>{shot.playerName}</span><small>{getShotResultLabel(shot.result)}</small></div>)}</div></>}
    </section>
  )
}

function getPassRateForParticipant(participant: JsonObject | undefined): number | null {
  const passTry = getDetailNumber(participant, 'pass', 'passTry')
  const passSuccess = getDetailNumber(participant, 'pass', 'passSuccess')
  if (passTry === null || passSuccess === null || passTry <= 0) return null
  return (passSuccess / passTry) * 100
}

function MatchDetailPage() {
  const { matchId = '' } = useParams()
  const [searchParams] = useSearchParams()
  const [match, setMatch] = useState<MatchDetail | null>(null)
  const [playerNames, setPlayerNames] = useState<Record<string, string>>({})
  const [matchTypes, setMatchTypes] = useState<MatchType[]>([])
  const [divisions, setDivisions] = useState<DivisionMeta[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    async function load() {
      setLoading(true)
      setError('')
      try {
        const detail = await api.getMatchDetail(matchId)
        const participants = getMatchParticipants(detail)
        const shotIds = [...new Set(participants.flatMap((participant) => getShootDetails(participant).map((shot) => asString(shot.spId)).filter(Boolean)))]
        const [matchTypeData, divisionData, playerData] = await Promise.all([
          api.getMetadata('matchtypes').catch(() => []),
          api.getMetadata('divisions').catch(() => []),
          api.getPlayersByIds(shotIds).catch(() => []),
        ])
        if (!active) return
        const names = Object.fromEntries(asArray(playerData).map((player) => [asString(player.id), asString(player.name, '선수 정보 없음')]))
        setMatch(detail)
        setPlayerNames(names)
        setMatchTypes(asArray(matchTypeData) as MatchType[])
        setDivisions(asArray(divisionData) as DivisionMeta[])
      } catch (reason: unknown) {
        if (active) setError(reason instanceof Error ? reason.message : '경기 상세를 불러오지 못했습니다.')
      } finally {
        if (active) setLoading(false)
      }
    }
    if (matchId) void load()
    else { setError('경기 식별자가 없습니다.'); setLoading(false) }
    return () => { active = false }
  }, [matchId])

  if (loading) return <main className="utility-page page-shell"><StatusMessage type="loading" message="경기 상세 데이터를 불러오는 중입니다." /></main>
  if (error || !match) return <main className="utility-page page-shell"><StatusMessage type="error" message={error || '경기 상세를 찾지 못했습니다.'} /><Link className="outline-button" to="/">전적 검색으로 돌아가기</Link></main>

  const participants = getMatchParticipants(match)
  const requestedOuid = searchParams.get('ouid') ?? ''
  const matchOwnerOuid = requestedOuid || asString(participants[0]?.ouid)
  const mine = getMatchParticipant(match, matchOwnerOuid)
  const opponent = getOpponentParticipant(match, matchOwnerOuid)
  const myResult = getMatchResult(mine)
  const matchType = matchTypes.find((item) => getMatchTypeId(item) === asNumber(match.matchType, -1))
  const divisionNames = new Map(divisions.map((item) => [String(item.divisionId), asString(item.divisionName)]))
  const myDivision = mine ? divisionNames.get(String(mine.division)) : undefined
  const shots = buildShotPoints(participants, matchOwnerOuid, playerNames)
  const comparisonRows = [
    { label: '점유율', mine: getDetailNumber(mine, 'matchDetail', 'possession'), opponent: getDetailNumber(opponent, 'matchDetail', 'possession'), suffix: '%' },
    { label: '슈팅', mine: getDetailNumber(mine, 'shoot', 'shootTotal'), opponent: getDetailNumber(opponent, 'shoot', 'shootTotal'), suffix: '' },
    { label: '유효슈팅', mine: getDetailNumber(mine, 'shoot', 'effectiveShootTotal'), opponent: getDetailNumber(opponent, 'shoot', 'effectiveShootTotal'), suffix: '' },
    { label: '코너킥', mine: getDetailNumber(mine, 'matchDetail', 'cornerKick'), opponent: getDetailNumber(opponent, 'matchDetail', 'cornerKick'), suffix: '' },
    { label: '오프사이드', mine: getDetailNumber(mine, 'matchDetail', 'offsideCount'), opponent: getDetailNumber(opponent, 'matchDetail', 'offsideCount'), suffix: '' },
    { label: '파울', mine: getDetailNumber(mine, 'matchDetail', 'foul'), opponent: getDetailNumber(opponent, 'matchDetail', 'foul'), suffix: '' },
    { label: '패스 성공률', mine: getPassRateForParticipant(mine), opponent: getPassRateForParticipant(opponent), suffix: '%' },
  ]

  return (
    <main className="match-detail-page">
      <div className="page-shell breadcrumb"><Link to={requestedOuid ? `/player/${encodeURIComponent(requestedOuid)}` : '/'}>전적 검색</Link><span>/</span><strong>경기 상세 분석</strong></div>
      <section className="page-shell match-result-hero">
        <div className="match-result-kicker"><span className={`large-result ${getMatchResultClass(myResult)}`}>{myResult}</span><div><span className="eyebrow">MATCH DETAIL / {matchType ? getMatchTypeName(matchType) : '경기 기록'}</span><p>{formatDate(match.matchDate)} · {formatRelativeDate(match.matchDate)}</p></div></div>
        <div className="match-score-hero"><div><strong>{asString(mine?.nickname, '내 구단')}</strong><small>{myDivision ? `경기 당시 ${myDivision}` : '경기 당시 등급 정보 없음'}</small></div><b>{getGoals(mine) === null ? '-' : getGoals(mine)}<i>:</i>{getGoals(opponent) === null ? '-' : getGoals(opponent)}</b><div className="score-opponent"><strong>{asString(opponent?.nickname, '상대 구단')}</strong><small>{opponent && divisionNames.get(String(opponent.division)) ? `경기 당시 ${divisionNames.get(String(opponent.division))}` : '경기 당시 등급 정보 없음'}</small></div></div>
        <div className="match-hero-note">넥슨 Open API에서 제공하는 해당 경기의 상세 기록입니다.</div>
      </section>
      <section className="page-shell comparison-section"><div className="detail-block-heading"><div><span className="eyebrow">MATCH STATS</span><h2>경기 데이터 비교</h2></div><span>내 기록 기준</span></div><div className="comparison-table"><div className="comparison-row comparison-head"><span>{asString(mine?.nickname, '내 구단')}</span><strong>경기 항목</strong><span>{asString(opponent?.nickname, '상대 구단')}</span></div>{comparisonRows.map((row) => <div className="comparison-row" key={row.label}><span>{row.mine === null ? '-' : `${formatMetric(row.mine, 1)}${row.suffix}`}</span><strong>{row.label}</strong><span>{row.opponent === null ? '-' : `${formatMetric(row.opponent, 1)}${row.suffix}`}</span></div>)}</div></section>
      <section className="page-shell visual-analysis-grid"><ShootingMap shots={shots} /><MatchTimeline shots={shots} /></section>
      <section className="page-shell detail-footnote"><span>DATA NOTE</span><p>슈팅 위치와 시간은 FC 온라인 공식 매치 상세 API의 `shootDetail` 값을 사용합니다. 상대 구단주 정보가 일부 누락된 경기는 표시 가능한 데이터만 제공합니다.</p></section>
    </main>
  )
}

type SelectedRankerPlayer = PlayerMeta & { position: number }

function RankerInsights({ rows, selected, positions, seasons }: { rows: RankerStat[]; selected: SelectedRankerPlayer[]; positions: PositionMeta[]; seasons: SeasonMeta[] }) {
  const positionNames = new Map(positions.map((item) => [getPositionId(item), getPositionName(item)]))
  const selectedNames = new Map(selected.map((player) => [String(player.id), player.name]))
  const selectedSeasons = new Map(selected.map((player) => [String(player.id), getSeasonLabel(player, seasons)]))
  const rankedRows = [...rows].sort((left, right) => {
    const matchDifference = (getRankerValue(right, 'matchCount') ?? 0) - (getRankerValue(left, 'matchCount') ?? 0)
    if (matchDifference !== 0) return matchDifference
    return (getRankerValue(right, 'goal') ?? 0) - (getRankerValue(left, 'goal') ?? 0)
  })
  const totalMatches = rankedRows.reduce((sum, row) => sum + (getRankerValue(row, 'matchCount') ?? 0), 0)
  const goalLeader = [...rankedRows].sort((left, right) => (getRankerValue(right, 'goal') ?? -1) - (getRankerValue(left, 'goal') ?? -1))[0]
  const usageLeader = rankedRows[0]
  const maxGoal = Math.max(...rankedRows.map((row) => getRankerValue(row, 'goal') ?? 0), 0)
  const dates = rows.map((row) => row.createDate).filter(Boolean).sort()
  const latestDate = dates.length ? dates[dates.length - 1] : undefined

  function rowName(row: RankerStat): string {
    return asString(row.name, selectedNames.get(getRankerStatId(row)) ?? '선수 정보 없음')
  }

  function rowPosition(row: RankerStat): string {
    const position = asNumber(row.spPosition, -1)
    return positionNames.get(position) ?? (position >= 0 ? `포지션 ${position}` : '미상')
  }

  return (
    <div className="ranker-results">
      <div className="results-heading">
        <div><span className="eyebrow">ANALYSIS RESULT</span><h2>랭커 데이터로 비교한 결과</h2><p>선택한 선수의 포지션별 20경기 평균 스탯입니다. 참여 경기 수가 많을수록 비교 표본이 큽니다.</p></div>
        <span className="result-date">기준 {latestDate ? formatDate(latestDate) : '응답 시각'}</span>
      </div>

      <div className="ranker-summary-grid">
        <div className="ranker-summary-card"><span>비교 선수</span><strong>{formatNumber(rankedRows.length)}명</strong><small>조회된 포지션 기준</small></div>
        <div className="ranker-summary-card"><span>경기 표본</span><strong>{formatNumber(totalMatches)}</strong><small>선수별 참여 경기 합계</small></div>
        <div className="ranker-summary-card"><span>평균 득점</span><strong>{formatMetric(averageRankerValue(rankedRows, 'goal'))}</strong><small>선수별 경기 평균</small></div>
        <div className="ranker-summary-card"><span>평균 도움</span><strong>{formatMetric(averageRankerValue(rankedRows, 'assist'))}</strong><small>선수별 경기 평균</small></div>
      </div>

      <div className="ranker-highlight-grid">
        <article className="ranker-highlight ranker-highlight-main">
          <div className="highlight-topline"><span>GOAL LEADER</span><span>득점 지표</span></div>
          <strong>{goalLeader ? rowName(goalLeader) : '결과 없음'}</strong>
          <p>선택한 조건에서 경기당 평균 득점이 가장 높은 선수입니다.</p>
          <div className="highlight-value"><b>{formatMetric(goalLeader ? getRankerValue(goalLeader, 'goal') : null)}</b><span>골 / 경기</span></div>
          <div className="metric-bar"><i style={{ width: `${maxGoal > 0 && goalLeader ? ((getRankerValue(goalLeader, 'goal') ?? 0) / maxGoal) * 100 : 0}%` }} /></div>
        </article>
        <article className="ranker-highlight">
          <div className="highlight-topline"><span>MOST USED SAMPLE</span><span>표본이 큰 선수</span></div>
          <strong>{usageLeader ? rowName(usageLeader) : '결과 없음'}</strong>
          <p>해당 포지션으로 가장 많은 경기에 참여한 선수입니다.</p>
          <div className="highlight-value"><b>{formatMetric(usageLeader ? getRankerValue(usageLeader, 'matchCount') : null, 0)}</b><span>경기</span></div>
        </article>
      </div>

      <section className="ranker-table-card">
        <div className="table-heading"><div><span className="eyebrow">PLAYER BREAKDOWN</span><h3>선수별 상세 지표</h3></div><span>{rankedRows.length}개 결과</span></div>
        <div className="ranker-table-wrap">
          <table className="ranker-table">
            <thead><tr><th>선수</th><th>포지션</th><th>참여 경기</th><th>득점</th><th>도움</th><th>슈팅</th><th>패스 성공률</th></tr></thead>
            <tbody>{rankedRows.map((row, index) => {
              const rate = passRate(row)
              return <tr key={`${getRankerStatId(row)}-${asString(row.spPosition, String(index))}`}>
                <td data-label="선수"><div className="ranker-player-cell"><b>{String(index + 1).padStart(2, '0')}</b><span><strong>{rowName(row)}</strong><small>{selectedSeasons.get(getRankerStatId(row)) ?? '랭커 평균 스탯'}</small></span></div></td>
                <td data-label="포지션"><span className="position-pill">{rowPosition(row)}</span></td>
                <td data-label="참여 경기">{formatMetric(getRankerValue(row, 'matchCount'), 0)}</td>
                <td data-label="득점" className="metric-emphasis">{formatMetric(getRankerValue(row, 'goal'))}</td>
                <td data-label="도움">{formatMetric(getRankerValue(row, 'assist'))}</td>
                <td data-label="슈팅">{formatMetric(getRankerValue(row, 'shoot'))}</td>
                <td data-label="패스 성공률">{formatMetric(rate, 1)}{rate !== null ? '%' : ''}</td>
              </tr>
            })}</tbody>
          </table>
        </div>
        <p className="table-note">※ 수치는 넥슨 Open API가 제공하는 상위 랭커 경기 평균값이며, 개인 전적과는 다를 수 있습니다.</p>
      </section>
    </div>
  )
}

function RankersPage() {
  const [searchParams] = useSearchParams()
  const [matchType, setMatchType] = useState(50)
  const [position, setPosition] = useState(25)
  const [matchTypes, setMatchTypes] = useState<MatchType[]>(fallbackMatchTypes)
  const [positions, setPositions] = useState<PositionMeta[]>(fallbackPositions)
  const [seasons, setSeasons] = useState<SeasonMeta[]>([])
  const [selected, setSelected] = useState<SelectedRankerPlayer[]>([])
  const [query, setQuery] = useState('')
  const [suggestions, setSuggestions] = useState<PlayerMeta[]>([])
  const [suggestionLoading, setSuggestionLoading] = useState(false)
  const [metaLoading, setMetaLoading] = useState(true)
  const [result, setResult] = useState<RankerStat[] | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const preloadedPlayer = useRef(false)

  useEffect(() => {
    let active = true
    Promise.all([
      api.getMetadata('matchtypes').catch(() => fallbackMatchTypes),
      api.getMetadata('positions').catch(() => fallbackPositions),
      api.getMetadata('seasons').catch(() => []),
    ]).then(([matchTypeData, positionData, seasonData]) => {
      if (!active) return
      const loadedMatchTypes = asArray(matchTypeData) as MatchType[]
      const loadedPositions = asArray(positionData) as PositionMeta[]
      const loadedSeasons = asArray(seasonData) as SeasonMeta[]
      if (loadedMatchTypes.length) setMatchTypes(loadedMatchTypes)
      setSeasons(loadedSeasons)
      if (loadedPositions.length) {
        setPositions(loadedPositions)
        if (!loadedPositions.some((item) => getPositionId(item) === position)) setPosition(getPositionId(loadedPositions[0]))
      }
    }).finally(() => { if (active) setMetaLoading(false) })
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (preloadedPlayer.current) return
    const playerId = Number(searchParams.get('playerId'))
    const playerName = searchParams.get('playerName')?.trim()
    if (!Number.isSafeInteger(playerId) || playerId <= 0 || !playerName) return
    preloadedPlayer.current = true
    setSelected([{ id: playerId, name: playerName, position }])
  }, [position, searchParams])

  useEffect(() => {
    const trimmedQuery = query.trim()
    if (!trimmedQuery) {
      setSuggestions([])
      setSuggestionLoading(false)
      return
    }

    let active = true
    setSuggestionLoading(true)
    const timer = window.setTimeout(() => {
      api.searchPlayers(trimmedQuery, 8)
        .then((players) => { if (active) setSuggestions(players) })
        .catch(() => { if (active) setSuggestions([]) })
        .finally(() => { if (active) setSuggestionLoading(false) })
    }, 250)

    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [query])

  function addPlayer(player: PlayerMeta) {
    if (selected.length >= 5) {
      setError('한 번에 최대 5명까지 비교할 수 있습니다.')
      return
    }
    if (selected.some((item) => String(item.id) === String(player.id))) {
      setError('이미 선택한 선수입니다. 다른 선수를 골라 주세요.')
      return
    }
    setSelected((current) => [...current, { ...player, position }])
    setQuery('')
    setSuggestions([])
    setError('')
  }

  function removePlayer(id: number) {
    setSelected((current) => current.filter((player) => player.id !== id))
  }

  function updatePlayerPosition(id: number, nextPosition: number) {
    setSelected((current) => current.map((player) => player.id === id ? { ...player, position: nextPosition } : player))
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    if (!selected.length) {
      setError('비교할 선수를 한 명 이상 추가해 주세요.')
      return
    }

    setLoading(true)
    try {
      const players = selected.map((player) => ({ id: player.id, po: player.position }))
      const rows = getRankerRows(await api.getRankerStats(matchType, JSON.stringify(players)))
      if (!rows.length) throw new Error('선택한 조건으로 조회된 랭커 데이터가 없습니다.')
      setResult(rows)
    } catch (reason: unknown) {
      setResult(null)
      setError(reason instanceof Error ? reason.message : '랭커 통계를 불러오지 못했습니다.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="utility-page ranker-page">
      <section className="page-shell content-header ranker-header">
        <div><span className="eyebrow">RANKER LAB / TOP 10,000</span><h1>랭커의 선택을<br /><em>직접 비교해보세요.</em></h1><p>선수 이름과 포지션만 고르면 상위 랭커의 20경기 평균 스탯을 읽기 쉬운 비교표로 보여드립니다.</p></div>
        <div className="ranker-header-note"><span className="header-note-symbol">✦</span><strong>20경기 평균</strong><small>선수별 포지션을 기준으로 비교</small></div>
      </section>

      <section className="page-shell ranker-layout">
        <form className="ranker-form" onSubmit={submit}>
          <div className="form-heading"><span className="feature-index">01 / 비교 설정</span><h2>선수를 골라주세요</h2><p>선수 이름으로 검색한 뒤, 실제로 뛸 포지션을 지정하세요.</p></div>
          <div className="control-grid">
            <label>매치 종류<select value={matchType} onChange={(event) => setMatchType(Number(event.target.value))}>{matchTypes.map((item) => <option key={getMatchTypeId(item)} value={getMatchTypeId(item)}>{getMatchTypeName(item)}</option>)}</select></label>
            <label>기본 포지션<select value={position} onChange={(event) => setPosition(Number(event.target.value))}>{positions.map((item) => <option key={getPositionId(item)} value={getPositionId(item)}>{getPositionName(item)}</option>)}</select></label>
          </div>

          <label className="player-picker-label">선수 검색
            <div className="player-picker">
              <div className="picker-input"><span className="picker-search-icon" aria-hidden="true">⌕</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="예: 이니에스타, 손흥민" aria-label="비교할 선수 검색" /><span className="picker-count">{selected.length}/5</span></div>
              {query.trim() && <div className="suggestions" role="listbox">
                {suggestionLoading && <div className="suggestion-state"><span className="loader" /> 선수를 찾는 중입니다.</div>}
                {!suggestionLoading && suggestions.length === 0 && <div className="suggestion-state">검색 결과가 없습니다.</div>}
                {!suggestionLoading && suggestions.map((player) => <button type="button" className="suggestion-item" key={player.id} onClick={() => addPlayer(player)}><span className="suggestion-avatar">{player.name.slice(0, 1)}</span><span><strong>{player.name}</strong><small>{getSeasonLabel(player, seasons)} · 선수 추가</small></span><b>+</b></button>)}
              </div>}
            </div>
          </label>

          <div className="picked-heading"><span>선택한 선수</span><small>{selected.length ? '포지션은 선수별로 바꿀 수 있어요.' : '아직 선택한 선수가 없습니다.'}</small></div>
          <div className="picked-list">
            {selected.map((player, index) => <div className="picked-player" key={player.id}><span className="picked-number">{String(index + 1).padStart(2, '0')}</span><span className="picked-name"><strong>{player.name}</strong><small>랭커 통계 비교 대상</small></span><select value={player.position} onChange={(event) => updatePlayerPosition(player.id, Number(event.target.value))} aria-label={`${player.name} 포지션`}>{positions.map((item) => <option key={getPositionId(item)} value={getPositionId(item)}>{getPositionName(item)}</option>)}</select><button type="button" className="remove-player" onClick={() => removePlayer(player.id)} aria-label={`${player.name} 제거`}>×</button></div>)}
            {!selected.length && <div className="picked-empty"><span>＋</span><p>위 검색창에서 선수를 추가하면<br />이곳에서 비교 목록을 확인할 수 있습니다.</p></div>}
          </div>

          <button className="primary-button" type="submit" disabled={loading || metaLoading}>{loading ? '분석 중…' : '랭커 데이터 분석하기 ↗'}</button>
          <p className="form-help">넥슨 Open API 기준 상위 랭커의 선수·포지션별 평균값입니다.</p>
        </form>

        <div className="ranker-result-area">
          {error && <StatusMessage type="error" message={error} />}
          {loading && <div className="ranker-loading"><span className="loader" /><strong>랭커 데이터를 정리하는 중입니다.</strong><p>선택한 선수의 포지션별 통계를 비교하고 있어요.</p></div>}
          {!loading && !error && !result && <div className="ranker-welcome"><span className="welcome-mark">↗</span><span className="eyebrow">YOUR COMPARISON BOARD</span><h2>선수를 선택하면<br /><em>비교 결과가 나타납니다.</em></h2><div className="welcome-steps"><div><b>1</b><span>선수 검색</span></div><div><b>2</b><span>포지션 지정</span></div><div><b>3</b><span>결과 비교</span></div></div></div>}
          {!loading && !error && result && <RankerInsights rows={result} selected={selected} positions={positions} seasons={seasons} />}
        </div>
      </section>
    </main>
  )
}

function metadataCode(key: MetadataKey, item: JsonObject): string {
  if (key === 'matchtypes') return asString(item.matchtype ?? item.matchType, '—')
  if (key === 'divisions') return asString(item.divisionId, '—')
  if (key === 'positions') return asString(item.spposition, '—')
  return asString(item.seasonId, '—')
}

function metadataLabel(key: MetadataKey, item: JsonObject): string {
  if (key === 'matchtypes') return asString(item.desc ?? item.name, '이름 없음')
  if (key === 'divisions') return asString(item.divisionName, '이름 없음')
  if (key === 'positions') return asString(item.desc, '이름 없음')
  return asString(item.className, '시즌 정보 없음')
}

function MetadataPage() {
  const [data, setData] = useState<Record<MetadataKey, JsonObject[]>>({ matchtypes: [], divisions: [], seasons: [], positions: [] })
  const [activeKey, setActiveKey] = useState<MetadataKey>('matchtypes')
  const [query, setQuery] = useState('')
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

  const visibleItems = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase()
    return (data[activeKey] ?? []).filter((item) => {
      if (!normalizedQuery) return true
      return `${metadataCode(activeKey, item)} ${metadataLabel(activeKey, item)}`.toLowerCase().includes(normalizedQuery)
    })
  }, [activeKey, data, query])

  const activeDefinition = metadataDefinitions.find((item) => item.key === activeKey)

  return (
    <main className="utility-page metadata-page">
      <section className="page-shell content-header"><span className="eyebrow">DATA CENTER / GUIDE</span><h1>게임을 이해하는<br /><em>기준표</em></h1><p>매치, 등급, 시즌, 포지션 정보를 이름과 이미지로 확인하세요. 랭커 분석에 필요한 선수 검색도 선수명으로 바로 시작할 수 있습니다.</p></section>
      <section className="page-shell metadata-grid">
        {metadataDefinitions.map((definition) => <button type="button" className={`metadata-card ${activeKey === definition.key ? 'is-active' : ''}`} key={definition.key} onClick={() => { setActiveKey(definition.key); setQuery('') }}><span className="feature-index">{definition.label}</span><strong>{loading ? '—' : formatNumber(data[definition.key]?.length)}</strong><p>{definition.description}</p></button>)}
      </section>
      <section className="page-shell metadata-table-section">
        <div className="metadata-toolbar"><SectionTitle eyebrow={activeDefinition?.label.toUpperCase()} title={activeDefinition?.label ?? '메타데이터'} description="필요한 항목을 검색해서 바로 찾아보세요." /><label className="metadata-search"><span aria-hidden="true">⌕</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="이름 또는 번호 검색" aria-label="메타데이터 검색" /></label></div>
        {loading && <StatusMessage type="loading" message="메타데이터를 불러오는 중입니다." />}
        {!loading && error && <StatusMessage type="error" message={error} onRetry={() => void load()} />}
        {!loading && !error && !visibleItems.length && <StatusMessage type="empty" message="검색 조건에 맞는 항목이 없습니다." />}
        {!loading && !error && visibleItems.length > 0 && activeKey === 'seasons' && <div className="season-grid">{visibleItems.map((item, index) => { const season = item as SeasonMeta; return <article className="season-card" key={`${metadataCode(activeKey, item)}-${index}`}><div className="season-image">{season.seasonImg ? <img src={season.seasonImg} alt="" loading="lazy" /> : <span>FC</span>}</div><div><strong>{metadataLabel(activeKey, item)}</strong><small>SEASON {metadataCode(activeKey, item)}</small></div></article> })}</div>}
        {!loading && !error && visibleItems.length > 0 && activeKey !== 'seasons' && <div className="metadata-table metadata-table-rich">{visibleItems.map((item, index) => <div className="metadata-row" key={`${metadataCode(activeKey, item)}-${index}`}><span className="metadata-code">{metadataCode(activeKey, item)}</span><div><strong>{metadataLabel(activeKey, item)}</strong><small>{activeDefinition?.description}</small></div><span className="row-arrow" aria-hidden="true">→</span></div>)}</div>}
        {!loading && !error && visibleItems.length > 0 && <div className="metadata-result-count">{formatNumber(visibleItems.length)}개 항목 표시 중 <span>/ 전체 {formatNumber(data[activeKey]?.length)}</span></div>}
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
        <Route path="/players" element={<PlayerSearchPage />} />
        <Route path="/player/:ouid" element={<PlayerPage />} />
        <Route path="/match/:matchId" element={<MatchDetailPage />} />
        <Route path="/rankers" element={<RankersPage />} />
        <Route path="/metadata" element={<MetadataPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
      <footer className="site-footer"><div className="page-shell footer-inner"><span className="brand footer-brand"><span className="brand-mark">FC</span><span className="brand-slash">//</span>SCAN</span><span>FC//SCAN은 넥슨 Open API를 활용하는 비공식 서비스입니다.</span><span>DATA REFRESH / NEXON OPEN API</span></div></footer>
    </div>
  )
}
