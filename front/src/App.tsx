import { useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent, SyntheticEvent } from 'react'
import { Link, Route, Routes, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import Header from './components/Header'
import MatchCard from './components/MatchCard'
import SearchBox from './components/SearchBox'
import SectionTitle from './components/SectionTitle'
import StatCard from './components/StatCard'
import StatusMessage from './components/StatusMessage'
import { api, asArray, asNumber, asString, formatDate, formatNumber, formatRelativeDate, getMatchIdList, isObject } from './api'
import { decodeGoalTime, formatShootTime, getDetailNumber, getGoals, getMatchParticipant, getMatchParticipants, getMatchResult, getMatchResultClass, getOpponentParticipant, getShootDetails, getShotResultClass, getShotResultLabel, getShotTypeLabel, isExtraTime, isPenaltyShootTime } from './match'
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
  { key: 'matchtypes', label: '매치 종류', description: '전적과 랭커 분석에서 선택할 수 있는 경기 종류' },
  { key: 'divisions', label: '등급', description: '공식경기 등급별 이름' },
  { key: 'seasons', label: '선수 시즌', description: '선수 카드에 표시되는 시즌과 이미지' },
  { key: 'positions', label: '포지션', description: '랭커 분석에서 선택할 수 있는 포지션' },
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

const playerPlaceholderImage = '/images/player-placeholder.svg'

function usePlayerPlaceholder(image: HTMLImageElement) {
  if (image.dataset.placeholderFallback === 'true') {
    image.style.display = 'none'
    return
  }

  image.dataset.placeholderFallback = 'true'
  image.alt = '선수 이미지 없음'
  image.src = playerPlaceholderImage
}

function handlePlayerImageError(event: SyntheticEvent<HTMLImageElement>, playerId: number | string) {
  const image = event.currentTarget
  if (image.dataset.baseImageFallback === 'true') {
    usePlayerPlaceholder(image)
    return
  }

  image.dataset.baseImageFallback = 'true'
  image.src = api.getPlayerBaseImageUrl(playerId)
}

function handlePlayerActionImageError(event: SyntheticEvent<HTMLImageElement>, playerId: number | string) {
  const image = event.currentTarget
  if (image.dataset.baseImageFallback === 'true') {
    usePlayerPlaceholder(image)
    return
  }

  image.dataset.baseImageFallback = 'true'
  image.src = api.getPlayerBaseActionImageUrl(playerId)
}

function averageRankerValue(rows: RankerStat[], key: string): number | null {
  const values = rows.map((row) => getRankerValue(row, key)).filter((value): value is number => value !== null)
  if (!values.length) return null
  return values.reduce((sum, value) => sum + value, 0) / values.length
}

function averageRankerMetric(rows: RankerStat[], valueOf: (row: RankerStat) => number | null): number | null {
  const values = rows.map(valueOf).filter((value): value is number => value !== null)
  if (!values.length) return null
  return values.reduce((sum, value) => sum + value, 0) / values.length
}

function passRate(stat: RankerStat): number | null {
  const passTry = getRankerValue(stat, 'passTry')
  const passSuccess = getRankerValue(stat, 'passSuccess')
  if (passTry === null || passSuccess === null || passTry <= 0) return null
  return (passSuccess / passTry) * 100
}

function rankerRate(stat: RankerStat, numeratorKey: string, denominatorKey: string): number | null {
  const numerator = getRankerValue(stat, numeratorKey)
  const denominator = getRankerValue(stat, denominatorKey)
  if (numerator === null || denominator === null || denominator <= 0) return null
  return (numerator / denominator) * 100
}

function shotAccuracy(stat: RankerStat): number | null {
  return rankerRate(stat, 'effectiveShoot', 'shoot')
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
  totalShots: number
  effectiveShots: number
  accuracy: number
  goalConversion: number
  effectiveGoalConversion: number
  averageShots: number
  averageEffectiveShots: number
  flow: string[]
}

function summarizeMatches(matches: MatchDetail[], ouid: string): RecentMatchSummary {
  const summary = {
    total: matches.length,
    wins: 0,
    draws: 0,
    losses: 0,
    goalsFor: 0,
    goalsAgainst: 0,
    totalShots: 0,
    effectiveShots: 0,
    flow: [] as string[],
  }
  matches.forEach((match) => {
    const participant = getMatchParticipant(match, ouid)
    const opponent = getOpponentParticipant(match, ouid)
    const result = getMatchResult(participant)
    const shotDetails = getShootDetails(participant)
    const totalShots = getDetailNumber(participant, 'shoot', 'shootTotal') ?? shotDetails.length
    const effectiveShots = getDetailNumber(participant, 'shoot', 'effectiveShootTotal')
      ?? shotDetails.filter((shot) => [1, 3].includes(asNumber(shot.result, -1))).length
    if (result === '승') summary.wins += 1
    else if (result === '무') summary.draws += 1
    else if (result === '패') summary.losses += 1
    summary.flow.push(result)
    summary.goalsFor += getGoals(participant) ?? 0
    summary.goalsAgainst += getGoals(opponent) ?? 0
    summary.totalShots += totalShots
    summary.effectiveShots += effectiveShots
  })

  const accuracy = summary.totalShots ? (summary.effectiveShots / summary.totalShots) * 100 : 0
  const goalConversion = summary.totalShots ? (summary.goalsFor / summary.totalShots) * 100 : 0
  const effectiveGoalConversion = summary.effectiveShots ? (summary.goalsFor / summary.effectiveShots) * 100 : 0

  return {
    ...summary,
    winRate: summary.total ? (summary.wins / summary.total) * 100 : 0,
    averageGoalsFor: summary.total ? summary.goalsFor / summary.total : 0,
    averageGoalsAgainst: summary.total ? summary.goalsAgainst / summary.total : 0,
    accuracy,
    goalConversion,
    effectiveGoalConversion,
    averageShots: summary.total ? summary.totalShots / summary.total : 0,
    averageEffectiveShots: summary.total ? summary.effectiveShots / summary.total : 0,
  }
}

async function loadRecentMatches(ouid: string, matchType: number, matchCount: number): Promise<MatchDetail[]> {
  const ids = getMatchIdList(await api.getMatchIds(ouid, matchType, matchCount))
  const details: MatchDetail[] = []
  for (const id of ids.slice(0, matchCount)) {
    try {
      details.push(await api.getMatchDetail(id))
    } catch {
      // 만료된 경기 하나 때문에 비교 화면 전체가 비어 보이지 않도록 확인 가능한 경기만 사용한다.
    }
  }
  return details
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
            <span className="hero-kicker"><span className="pulse-dot" /> FC ONLINE RECORD SERVICE</span>
            <h1>내 기록을 읽고,<br /><em>다음 경기</em>를 준비하다.</h1>
            <p>구단주명 하나로 레벨·등급·최근 경기 흐름을 확인하고,<br className="desktop-only" /> 선수와 랭커 지표까지 한 화면에서 비교해 보세요.</p>
            <SearchBox large />
            <div className="hero-footnote"><span>↳</span> 닉네임은 FC 온라인 구단주명과 정확히 일치해야 합니다.</div>
          </div>
          <div className="hero-panel" aria-label="FC 스캔 이용 흐름">
            <div className="panel-header"><span>FC SCAN</span><span className="panel-status">LIVE RECORDS</span></div>
            <div className="panel-main-copy"><span>RECORD / FORM / PLAYER</span><strong>전적부터 슈팅까지<br />한눈에 확인하세요.</strong></div>
            <div className="hero-path-list">
              <div><b>01</b><span>구단주 검색</span><i>기본 정보와 등급</i></div>
              <div><b>02</b><span>경기 흐름 확인</span><i>최근 매치 지표</i></div>
              <div><b>03</b><span>선수 비교</span><i>랭커 평균 스탯</i></div>
            </div>
             <div className="panel-bottom"><span>한눈에 보는 FC 경기 기록</span><span>FC SCAN</span></div>
          </div>
        </div>
      </section>

      <HomeSavedOwners />

      <section className="page-shell intro-section">
        <div className="intro-label"><span className="eyebrow">START HERE</span><span className="intro-line" /></div>
        <div className="intro-copy"><h2>경기 흐름을<br /><span>한눈에 확인하세요.</span></h2><p>구단주 전적부터 경기 상세 슈팅 위치, 선수별 랭커 평균까지 플레이에 필요한 기록을 한곳에서 확인할 수 있습니다.</p></div>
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
        <div><span className="eyebrow">WHAT YOU CAN SEE</span><strong>FC ONLINE 경기 분석</strong></div>
        <div className="strip-list"><span>전적</span><span>경기 상세</span><span>선수 카드</span><span>랭커 비교</span></div>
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
      {error ? <StatusMessage type="error" message={error} onRetry={() => navigate(`/search?nickname=${encodeURIComponent(nickname)}`)} /> : <StatusMessage type="loading" message={`${nickname} 구단주 기록을 불러오는 중입니다.`} />}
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
  const [analysisMatchCount, setAnalysisMatchCount] = useState(10)
  const [matches, setMatches] = useState<MatchDetail[]>([])
  const [playerNames, setPlayerNames] = useState<Record<string, string>>({})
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
      const ids = getMatchIdList(await api.getMatchIds(ouid, selectedMatchType, analysisMatchCount))
      if (requestVersion !== matchRequestVersion.current) return
      const details: MatchDetail[] = []
      for (const id of ids.slice(0, analysisMatchCount)) {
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
        throw new Error('경기 상세 기록을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.')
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
  }, [ouid, selectedMatchType, analysisMatchCount, summary, loading])

  useEffect(() => {
    let active = true
    const shotIds = [...new Set(matches.flatMap((match) => {
      const participant = getMatchParticipant(match, ouid)
      return getShootDetails(participant).map((shot) => asString(shot.spId)).filter(Boolean)
    }))]
    if (!shotIds.length) {
      setPlayerNames({})
      return () => { active = false }
    }

    api.getPlayersByIds(shotIds).then((players) => {
      if (!active) return
      setPlayerNames(Object.fromEntries(players.map((player) => [asString(player.id), asString(player.name, '선수 정보 없음')])))
    }).catch(() => {
      if (active) setPlayerNames({})
    })
    return () => { active = false }
  }, [matches, ouid])

  const basic = summary?.basic ?? {}
  const nickname = asString(basic.nickname, stateNickname ?? '구단주')
  const level = formatNumber(basic.level)
  const maxDivision = asArray(summary?.maxDivision)[0] ?? (isObject(summary?.maxDivision) ? summary.maxDivision : undefined)
  const divisionName = asString(maxDivision?.divisionName ?? maxDivision?.division, '기록 없음')
  const divisionDate = formatDate(maxDivision?.achievementDate)
  const divisionNames = new Map(divisions.map((item) => [String(item.divisionId), asString(item.divisionName)]))
  const recentSummary = summarizeMatches(matches, ouid)
  const recentShots = buildOwnerShotPoints(matches, ouid, playerNames)
  const playerShotRanking = summarizePlayerShots(recentShots)
  const opponentOptions = getOpponentOptions(matches, ouid)
  const [selectedOpponentOuid, setSelectedOpponentOuid] = useState('')
  const selectedOpponent = opponentOptions.find((item) => item.ouid === selectedOpponentOuid) ?? opponentOptions[0]
  const opponentMatches = selectedOpponent
    ? matches.filter((match) => asString(getOpponentParticipant(match, ouid)?.ouid) === selectedOpponent.ouid)
    : []
  const opponentSummary = summarizeMatches(opponentMatches, ouid)

  useEffect(() => {
    if (!opponentOptions.length) {
      setSelectedOpponentOuid('')
      return
    }
    setSelectedOpponentOuid((current) => opponentOptions.some((item) => item.ouid === current) ? current : opponentOptions[0].ouid)
  }, [matches, ouid])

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
           <span className="eyebrow">구단주 기록</span>
          <h1>{nickname}<span> 님의 기록</span></h1>
          <p>구단주 정보와 최근 경기를 한 화면에 정리했습니다. 매치 종류를 바꾸면 해당 모드의 기록을 다시 확인할 수 있습니다.</p>
        </div>
        <div className="player-actions"><button className={`save-button ${favorite ? 'is-saved' : ''}`} type="button" onClick={toggleFavorite}>{favorite ? '★ 즐겨찾기 저장됨' : '☆ 즐겨찾기'}</button><Link className="outline-button" to="/">새로 검색 ↗</Link></div>
      </section>
      <section className="page-shell stats-grid">
        <StatCard label="구단주 레벨" value={level} detail="OWNER LEVEL" accent />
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
      {!matchesLoading && !matchesError && matches.length > 0 && <RecentAnalysisSection matches={matches} ouid={ouid} shots={recentShots} playerRanking={playerShotRanking} matchCount={analysisMatchCount} onMatchCountChange={setAnalysisMatchCount} />}
      {!matchesLoading && !matchesError && opponentOptions.length > 0 && <OpponentHistorySection nickname={nickname} ouid={ouid} options={opponentOptions} selectedOuid={selectedOpponent?.ouid ?? ''} summary={opponentSummary} matches={opponentMatches} onChange={setSelectedOpponentOuid} />}
      <section className="page-shell match-section">
        <div className="section-toolbar">
          <SectionTitle eyebrow="RECENT MATCHES" title="최근 경기 기록" description="최근 경기의 핵심 기록을 보기 쉽게 정리했습니다." />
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

type OpponentOption = {
  ouid: string
  nickname: string
  count: number
}

type PlayerShotSummary = {
  playerId: string
  playerName: string
  shots: number
  effectiveShots: number
  goals: number
  conversion: number
}

function getOpponentOptions(matches: MatchDetail[], ouid: string): OpponentOption[] {
  const opponentMap = new Map<string, OpponentOption>()
  matches.forEach((match) => {
    const opponent = getOpponentParticipant(match, ouid)
    const opponentOuid = asString(opponent?.ouid)
    if (!opponentOuid) return
    const current = opponentMap.get(opponentOuid)
    opponentMap.set(opponentOuid, {
      ouid: opponentOuid,
      nickname: asString(opponent?.nickname, '상대 구단주'),
      count: (current?.count ?? 0) + 1,
    })
  })
  return [...opponentMap.values()].sort((left, right) => right.count - left.count || left.nickname.localeCompare(right.nickname))
}

function summarizePlayerShots(shots: ShotPoint[]): PlayerShotSummary[] {
  const playerMap = new Map<string, PlayerShotSummary>()
  shots.forEach((shot) => {
    const playerId = shot.playerId || shot.playerName
    const current = playerMap.get(playerId) ?? {
      playerId,
      playerName: shot.playerName,
      shots: 0,
      effectiveShots: 0,
      goals: 0,
      conversion: 0,
    }
    current.shots += 1
    if ([1, 3].includes(shot.result)) current.effectiveShots += 1
    if (shot.result === 3) current.goals += 1
    current.conversion = current.shots ? (current.goals / current.shots) * 100 : 0
    playerMap.set(playerId, current)
  })
  return [...playerMap.values()].sort((left, right) => right.goals - left.goals || right.shots - left.shots || left.playerName.localeCompare(right.playerName))
}

type TrendMetric = 'goalsFor' | 'goalsAgainst' | 'shots' | 'effectiveShots' | 'possession'

const trendMetricLabels: Record<TrendMetric, string> = {
  goalsFor: '득점',
  goalsAgainst: '실점',
  shots: '슈팅',
  effectiveShots: '유효슈팅',
  possession: '점유율',
}

function getTrendMetricValue(match: MatchDetail, ouid: string, metric: TrendMetric): number {
  const participant = getMatchParticipant(match, ouid)
  if (metric === 'goalsFor') return getGoals(participant) ?? 0
  if (metric === 'goalsAgainst') return getGoals(getOpponentParticipant(match, ouid)) ?? 0
  if (metric === 'shots') return getDetailNumber(participant, 'shoot', 'shootTotal') ?? getShootDetails(participant).length
  if (metric === 'effectiveShots') return getDetailNumber(participant, 'shoot', 'effectiveShootTotal') ?? getShootDetails(participant).filter((shot) => [1, 3].includes(asNumber(shot.result, -1))).length
  return getDetailNumber(participant, 'matchDetail', 'possession') ?? 0
}

function TrendChart({ matches, ouid }: { matches: MatchDetail[]; ouid: string }) {
  const [metric, setMetric] = useState<TrendMetric>('goalsFor')
  const values = matches.map((match) => getTrendMetricValue(match, ouid, metric)).reverse()
  const chartWidth = 620
  const chartHeight = 220
  const chartPadding = { top: 24, right: 18, bottom: 34, left: 18 }
  const innerWidth = chartWidth - chartPadding.left - chartPadding.right
  const innerHeight = chartHeight - chartPadding.top - chartPadding.bottom
  const maximum = Math.max(...values, 1)
  const points = values.map((value, index) => {
    const x = values.length <= 1 ? chartWidth / 2 : chartPadding.left + (index / (values.length - 1)) * innerWidth
    const y = chartPadding.top + innerHeight - (value / maximum) * innerHeight
    return { x, y, value }
  })
  const polyline = points.map((point) => `${point.x},${point.y}`).join(' ')
  const area = points.length ? `${points[0].x},${chartPadding.top + innerHeight} ${polyline} ${points[points.length - 1].x},${chartPadding.top + innerHeight}` : ''

  return (
    <section className="trend-chart-card">
      <div className="analysis-card-heading"><div><span className="eyebrow">MATCH TREND</span><h3>최근 경기 추이</h3></div><select value={metric} onChange={(event) => setMetric(event.target.value as TrendMetric)} aria-label="추이 그래프 항목"><option value="goalsFor">득점</option><option value="goalsAgainst">실점</option><option value="shots">슈팅</option><option value="effectiveShots">유효슈팅</option><option value="possession">점유율</option></select></div>
      {!values.length && <div className="detail-empty">표시할 경기 기록이 없습니다.</div>}
      {values.length > 0 && <div className="trend-chart-wrap"><div className="trend-chart-value"><strong>{formatMetric(values[values.length - 1], 1)}{metric === 'possession' ? '%' : ''}</strong><span>가장 최근 경기</span></div><svg className="trend-chart" viewBox={`0 0 ${chartWidth} ${chartHeight}`} role="img" aria-label={`최근 경기 ${trendMetricLabels[metric]} 추이 그래프`}><line x1={chartPadding.left} x2={chartWidth - chartPadding.right} y1={chartPadding.top + innerHeight} y2={chartPadding.top + innerHeight} className="trend-axis" /><line x1={chartPadding.left} x2={chartWidth - chartPadding.right} y1={chartPadding.top + innerHeight / 2} y2={chartPadding.top + innerHeight / 2} className="trend-grid-line" />{area && <polygon points={area} className="trend-area" />}<polyline points={polyline} className="trend-line" fill="none" />{points.map((point, index) => <circle key={`${point.x}-${index}`} cx={point.x} cy={point.y} r="4" className="trend-point"><title>{`${index + 1}경기 · ${formatMetric(point.value, 1)}${metric === 'possession' ? '%' : ''}`}</title></circle>)}</svg><div className="trend-axis-labels"><span>이전 경기</span><span>최근 경기</span></div></div>}
    </section>
  )
}

function PlayerGoalRanking({ ranking }: { ranking: PlayerShotSummary[] }) {
  const topScorer = ranking[0]
  const mostShots = [...ranking].sort((left, right) => right.shots - left.shots)[0]
  const mostEffective = [...ranking].sort((left, right) => right.effectiveShots - left.effectiveShots)[0]
  return (
    <section className="player-goal-ranking">
      <div className="analysis-card-heading"><div><span className="eyebrow">SCORING RANKING</span><h3>선수별 득점 순위</h3></div><span>{ranking.length ? `${ranking.length}명` : '—'}</span></div>
      {!ranking.length && <div className="detail-empty">슈팅 선수 정보가 있는 경기부터 순위가 표시됩니다.</div>}
      {ranking.length > 0 && <><div className="player-goal-highlights"><div><span>최다 득점</span><strong>{topScorer?.playerName ?? '-'}</strong><b>{topScorer?.goals ?? 0}골</b></div><div><span>최다 슈팅</span><strong>{mostShots?.playerName ?? '-'}</strong><b>{mostShots?.shots ?? 0}회</b></div><div><span>최다 유효</span><strong>{mostEffective?.playerName ?? '-'}</strong><b>{mostEffective?.effectiveShots ?? 0}회</b></div></div><div className="player-goal-list">{ranking.slice(0, 8).map((player, index) => <div className="player-goal-row" key={player.playerId}><span className="player-goal-rank">{String(index + 1).padStart(2, '0')}</span><img src={api.getPlayerActionImageUrl(player.playerId)} alt={`${player.playerName} 액션샷`} loading="lazy" onError={(event) => handlePlayerActionImageError(event, player.playerId)} /><div className="player-goal-name"><strong>{player.playerName}</strong><small>{player.shots}슈팅 · 유효 {player.effectiveShots} · 전환율 {formatMetric(player.conversion, 1)}%</small></div><b>{player.goals}<small>골</small></b></div>)}</div></>}
    </section>
  )
}

function RecentAnalysisSection({ matches, ouid, shots, playerRanking, matchCount, onMatchCountChange }: { matches: MatchDetail[]; ouid: string; shots: ShotPoint[]; playerRanking: PlayerShotSummary[]; matchCount: number; onMatchCountChange: (value: number) => void }) {
  const summary = summarizeMatches(matches, ouid)
  return (
    <section className="page-shell recent-analysis-section">
      <div className="section-toolbar analysis-toolbar"><SectionTitle eyebrow="RECENT ANALYSIS" title="최근 경기 분석" description="최근 경기에서 어떤 위치와 선수가 공격을 만들었는지 한 번에 확인합니다." /><label className="select-wrap">분석 범위<select value={matchCount} onChange={(event) => onMatchCountChange(Number(event.target.value))}><option value={5}>최근 5경기</option><option value={10}>최근 10경기</option><option value={20}>최근 20경기</option></select></label></div>
      <div className="analysis-metric-grid"><div className="analysis-metric"><span>전체 슈팅</span><strong>{formatNumber(summary.totalShots)}</strong><small>경기당 {formatMetric(summary.averageShots, 1)}</small></div><div className="analysis-metric"><span>유효슈팅</span><strong>{formatNumber(summary.effectiveShots)}</strong><small>경기당 {formatMetric(summary.averageEffectiveShots, 1)}</small></div><div className="analysis-metric"><span>득점</span><strong>{formatNumber(summary.goalsFor)}</strong><small>경기당 {formatMetric(summary.averageGoalsFor, 1)}</small></div><div className="analysis-metric"><span>슈팅 정확도</span><strong>{formatMetric(summary.accuracy, 1)}%</strong><small>유효슈팅 / 전체 슈팅</small></div><div className="analysis-metric"><span>득점 전환율</span><strong>{formatMetric(summary.goalConversion, 1)}%</strong><small>득점 / 전체 슈팅</small></div><div className="analysis-metric"><span>유효슈팅 전환율</span><strong>{formatMetric(summary.effectiveGoalConversion, 1)}%</strong><small>득점 / 유효슈팅</small></div></div>
      <div className="recent-analysis-grid"><ShootingMap shots={shots} recent /><div className="recent-analysis-side"><PlayerGoalRanking ranking={playerRanking} /><TrendChart matches={matches} ouid={ouid} /></div></div>
    </section>
  )
}

function OpponentHistorySection({ nickname, ouid, options, selectedOuid, summary, matches, onChange }: { nickname: string; ouid: string; options: OpponentOption[]; selectedOuid: string; summary: RecentMatchSummary; matches: MatchDetail[]; onChange: (value: string) => void }) {
  const selected = options.find((item) => item.ouid === selectedOuid) ?? options[0]
  return (
    <section className="page-shell opponent-history-section">
      <div className="section-toolbar"><SectionTitle eyebrow="HEAD-TO-HEAD" title="특정 상대 전적" description="최근 경기에서 만난 상대를 골라 맞대결 기록을 확인합니다." /><label className="select-wrap">상대 구단주<select value={selected?.ouid ?? ''} onChange={(event) => onChange(event.target.value)}>{options.map((option) => <option key={option.ouid} value={option.ouid}>{option.nickname} · {option.count}경기</option>)}</select></label></div>
      {selected && <div className="opponent-history-card"><div className="opponent-history-top"><div><span className="eyebrow">{nickname} VS {selected.nickname}</span><h3>최근 맞대결 {summary.total}경기</h3></div><Link className="text-link" to={`/player/${encodeURIComponent(selected.ouid)}`} state={{ nickname: selected.nickname }}>상대 전적 페이지 ↗</Link></div><div className="opponent-summary-grid"><div><strong>{summary.wins}승 {summary.draws}무 {summary.losses}패</strong><span>내 구단 기준</span></div><div><strong>{summary.goalsFor}</strong><span>득점</span></div><div><strong>{summary.goalsAgainst}</strong><span>실점</span></div><div><strong>{formatMetric(summary.winRate, 0)}%</strong><span>승률</span></div></div><div className="opponent-match-list">{matches.slice(0, 5).map((match, index) => { const participant = getMatchParticipant(match, ouid); const opponent = getOpponentParticipant(match, ouid); const matchId = asString(match.matchId, String(index)); const result = getMatchResult(participant); return <Link className="opponent-match-row" key={matchId} to={`/match/${encodeURIComponent(matchId)}?ouid=${encodeURIComponent(ouid)}`}><span className={`opponent-result ${getMatchResultClass(result)}`}>{result}</span><strong>{getGoals(participant) ?? '-'} : {getGoals(opponent) ?? '-'}</strong><span>{formatRelativeDate(match.matchDate)}</span><b>→</b></Link> })}</div></div>}
    </section>
  )
}

function getSeasonMeta(player: PlayerMeta, seasons: SeasonMeta[]): SeasonMeta | undefined {
  const seasonId = getSeasonIdFromSpid(player.id)
  return seasons.find((item) => asNumber(item.seasonId, -1) === seasonId)
}

function getSeasonLabel(player: PlayerMeta, seasons: SeasonMeta[]): string {
  const season = getSeasonMeta(player, seasons)
  return asString(season?.className, '시즌 정보 없음')
}

function SeasonBadge({ player, seasons, className = '' }: { player: PlayerMeta; seasons: SeasonMeta[]; className?: string }) {
  const season = getSeasonMeta(player, seasons)
  const seasonLabel = getSeasonLabel(player, seasons)
  const seasonImage = asString(season?.seasonImg)

  return (
    <span className={`season-badge ${className}`.trim()} title={seasonLabel} aria-label={`${seasonLabel} 시즌 아이콘`}>
      <span className={`season-badge-icon ${seasonImage ? '' : 'is-missing'}`.trim()}>
        {seasonImage && <img src={seasonImage} alt="" loading="lazy" onError={(event) => { event.currentTarget.style.display = 'none'; event.currentTarget.parentElement?.classList.add('is-missing') }} />}
        <span className="season-badge-fallback">FC</span>
      </span>
    </span>
  )
}

function PlayerSearchPage() {
  const [query, setQuery] = useState('')
  const [submittedQuery, setSubmittedQuery] = useState('')
  const [results, setResults] = useState<PlayerMeta[]>([])
  const [seasons, setSeasons] = useState<SeasonMeta[]>([])
  const [selectedSeason, setSelectedSeason] = useState('all')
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
      setSubmittedQuery('')
      return
    }

    setLoading(true)
    setError('')
    setSearched(true)
    setSubmittedQuery(trimmedQuery)
    try {
      setResults(await api.searchPlayers(trimmedQuery, 24, selectedSeason === 'all' ? null : Number(selectedSeason)))
    } catch (reason: unknown) {
      setResults([])
      setError(reason instanceof Error ? reason.message : '선수 검색에 실패했습니다.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="utility-page player-search-page">
      <section className="page-shell content-header"><span className="eyebrow">PLAYER SEARCH / SQUAD BUILDER</span><h1>찾고 싶은 선수를<br /><em>이름으로 검색하세요.</em></h1><p>같은 선수의 여러 시즌을 이미지와 함께 비교하고, 마음에 드는 카드는 랭커 분석으로 바로 넘겨볼 수 있습니다.</p><div className="player-search-controls"><form className="search-box player-search-box" onSubmit={submit}><span className="search-box-icon" aria-hidden="true">⌕</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="예: 호나우두, 음바페, 손흥민" aria-label="선수 이름 검색" /><button type="submit">선수 검색 <span aria-hidden="true">↗</span></button></form><label className="select-wrap">시즌 필터<select value={selectedSeason} onChange={(event) => setSelectedSeason(event.target.value)}><option value="all">전체 시즌</option>{seasons.map((season, index) => { const id = asNumber(season.seasonId, -1); return id >= 0 ? <option key={`${id}-${index}`} value={id}>{asString(season.className, `시즌 ${id}`)}</option> : null })}</select></label></div></section>
      <section className="page-shell player-results-section">
        <div className="results-section-heading"><div><span className="eyebrow">SEARCH RESULTS</span><h2>{searched ? `'${submittedQuery}' 검색 결과` : '선수 카드를 찾아보세요'}</h2></div>{searched && <span>{results.length}개 결과</span>}</div>
        {loading && <StatusMessage type="loading" message="선수 카드를 찾는 중입니다." />}
        {!loading && error && <StatusMessage type="error" message={error} />}
        {!loading && !error && searched && !results.length && <StatusMessage type="empty" message="검색 결과가 없습니다. 선수 이름을 조금 다르게 입력해 보세요." />}
        {!loading && !error && results.length > 0 && <div className="player-list">{results.map((player) => <article className="player-list-row" key={player.id}><Link className="player-list-image-link" to={`/player-card/${player.id}?playerName=${encodeURIComponent(player.name)}`} aria-label={`${player.name} 선수 상세 보기`}><div className="player-list-image"><img src={api.getPlayerActionImageUrl(player.id)} alt={`${player.name} 액션샷`} loading="lazy" onError={(event) => handlePlayerActionImageError(event, player.id)} /></div></Link><div className="player-list-info"><div className="player-list-name"><SeasonBadge player={player} seasons={seasons} className="player-list-season-badge" /><h3>{player.name}</h3></div></div><div className="player-list-actions"><Link className="list-action" to={`/player-card/${player.id}?playerName=${encodeURIComponent(player.name)}`}>선수 상세 <span>↗</span></Link><Link className="list-action" to={`/rankers?playerId=${player.id}&playerName=${encodeURIComponent(player.name)}`}>랭커 비교 <span>↗</span></Link></div></article>)}</div>}
        {!searched && <div className="player-search-guide"><span className="guide-symbol">⌕</span><strong>선수 이름을 입력하면<br />시즌별 카드가 나타납니다.</strong><p>선수 목록을 기준으로 시즌별 카드를 찾아드립니다.</p></div>}
      </section>
    </main>
  )
}

function getTradeRows(value: unknown): JsonObject[] {
  if (Array.isArray(value)) return value.filter(isObject)
  if (!isObject(value)) return []
  for (const key of ['data', 'result', 'trades', 'items']) {
    const rows = getTradeRows(value[key])
    if (rows.length) return rows
  }
  return []
}

function getTradeValue(record: JsonObject, keys: string[]): unknown {
  for (const key of keys) {
    if (record[key] !== undefined && record[key] !== null) return record[key]
  }
  return undefined
}

function TradePage() {
  const [tradeType, setTradeType] = useState<'buy' | 'sell'>('buy')
  const [rows, setRows] = useState<JsonObject[]>([])
  const [playerNames, setPlayerNames] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')
    setPlayerNames({})
    api.getTrades(tradeType, 20).then((data) => {
      if (!active) return
      const loadedRows = getTradeRows(data)
      setRows(loadedRows)
      const playerIds = [...new Set(loadedRows.map((row) => asString(getTradeValue(row, ['spid', 'spId', 'playerId']))).filter(Boolean))]
      return api.getPlayersByIds(playerIds).then((players) => {
        if (!active) return
        setPlayerNames(Object.fromEntries(players.map((player) => [String(player.id), player.name])))
      }).catch(() => undefined)
    }).catch((reason: unknown) => {
      if (!active) return
      setRows([])
      setError(reason instanceof Error ? reason.message : '거래 기록을 불러오지 못했습니다.')
    }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [tradeType])

  return (
    <main className="utility-page trade-page">
      <section className="page-shell content-header"><span className="eyebrow">TRADE HISTORY</span><h1>거래 기록을<br /><em>확인하세요.</em></h1><p>넥슨 API 키 소유자의 구매·판매 기록을 확인하는 화면입니다. 거래 API가 허용된 키에서만 사용할 수 있습니다.</p></section>
      <section className="page-shell trade-result-section"><div className="trade-toolbar"><div className="trade-tabs" role="tablist" aria-label="거래 유형"><button type="button" className={tradeType === 'buy' ? 'is-active' : ''} onClick={() => setTradeType('buy')}>구매</button><button type="button" className={tradeType === 'sell' ? 'is-active' : ''} onClick={() => setTradeType('sell')}>판매</button></div><span>최근 20건</span></div>{loading && <StatusMessage type="loading" message="거래 기록을 불러오는 중입니다." />}{!loading && error && <StatusMessage type="error" message={error} />}{!loading && !error && !rows.length && <StatusMessage type="empty" message="표시할 거래 기록이 없습니다." />}{!loading && !error && rows.length > 0 && <div className="trade-list">{rows.map((row, index) => { const playerId = asString(getTradeValue(row, ['spid', 'spId', 'playerId'])); const playerName = playerNames[playerId] ?? '선수 정보 없음'; const date = getTradeValue(row, ['tradeDate', 'date', 'createDate']); const price = Number(getTradeValue(row, ['price', 'tradePrice', 'value', 'money'])); return <article className="trade-row" key={`${playerId}-${String(date)}-${index}`}><div className="trade-player-image">{playerId && <img src={api.getPlayerActionImageUrl(playerId)} alt={`${playerName} 액션샷`} loading="lazy" onError={(event) => handlePlayerActionImageError(event, playerId)} />}<span>FC</span></div><div className="trade-player-name"><strong>{playerName}</strong><small>{date ? formatDate(date) : '거래 일시 정보 없음'}</small></div><span className={`trade-kind ${tradeType === 'buy' ? 'is-buy' : 'is-sell'}`}>{tradeType === 'buy' ? '구매' : '판매'}</span><strong className="trade-price">{Number.isFinite(price) ? `${formatNumber(price)} BP` : '가격 정보 없음'}</strong></article>})}</div>}</section>
    </main>
  )
}

function PlayerDetailPage() {
  const { playerId: playerIdParam = '' } = useParams()
  const [searchParams] = useSearchParams()
  const playerId = Number(playerIdParam)
  const requestedName = searchParams.get('playerName')?.trim() ?? ''
  const [player, setPlayer] = useState<PlayerMeta | null>(null)
  const [seasons, setSeasons] = useState<SeasonMeta[]>([])
  const [positions, setPositions] = useState<PositionMeta[]>(fallbackPositions)
  const [matchTypes, setMatchTypes] = useState<MatchType[]>(fallbackMatchTypes)
  const [selectedPosition, setSelectedPosition] = useState(25)
  const [selectedMatchType, setSelectedMatchType] = useState(50)
  const [rankerStat, setRankerStat] = useState<RankerStat | null>(null)
  const [loading, setLoading] = useState(true)
  const [rankerLoading, setRankerLoading] = useState(false)
  const [error, setError] = useState('')
  const [rankerError, setRankerError] = useState('')

  useEffect(() => {
    let active = true
    async function load() {
      if (!Number.isSafeInteger(playerId) || playerId <= 0) {
        setError('선수 카드 식별자가 올바르지 않습니다.')
        setLoading(false)
        return
      }

      setLoading(true)
      setError('')
      try {
        const [playerData, seasonData, positionData, matchTypeData] = await Promise.all([
          api.getPlayersByIds([String(playerId)]),
          api.getMetadata('seasons').catch(() => []),
          api.getMetadata('positions').catch(() => fallbackPositions),
          api.getMetadata('matchtypes').catch(() => fallbackMatchTypes),
        ])
        if (!active) return
        const loadedPlayer = playerData.find((item) => Number(item.id) === playerId)
        if (!loadedPlayer) {
          setError('선수 카드 정보를 찾을 수 없습니다.')
          return
        }
        const loadedSeasons = asArray(seasonData) as SeasonMeta[]
        const loadedPositions = asArray(positionData) as PositionMeta[]
        const loadedMatchTypes = asArray(matchTypeData) as MatchType[]
        setPlayer(loadedPlayer)
        setSeasons(loadedSeasons)
        if (loadedPositions.length) {
          setPositions(loadedPositions)
          setSelectedPosition((current) => loadedPositions.some((item) => getPositionId(item) === current) ? current : getPositionId(loadedPositions[0]))
        }
        if (loadedMatchTypes.length) {
          setMatchTypes(loadedMatchTypes)
          setSelectedMatchType((current) => loadedMatchTypes.some((item) => getMatchTypeId(item) === current) ? current : getMatchTypeId(loadedMatchTypes[0]))
        }
      } catch (reason: unknown) {
        if (active) setError(reason instanceof Error ? reason.message : '선수 카드 정보를 불러오지 못했습니다.')
      } finally {
        if (active) setLoading(false)
      }
    }
    void load()
    return () => { active = false }
  }, [playerId])

  useEffect(() => {
    if (!player) return
    let active = true
    setRankerLoading(true)
    setRankerError('')
    api.getRankerStats(selectedMatchType, JSON.stringify([{ id: player.id, po: selectedPosition }]))
      .then((data) => {
        if (!active) return
        const rows = getRankerRows(data)
        setRankerStat(rows.find((row) => getRankerStatId(row) === String(player.id)) ?? rows[0] ?? null)
        if (!rows.length) setRankerError('선택한 조건의 랭커 기록이 없습니다.')
      })
      .catch((reason: unknown) => {
        if (!active) return
        setRankerStat(null)
        setRankerError(reason instanceof Error ? reason.message : '랭커 기록을 불러오지 못했습니다.')
      })
      .finally(() => { if (active) setRankerLoading(false) })
    return () => { active = false }
  }, [player, selectedMatchType, selectedPosition])

  if (loading) return <main className="utility-page page-shell"><StatusMessage type="loading" message="선수 카드 정보를 불러오는 중입니다." /></main>
  if (error || !player) return <main className="utility-page page-shell"><StatusMessage type="error" message={error || '선수 카드를 찾을 수 없습니다.'} /><Link className="outline-button" to="/players">선수 검색으로 돌아가기</Link></main>

  const seasonLabel = getSeasonLabel(player, seasons)
  const statRows = [
    { label: '득점', value: formatMetric(rankerStat ? getRankerValue(rankerStat, 'goal') : null) },
    { label: '도움', value: formatMetric(rankerStat ? getRankerValue(rankerStat, 'assist') : null) },
    { label: '슈팅', value: formatMetric(rankerStat ? getRankerValue(rankerStat, 'shoot') : null) },
    { label: '유효슈팅', value: formatMetric(rankerStat ? getRankerValue(rankerStat, 'effectiveShoot') : null) },
    { label: '패스 성공률', value: `${formatMetric(rankerStat ? passRate(rankerStat) : null, 1)}${rankerStat && passRate(rankerStat) !== null ? '%' : ''}` },
    { label: '사용 경기 수', value: formatMetric(rankerStat ? getRankerValue(rankerStat, 'matchCount') : null, 0) },
  ]

  return (
    <main className="utility-page player-detail-page">
      <div className="page-shell breadcrumb"><Link to="/players">선수 검색</Link><span>/</span><strong>{player.name}</strong></div>
      <section className="page-shell player-detail-hero">
        <div className="player-detail-images"><div className="player-detail-image player-detail-image-main"><img src={api.getPlayerImageUrl(player.id)} alt={`${player.name} 선수 이미지`} onError={(event) => handlePlayerImageError(event, player.id)} /></div><div className="player-detail-image player-detail-image-action"><img src={api.getPlayerActionImageUrl(player.id)} alt={`${player.name} 액션 이미지`} onError={(event) => handlePlayerActionImageError(event, player.id)} /></div></div>
        <div className="player-detail-copy"><span className="eyebrow">PLAYER CARD</span><div className="player-detail-name"><SeasonBadge player={player} seasons={seasons} className="player-detail-season-badge" /><h1>{player.name}</h1></div><p>선수 카드의 랭커 평균 기록을 확인할 수 있습니다.</p><div className="player-detail-controls"><label className="select-wrap">포지션<select value={selectedPosition} onChange={(event) => setSelectedPosition(Number(event.target.value))}>{positions.map((item) => <option key={getPositionId(item)} value={getPositionId(item)}>{getPositionName(item)}</option>)}</select></label><label className="select-wrap">매치 종류<select value={selectedMatchType} onChange={(event) => setSelectedMatchType(Number(event.target.value))}>{matchTypes.map((item) => <option key={getMatchTypeId(item)} value={getMatchTypeId(item)}>{getMatchTypeName(item)}</option>)}</select></label></div><div className="player-detail-actions"><Link className="primary-button" to={`/rankers?playerId=${player.id}&playerName=${encodeURIComponent(player.name)}`}>랭커 비교에 추가 ↗</Link><Link className="outline-button" to="/players">다른 선수 찾기</Link></div></div>
      </section>
      <section className="page-shell player-detail-stats"><div className="section-toolbar"><SectionTitle eyebrow="RANKER DATA" title="선수 성능 요약" description="선택한 포지션과 매치 종류의 상위 랭커 평균값입니다." /><SeasonBadge player={player} seasons={seasons} className="is-compact" /></div>{rankerLoading && <StatusMessage type="loading" message="선수 랭커 기록을 불러오는 중입니다." />}{!rankerLoading && rankerError && <StatusMessage type="error" message={rankerError} />}{!rankerLoading && !rankerError && <div className="player-detail-stat-grid">{statRows.map((item) => <div className="player-detail-stat" key={item.label}><span>{item.label}</span><strong>{item.value}</strong></div>)}</div>}</section>
      <section className="page-shell player-detail-note"><span>기록 안내</span><p>선수 상세 수치는 넥슨 Open API가 제공하는 상위 랭커 평균 데이터가 있을 때 표시됩니다. 포지션과 매치 종류를 바꾸면 같은 선수의 다른 조건을 확인할 수 있습니다.</p></section>
    </main>
  )
}

type OwnerComparison = {
  owner: SavedOwner
  matches: MatchDetail[]
  summary: RecentMatchSummary
}

function OwnerComparisonTable({ left, right }: { left: OwnerComparison; right: OwnerComparison }) {
  const rows = [
    { label: '최근 승률', left: `${formatMetric(left.summary.winRate, 0)}%`, right: `${formatMetric(right.summary.winRate, 0)}%` },
    { label: '평균 득점', left: formatMetric(left.summary.averageGoalsFor, 1), right: formatMetric(right.summary.averageGoalsFor, 1) },
    { label: '평균 실점', left: formatMetric(left.summary.averageGoalsAgainst, 1), right: formatMetric(right.summary.averageGoalsAgainst, 1) },
    { label: '평균 슈팅', left: formatMetric(left.summary.averageShots, 1), right: formatMetric(right.summary.averageShots, 1) },
    { label: '슈팅 정확도', left: `${formatMetric(left.summary.accuracy, 1)}%`, right: `${formatMetric(right.summary.accuracy, 1)}%` },
    { label: '득점 전환율', left: `${formatMetric(left.summary.goalConversion, 1)}%`, right: `${formatMetric(right.summary.goalConversion, 1)}%` },
  ]

  return <div className="owner-comparison-results"><div className="owner-comparison-table"><div className="owner-comparison-row owner-comparison-head"><strong>{left.owner.nickname}</strong><span>비교 항목</span><strong>{right.owner.nickname}</strong></div>{rows.map((row) => <div className="owner-comparison-row" key={row.label}><strong>{row.left}</strong><span>{row.label}</span><strong>{row.right}</strong></div>)}</div><div className="owner-flow-grid"><article className="owner-flow-card"><div><span className="eyebrow">{left.owner.nickname}</span><small>최근 {left.summary.total}경기 흐름</small></div><div className="flow-items">{left.summary.flow.length ? left.summary.flow.map((item, index) => <span className={`flow-item ${getMatchResultClass(item)}`} key={`${item}-${index}`}>{item}</span>) : <span className="flow-empty">기록 없음</span>}</div></article><article className="owner-flow-card"><div><span className="eyebrow">{right.owner.nickname}</span><small>최근 {right.summary.total}경기 흐름</small></div><div className="flow-items">{right.summary.flow.length ? right.summary.flow.map((item, index) => <span className={`flow-item ${getMatchResultClass(item)}`} key={`${item}-${index}`}>{item}</span>) : <span className="flow-empty">기록 없음</span>}</div></article></div></div>
}

function OwnerComparePage() {
  const [searchParams] = useSearchParams()
  const [leftNickname, setLeftNickname] = useState(searchParams.get('left') ?? '')
  const [rightNickname, setRightNickname] = useState(searchParams.get('right') ?? '')
  const [matchType, setMatchType] = useState(50)
  const [matchCount, setMatchCount] = useState(10)
  const [matchTypes, setMatchTypes] = useState<MatchType[]>(fallbackMatchTypes)
  const [owners, setOwners] = useState<{ left: SavedOwner; right: SavedOwner } | null>(null)
  const [comparison, setComparison] = useState<{ left: OwnerComparison; right: OwnerComparison } | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    api.getMetadata('matchtypes').then((data) => {
      const loaded = asArray(data) as MatchType[]
      if (loaded.length) setMatchTypes(loaded)
    }).catch(() => undefined)
  }, [])

  useEffect(() => {
    if (!owners) return
    let active = true
    setLoading(true)
    setError('')
    setComparison(null)
    Promise.all([
      loadRecentMatches(owners.left.ouid, matchType, matchCount),
      loadRecentMatches(owners.right.ouid, matchType, matchCount),
    ]).then(([leftMatches, rightMatches]) => {
      if (!active) return
      setComparison({
        left: { owner: owners.left, matches: leftMatches, summary: summarizeMatches(leftMatches, owners.left.ouid) },
        right: { owner: owners.right, matches: rightMatches, summary: summarizeMatches(rightMatches, owners.right.ouid) },
      })
    }).catch((reason: unknown) => {
      if (active) setError(reason instanceof Error ? reason.message : '구단주 비교 데이터를 불러오지 못했습니다.')
    }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [owners, matchType, matchCount])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const left = leftNickname.trim()
    const right = rightNickname.trim()
    if (!left || !right) {
      setError('비교할 두 구단주 닉네임을 모두 입력해 주세요.')
      setOwners(null)
      setComparison(null)
      return
    }
    if (left === right) {
      setError('서로 다른 구단주를 입력해 주세요.')
      setOwners(null)
      setComparison(null)
      return
    }

    setLoading(true)
    setError('')
    setComparison(null)
    try {
      const [leftResult, rightResult] = await Promise.all([api.searchPlayer(left), api.searchPlayer(right)])
      const leftOuid = asString(leftResult.ouid)
      const rightOuid = asString(rightResult.ouid)
      if (!leftOuid || !rightOuid) throw new Error('닉네임에 해당하는 구단주를 찾지 못했습니다.')
      if (leftOuid === rightOuid) throw new Error('서로 다른 구단주를 입력해 주세요.')
      setOwners({ left: { nickname: left, ouid: leftOuid }, right: { nickname: right, ouid: rightOuid } })
    } catch (reason: unknown) {
      setLoading(false)
      setError(reason instanceof Error ? reason.message : '구단주를 찾지 못했습니다.')
    }
  }

  return (
    <main className="utility-page compare-page">
      <section className="page-shell content-header"><span className="eyebrow">OWNER COMPARE</span><h1>두 구단주의 기록을<br /><em>나란히 비교하세요.</em></h1><p>같은 매치 종류와 최근 경기 범위로 실제 API 기록을 비교합니다. 승패에 대한 임의의 결론은 내리지 않습니다.</p></section>
      <section className="page-shell owner-compare-form-section"><form className="owner-compare-form" onSubmit={submit}><div className="owner-compare-input"><label>첫 번째 구단주<input value={leftNickname} onChange={(event) => setLeftNickname(event.target.value)} placeholder="닉네임 입력" /></label><span className="compare-vs">VS</span><label>두 번째 구단주<input value={rightNickname} onChange={(event) => setRightNickname(event.target.value)} placeholder="닉네임 입력" /></label></div><div className="owner-compare-options"><label className="select-wrap">매치 종류<select value={matchType} onChange={(event) => setMatchType(Number(event.target.value))}>{matchTypes.map((item) => <option key={getMatchTypeId(item)} value={getMatchTypeId(item)}>{getMatchTypeName(item)}</option>)}</select></label><label className="select-wrap">분석 범위<select value={matchCount} onChange={(event) => setMatchCount(Number(event.target.value))}><option value={5}>최근 5경기</option><option value={10}>최근 10경기</option><option value={20}>최근 20경기</option></select></label><button className="primary-button" type="submit" disabled={loading}>{loading ? '불러오는 중…' : '비교 시작하기 ↗'}</button></div></form></section>
      <section className="page-shell owner-compare-result-section">{error && <StatusMessage type="error" message={error} />}{loading && <div className="compare-loading"><span className="loader" /><strong>두 구단주의 최근 기록을 모으는 중입니다.</strong><p>경기 상세 기록을 순서대로 확인하고 있습니다.</p></div>}{!loading && !error && comparison && <><div className="section-toolbar"><SectionTitle eyebrow="COMPARISON BOARD" title="최근 경기 비교 결과" description={`${matchCount}경기 범위에서 확인 가능한 기록만 나란히 표시합니다.`} /><span className="summary-sample">{comparison.left.matches.length} / {comparison.right.matches.length}경기 조회</span></div><OwnerComparisonTable left={comparison.left} right={comparison.right} /></>}{!loading && !error && !comparison && <div className="compare-empty"><span>VS</span><strong>두 닉네임을 입력하면<br />비교 결과가 나타납니다.</strong><p>승률, 득실, 슈팅 효율, 최근 흐름을 한 화면에서 확인할 수 있습니다.</p></div>}</section>
    </main>
  )
}

type ShotPoint = {
  id: string
  matchId: string
  playerId: string
  x: number
  y: number
  team: 'mine' | 'opponent'
  playerName: string
  result: number
  goalTime: unknown
  timeSeconds: number | null
  type: unknown
}

function buildShotPoints(participants: JsonObject[], myOuid: string, playerNames: Record<string, string>, matchId = ''): ShotPoint[] {
  return participants.flatMap((participant, participantIndex) => {
    const team: ShotPoint['team'] = asString(participant.ouid) === myOuid || (!myOuid && participantIndex === 0) ? 'mine' : 'opponent'
    return getShootDetails(participant).map((shot, shotIndex) => {
      const rawX = Number(shot.x)
      const rawY = Number(shot.y)
      const playerId = asString(shot.spId)
      return {
        id: `${matchId || 'match'}-${team}-${participantIndex}-${shotIndex}`,
        matchId,
        playerId,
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

function buildOwnerShotPoints(matches: MatchDetail[], ouid: string, playerNames: Record<string, string>): ShotPoint[] {
  return matches.flatMap((match, index) => {
    const matchId = asString(match.matchId, `match-${index}`)
    return buildShotPoints(getMatchParticipants(match), ouid, playerNames, matchId).filter((shot) => shot.team === 'mine')
  })
}

type ShotFilter = 'all' | 'goal' | 'onTarget' | 'offTarget'

function ShootingMap({ shots, recent = false }: { shots: ShotPoint[]; recent?: boolean }) {
  const [filter, setFilter] = useState<ShotFilter>('all')
  const [selectedShotId, setSelectedShotId] = useState<string | null>(shots[0]?.id ?? null)
  const visibleShots = shots.filter((shot) => {
    if (filter === 'goal') return shot.result === 3
    if (filter === 'onTarget') return shot.result === 1
    if (filter === 'offTarget') return ![1, 3].includes(shot.result)
    return true
  })
  const selectedShot = visibleShots.find((shot) => shot.id === selectedShotId) ?? visibleShots[0]

  useEffect(() => {
    setSelectedShotId(visibleShots[0]?.id ?? null)
  }, [filter, shots])

  return (
    <div className="shooting-map-card">
      <div className="detail-block-heading"><div><span className="eyebrow">{recent ? 'RECENT SHOT MAP' : 'SHOT MAP'}</span><h2>{recent ? '최근 슈팅 위치' : '슈팅 위치'}</h2></div><span>{recent && filter !== 'all' ? `${visibleShots.length} / ${shots.length}회` : `${shots.length}회`}</span></div>
      {recent && <div className="shot-filter-group" role="group" aria-label="슈팅 결과 필터">{([['all', '전체'], ['goal', '골'], ['onTarget', '유효'], ['offTarget', '일반']] as Array<[ShotFilter, string]>).map(([value, label]) => <button type="button" key={value} className={`shot-filter ${filter === value ? 'is-active' : ''}`} onClick={() => setFilter(value)}>{label}</button>)}</div>}
      {!visibleShots.length && <div className="detail-empty">{shots.length ? '선택한 결과의 슈팅 위치가 없습니다.' : '이 경기에는 슈팅 위치 데이터가 없습니다.'}</div>}
      {visibleShots.length > 0 && <>
        <div className="pitch-wrap"><div className="pitch"><span className="pitch-halfway" /><span className="pitch-center-circle" /><span className="pitch-center-dot" /><span className="pitch-box pitch-box-left" /><span className="pitch-box pitch-box-right" /><span className="pitch-goal pitch-goal-left" /><span className="pitch-goal pitch-goal-right" />{visibleShots.map((shot) => <button type="button" key={shot.id} className={`shot-marker ${getShotResultClass(shot.result)} ${shot.team === 'opponent' ? 'is-opponent' : ''} ${shot.id === selectedShot?.id ? 'is-selected' : ''}`} style={{ left: `${shot.x * 100}%`, top: `${shot.y * 100}%` }} onClick={() => setSelectedShotId(shot.id)} aria-label={`${shot.playerName} ${formatShootTime(shot.goalTime)} ${getShotResultLabel(shot.result)}`}><span /></button>)}</div></div>
        <div className="shot-legend"><span><i className="legend-dot legend-goal" />골</span><span><i className="legend-dot legend-on-target" />유효 슈팅</span><span><i className="legend-dot legend-off-target" />일반 슈팅</span>{!recent && <><span><i className="legend-line" />내 팀</span><span><i className="legend-line opponent" />상대</span></>}</div>
        {selectedShot && <div className="selected-shot"><span className={`selected-shot-badge ${getShotResultClass(selectedShot.result)}`}>{getShotResultLabel(selectedShot.result)}</span><div><strong>{selectedShot.playerName}</strong><small>{formatShootTime(selectedShot.goalTime)} · {getShotTypeLabel(selectedShot.type)}</small></div></div>}
      </>}
    </div>
  )
}

function MatchTimeline({ shots }: { shots: ShotPoint[] }) {
  const penaltyShots = shots.filter((shot) => isPenaltyShootTime(shot.goalTime))
  const timelineShots = shots.filter((shot) => !isPenaltyShootTime(shot.goalTime))
  const hasExtraTime = timelineShots.some((shot) => isExtraTime(shot.goalTime) || (shot.timeSeconds ?? 0) > 90 * 60)
  const timelineEndSeconds = hasExtraTime ? 120 * 60 : 90 * 60
  const timelineMarks = hasExtraTime
    ? [{ label: "0'", position: 0 }, { label: "45'", position: 37.5 }, { label: "90'", position: 75 }, { label: "105'", position: 87.5 }, { label: "120'", position: 100 }]
    : [{ label: "0'", position: 0 }, { label: "45'", position: 50 }, { label: "90'", position: 100 }]
  const penaltyRows: Array<{ label: string; team: ShotPoint['team']; attempts: ShotPoint[] }> = [
    { label: '내 팀', team: 'mine', attempts: penaltyShots.filter((shot) => shot.team === 'mine') },
    { label: '상대', team: 'opponent', attempts: penaltyShots.filter((shot) => shot.team === 'opponent') },
  ]

  return (
    <section className="timeline-card">
      <div className="detail-block-heading"><div><span className="eyebrow">MATCH TIMELINE</span><h2>경기 흐름</h2></div><span>{hasExtraTime ? "0' — 120'" : "0' — 90'"}</span></div>
      {!timelineShots.length && !penaltyShots.length && <div className="detail-empty">표시할 슈팅 타임라인이 없습니다.</div>}
      {timelineShots.length > 0 && <><div className="timeline-track">{timelineMarks.map((mark, index) => <span className="timeline-label" key={mark.label} style={{ left: `${mark.position}%`, transform: index === 0 ? 'translateX(0)' : index === timelineMarks.length - 1 ? 'translateX(-100%)' : 'translateX(-50%)' }}>{mark.label}</span>)}<div className="timeline-line" />{timelineShots.map((shot) => <button type="button" key={shot.id} className={`timeline-marker ${getShotResultClass(shot.result)} ${shot.team === 'opponent' ? 'is-opponent' : ''}`} style={{ left: `${Math.min((shot.timeSeconds ?? 0) / timelineEndSeconds, 1) * 100}%` }} title={`${formatShootTime(shot.goalTime)} ${getShotResultLabel(shot.result)}`} aria-label={`${formatShootTime(shot.goalTime)} ${getShotResultLabel(shot.result)}`} />)}</div><div className="timeline-events">{timelineShots.map((shot) => <div className="timeline-event" key={shot.id}><span className={`timeline-event-dot ${getShotResultClass(shot.result)} ${shot.team === 'opponent' ? 'is-opponent' : ''}`} /><strong>{formatShootTime(shot.goalTime)}</strong><span>{shot.playerName}</span><small>{getShotResultLabel(shot.result)}</small></div>)}</div></>}
      {penaltyShots.length > 0 && <div className="penalty-shootout"><div className="penalty-heading"><div><span className="eyebrow">PENALTY SHOOTOUT</span><h3>승부차기</h3></div><span>본 경기 타임라인과 별도 집계</span></div>{penaltyRows.filter((row) => row.attempts.length > 0).map((row) => { const goals = row.attempts.filter((shot) => shot.result === 3).length; return <div className="penalty-row" key={row.team}><strong>{row.label}</strong><div className="penalty-attempts">{row.attempts.map((shot, index) => <span className={`penalty-attempt ${shot.result === 3 ? 'is-goal' : 'is-miss'}`} key={shot.id} title={`${index + 1}번째 킥 · ${shot.result === 3 ? '성공' : '실패'}`}>{shot.result === 3 ? 'O' : 'X'}</span>)}</div><b className="penalty-score">{goals} / {row.attempts.length}</b></div>})}</div>}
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

  if (loading) return <main className="utility-page page-shell"><StatusMessage type="loading" message="경기 상세 기록을 불러오는 중입니다." /></main>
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
  const shots = buildShotPoints(participants, matchOwnerOuid, playerNames, matchId)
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
        <div className="match-hero-note">이 경기에서 나온 주요 기록을 정리했습니다.</div>
      </section>
      <section className="page-shell comparison-section"><div className="detail-block-heading"><div><span className="eyebrow">MATCH STATS</span><h2>경기 데이터 비교</h2></div><span>내 기록 기준</span></div><div className="comparison-table"><div className="comparison-row comparison-head"><span>{asString(mine?.nickname, '내 구단')}</span><strong>경기 항목</strong><span>{asString(opponent?.nickname, '상대 구단')}</span></div>{comparisonRows.map((row) => <div className="comparison-row" key={row.label}><span>{row.mine === null ? '-' : `${formatMetric(row.mine, 1)}${row.suffix}`}</span><strong>{row.label}</strong><span>{row.opponent === null ? '-' : `${formatMetric(row.opponent, 1)}${row.suffix}`}</span></div>)}</div></section>
      <section className="page-shell visual-analysis-grid"><ShootingMap shots={shots} /><MatchTimeline shots={shots} /></section>
      <section className="page-shell detail-footnote"><span>기록 안내</span><p>슈팅 위치와 시간은 경기 기록을 기준으로 표시됩니다. 상대 구단주 정보가 일부 누락된 경기는 확인 가능한 기록만 제공합니다.</p></section>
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
  const averageAccuracy = averageRankerMetric(rankedRows, shotAccuracy)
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
        <div><span className="eyebrow">COMPARISON RESULT</span><h2>상위 랭커 기준 비교 결과</h2><p>선택한 선수의 포지션별 20경기 평균 스탯입니다. 참여 경기 수가 많을수록 비교 표본이 큽니다.</p></div>
        <span className="result-date">기준 {latestDate ? formatDate(latestDate) : '조회 시각'}</span>
      </div>

      <div className="ranker-summary-grid">
        <div className="ranker-summary-card"><span>비교 선수</span><strong>{formatNumber(rankedRows.length)}명</strong><small>조회된 포지션 기준</small></div>
        <div className="ranker-summary-card"><span>경기 표본</span><strong>{formatNumber(totalMatches)}</strong><small>선수별 참여 경기 합계</small></div>
        <div className="ranker-summary-card"><span>평균 득점</span><strong>{formatMetric(averageRankerValue(rankedRows, 'goal'))}</strong><small>선수별 경기 평균</small></div>
        <div className="ranker-summary-card"><span>평균 도움</span><strong>{formatMetric(averageRankerValue(rankedRows, 'assist'))}</strong><small>선수별 경기 평균</small></div>
        <div className="ranker-summary-card"><span>평균 슈팅 정확도</span><strong>{formatMetric(averageAccuracy, 1)}{averageAccuracy !== null ? '%' : ''}</strong><small>유효슈팅 / 슈팅</small></div>
        <div className="ranker-summary-card"><span>평균 태클</span><strong>{formatMetric(averageRankerValue(rankedRows, 'tackle'))}</strong><small>수비 지표</small></div>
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
            <thead><tr><th>선수</th><th>포지션</th><th>참여 경기</th><th>득점</th><th>도움</th><th>슈팅</th><th>유효슈팅</th><th>슈팅 정확도</th><th>패스 시도</th><th>패스 성공</th><th>패스 성공률</th><th>태클</th><th>인터셉트</th><th>블록</th></tr></thead>
            <tbody>{rankedRows.map((row, index) => {
              const rate = passRate(row)
              const accuracy = shotAccuracy(row)
              const rowId = getRankerStatId(row)
              return <tr key={`${getRankerStatId(row)}-${asString(row.spPosition, String(index))}`}>
                <td data-label="선수"><div className="ranker-player-cell"><b>{String(index + 1).padStart(2, '0')}</b>{rowId && <img src={api.getPlayerActionImageUrl(rowId)} alt={`${rowName(row)} 액션샷`} loading="lazy" onError={(event) => handlePlayerActionImageError(event, rowId)} />}<span><strong>{rowName(row)}</strong><small>{selectedSeasons.get(rowId) ?? '랭커 평균 스탯'}</small></span></div></td>
                <td data-label="포지션"><span className="position-pill">{rowPosition(row)}</span></td>
                <td data-label="참여 경기">{formatMetric(getRankerValue(row, 'matchCount'), 0)}</td>
                <td data-label="득점" className="metric-emphasis">{formatMetric(getRankerValue(row, 'goal'))}</td>
                <td data-label="도움">{formatMetric(getRankerValue(row, 'assist'))}</td>
                <td data-label="슈팅">{formatMetric(getRankerValue(row, 'shoot'))}</td>
                <td data-label="유효슈팅">{formatMetric(getRankerValue(row, 'effectiveShoot'))}</td>
                <td data-label="슈팅 정확도">{formatMetric(accuracy, 1)}{accuracy !== null ? '%' : ''}</td>
                <td data-label="패스 시도">{formatMetric(getRankerValue(row, 'passTry'))}</td>
                <td data-label="패스 성공">{formatMetric(getRankerValue(row, 'passSuccess'))}</td>
                <td data-label="패스 성공률">{formatMetric(rate, 1)}{rate !== null ? '%' : ''}</td>
                <td data-label="태클">{formatMetric(getRankerValue(row, 'tackle'))}</td>
                <td data-label="인터셉트">{formatMetric(getRankerValue(row, 'interception'))}</td>
                <td data-label="블록">{formatMetric(getRankerValue(row, 'block'))}</td>
              </tr>
            })}</tbody>
          </table>
        </div>
          <p className="table-note">※ 상위 랭커 경기 평균값이며, 개인 전적과는 다를 수 있습니다.</p>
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
      if (!rows.length) throw new Error('선택한 조건으로 조회된 랭커 기록이 없습니다.')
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

          <button className="primary-button" type="submit" disabled={loading || metaLoading}>{loading ? '분석 중…' : '랭커 비교 시작하기 ↗'}</button>
          <p className="form-help">상위 랭커의 선수·포지션별 평균값으로 비교합니다.</p>
        </form>

        <div className="ranker-result-area">
          {error && <StatusMessage type="error" message={error} />}
          {loading && <div className="ranker-loading"><span className="loader" /><strong>랭커 비교 결과를 정리하는 중입니다.</strong><p>선택한 선수의 포지션별 기록을 비교하고 있어요.</p></div>}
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
      setError(reason instanceof Error ? reason.message : '게임 기준표를 불러오지 못했습니다.')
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
      <section className="page-shell content-header"><span className="eyebrow">GAME GUIDE</span><h1>게임을 이해하는<br /><em>기준표</em></h1><p>매치, 등급, 시즌, 포지션 정보를 이름과 이미지로 확인하세요. 랭커 분석에 필요한 기준도 쉽게 찾을 수 있습니다.</p></section>
      <section className="page-shell metadata-grid">
        {metadataDefinitions.map((definition) => <button type="button" className={`metadata-card ${activeKey === definition.key ? 'is-active' : ''}`} key={definition.key} onClick={() => { setActiveKey(definition.key); setQuery('') }}><span className="feature-index">{definition.label}</span><strong>{loading ? '—' : formatNumber(data[definition.key]?.length)}</strong><p>{definition.description}</p></button>)}
      </section>
      <section className="page-shell metadata-table-section">
        <div className="metadata-toolbar"><SectionTitle eyebrow={activeDefinition?.label.toUpperCase()} title={activeDefinition?.label ?? '게임 기준표'} description="필요한 항목을 검색해서 바로 찾아보세요." /><label className="metadata-search"><span aria-hidden="true">⌕</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="이름 또는 번호 검색" aria-label="게임 기준표 검색" /></label></div>
        {loading && <StatusMessage type="loading" message="게임 기준표를 불러오는 중입니다." />}
        {!loading && error && <StatusMessage type="error" message={error} onRetry={() => void load()} />}
        {!loading && !error && !visibleItems.length && <StatusMessage type="empty" message="검색 조건에 맞는 항목이 없습니다." />}
        {!loading && !error && visibleItems.length > 0 && activeKey === 'seasons' && <div className="season-grid">{visibleItems.map((item, index) => { const season = item as SeasonMeta; return <article className="season-card" key={`${metadataCode(activeKey, item)}-${index}`}><div className="season-image">{season.seasonImg ? <img src={season.seasonImg} alt="" loading="lazy" /> : <span>FC</span>}</div><div><strong>{metadataLabel(activeKey, item)}</strong></div></article> })}</div>}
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
        <Route path="/player-card/:playerId" element={<PlayerDetailPage />} />
        <Route path="/player/:ouid" element={<PlayerPage />} />
        <Route path="/match/:matchId" element={<MatchDetailPage />} />
        <Route path="/rankers" element={<RankersPage />} />
        <Route path="/compare" element={<OwnerComparePage />} />
        <Route path="/trades" element={<TradePage />} />
        <Route path="/metadata" element={<MetadataPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
      <footer className="site-footer"><div className="page-shell footer-inner"><span className="brand footer-brand"><span className="brand-mark">FC</span><span>SCAN</span></span><span>FC SCAN은 넥슨의 공식 서비스가 아닌 팬메이드 기록 분석 서비스입니다.</span><span>Data based on NEXON Open API</span></div></footer>
    </div>
  )
}

