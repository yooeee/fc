// 디자인 미리보기용 예시 리그. 경기만 만들고 순위·득점·상대 전적은 모두 경기에서 계산한다.
// 실제 서비스에서는 MATCHES 자리에 백엔드가 모은 맞대결이 들어간다.

export type Shape = 'shield' | 'round' | 'swiss' | 'hex'
export type Pattern = 'plain' | 'stripes' | 'hoops' | 'half' | 'sash' | 'quarters'
export type Emblem = 'moon' | 'ball' | 'bolt' | 'cat' | 'goal' | 'wall' | 'cup' | 'watch' | 'crown' | 'star'
export type CrestSpec = { shape: Shape; pattern: Pattern; emblem: Emblem; a: string; b: string; mark: string }

export type Team = { id: string; name: string; crest: CrestSpec; att: number; def: number; squad: string[] }
export type Goal = { side: 0 | 1; minute: number; scorer: string; assist?: string }
export type Shot = { side: 0 | 1; x: number; y: number; kind: 'goal' | 'on' | 'off' }
export type SideStats = { possession: number; shots: number; onTarget: number; corners: number; pass: number; fouls: number }
export type Match = {
  id: number
  date: Date
  week: number
  teams: [Team, Team]
  score: [number, number]
  goals: Goal[]
  shots: Shot[]
  stats: [SideStats, SideStats]
}
export type Result = '승' | '무' | '패'

export const LEAGUE = {
  name: '금요일 밤 리그',
  season: '시즌 4',
  start: new Date(2026, 10, 16),
  end: new Date(2026, 11, 27),
  legs: 3,
  penalty: '치킨 두 마리',
}

const c = (shape: Shape, pattern: Pattern, emblem: Emblem, a: string, b: string, mark: string): CrestSpec =>
  ({ shape, pattern, emblem, a, b, mark })

// 선수는 공격수부터: 앞쪽일수록 득점 비중이 높다.
export const TEAMS: Team[] = [
  { id: 'dawn', name: '새벽두시', crest: c('shield', 'plain', 'moon', '#1d2c78', '#16225f', '#ffd21f'), att: 2.35, def: 0.82, squad: ['호나우두', '손흥민', '지단', '굴리트', '비에이라'] },
  { id: 'cat', name: '침착한고양이', crest: c('swiss', 'half', 'cat', '#6a3aa2', '#54298a', '#fff3dc'), att: 2.1, def: 0.86, squad: ['앙리', '베르캄프', '피레스', '융베리', '비에이라'] },
  { id: 'tiki', name: '티키타카만함', crest: c('round', 'stripes', 'ball', '#c4152f', '#fff', '#fff'), att: 1.95, def: 1.0, squad: ['에투', '메시', '이니에스타', '차비', '푸욜'] },
  { id: 'bolt', name: '치달장인', crest: c('hex', 'sash', 'bolt', '#f26a1b', '#1c1c1c', '#fff'), att: 2.25, def: 1.28, squad: ['음바페', '호날두', '베일', '카푸', '에시앙'] },
  { id: 'wall', name: '수비는기세', crest: c('swiss', 'quarters', 'wall', '#7c1d2e', '#5f1322', '#f0c862'), att: 1.3, def: 0.74, squad: ['드로그바', '박지성', '람파드', '마켈렐레', '테리'] },
  { id: 'post', name: '골대맞고아웃', crest: c('shield', 'hoops', 'goal', '#0c7f92', '#fff', '#fff'), att: 1.65, def: 1.12, squad: ['차범근', '홀란드', '더 브라위너', '귄도안', '스톤스'] },
  { id: 'work', name: '퇴근후한판', crest: c('round', 'half', 'cup', '#2a72d4', '#1f5bb0', '#fff'), att: 1.45, def: 1.24, squad: ['셰우첸코', '카카', '세도로프', '피를로', '말디니'] },
  { id: 'extra', name: '연장가자', crest: c('hex', 'stripes', 'watch', '#1b1b1d', '#fff', '#fff'), att: 1.3, def: 1.42, squad: ['델피에로', '트레제게', '네드베드', '다비즈', '부폰'] },
]
export const teamById = (id: string) => TEAMS.find((t) => t.id === id)

function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const PLAYED = 71

function build() {
  const r = rng(2026)
  const int = (lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1))
  const pairs: [Team, Team][] = []
  for (let leg = 0; leg < LEAGUE.legs; leg++) {
    const round: [Team, Team][] = []
    TEAMS.forEach((a, i) => TEAMS.slice(i + 1).forEach((b) => round.push(leg % 2 ? [b, a] : [a, b])))
    for (let i = round.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1))
      ;[round[i], round[j]] = [round[j], round[i]]
    }
    pairs.push(...round)
  }
  const poisson = (mean: number) => {
    const limit = Math.exp(-mean)
    let k = 0
    for (let p = r(); p > limit; p *= r()) k++
    return Math.min(k, 6)
  }
  const pickScorer = (t: Team) => t.squad[[0, 0, 0, 0, 1, 1, 1, 2, 2, 3, 4][int(0, 10)]]

  const matches = pairs.slice(0, PLAYED).map((teams, i): Match => {
    const day = Math.floor((i * 36) / PLAYED)
    const slot = i - Math.ceil((day * PLAYED) / 36)
    const date = new Date(2026, 10, 16 + day, 21 + slot, int(2, 55))
    const score = [poisson(teams[0].att * teams[1].def), poisson(teams[1].att * teams[0].def)] as [number, number]
    const goals = ([0, 1] as const)
      .flatMap((side) => Array.from({ length: score[side] }, (): Goal => {
        const scorer = pickScorer(teams[side])
        const helper = teams[side].squad[int(0, 4)]
        return { side, minute: int(3, 90), scorer, assist: helper !== scorer ? helper : undefined }
      }))
      .sort((a, b) => a.minute - b.minute)
    const possession = Math.round(50 + (teams[0].att - teams[1].att) * 7 + int(-7, 7))
    const shots: Shot[] = []
    const stats = ([0, 1] as const).map((side): SideStats => {
      const on = score[side] + int(1, 4)
      const off = int(1, 5)
      for (let s = 0; s < on + off; s++) {
        const kind = s < score[side] ? 'goal' : s < on ? 'on' : 'off'
        // x: 골라인까지 거리 0~1, y: 좌우 0~1. 골은 박스 안에 몰린다.
        shots.push({ side, kind, x: kind === 'goal' ? 0.05 + r() * 0.24 : 0.08 + r() * 0.44, y: 0.5 + (r() - 0.5) * (kind === 'goal' ? 0.4 : 0.66) })
      }
      return { possession: side ? 100 - possession : possession, shots: on + off, onTarget: on, corners: int(0, 7), pass: int(74, 92), fouls: int(0, 4) }
    }) as [SideStats, SideStats]
    return { id: i + 1, date, week: Math.floor(day / 7) + 1, teams, score, goals, shots, stats }
  })
  return { matches, upcoming: pairs.slice(PLAYED) }
}

const built = build()
export const MATCHES = built.matches
export const UPCOMING = built.upcoming
export const RECENT = [...MATCHES].reverse()
export const TOTAL = MATCHES.length + UPCOMING.length

export const sideOf = (m: Match, t: Team): 0 | 1 | null => (m.teams[0] === t ? 0 : m.teams[1] === t ? 1 : null)
export function resultFor(m: Match, t: Team): Result {
  const s = sideOf(m, t) ?? 0
  const d = m.score[s] - m.score[1 - s]
  return d > 0 ? '승' : d < 0 ? '패' : '무'
}

export type Row = { team: Team; rank: number; p: number; w: number; d: number; l: number; gf: number; ga: number; gd: number; pts: number; form: Result[]; matches: Match[] }

export function standings(matches: Match[] = MATCHES): Row[] {
  const rows = TEAMS.map((team): Row => {
    const mine = matches.filter((m) => sideOf(m, team) !== null)
    const res = mine.map((m) => resultFor(m, team))
    const n = (x: Result) => res.filter((y) => y === x).length
    const gf = mine.reduce((a, m) => a + m.score[sideOf(m, team)!], 0)
    const ga = mine.reduce((a, m) => a + m.score[1 - sideOf(m, team)!], 0)
    return { team, rank: 0, p: mine.length, w: n('승'), d: n('무'), l: n('패'), gf, ga, gd: gf - ga, pts: n('승') * 3 + n('무'), form: res.slice(-5), matches: mine }
  })
  rows.sort((a, b) => b.pts - a.pts || b.gd - a.gd || b.gf - a.gf)
  rows.forEach((row, i) => (row.rank = i + 1))
  return rows
}
export const TABLE = standings()
export const WEEKS = Array.from({ length: Math.max(...MATCHES.map((m) => m.week)) }, (_, i) => i + 1)
export const RANK_BY_WEEK = WEEKS.map((w) => {
  const t = standings(MATCHES.filter((m) => m.week <= w))
  return Object.fromEntries(t.map((row) => [row.team.id, row.rank])) as Record<string, number>
})

export type PlayerRow = { name: string; team: Team; goals: number; assists: number }
export const PLAYERS: PlayerRow[] = (() => {
  const map = new Map<string, PlayerRow>()
  const at = (team: Team, name: string) => {
    const key = `${team.id}/${name}`
    if (!map.has(key)) map.set(key, { name, team, goals: 0, assists: 0 })
    return map.get(key)!
  }
  MATCHES.forEach((m) => m.goals.forEach((g) => {
    at(m.teams[g.side], g.scorer).goals++
    if (g.assist) at(m.teams[g.side], g.assist).assists++
  }))
  return [...map.values()]
})()
export const SCORERS = [...PLAYERS].sort((a, b) => b.goals - a.goals || b.assists - a.assists)
export const ASSISTERS = [...PLAYERS].sort((a, b) => b.assists - a.assists || b.goals - a.goals)

export function headToHead(a: Team, b: Team) {
  const list = MATCHES.filter((m) => sideOf(m, a) !== null && sideOf(m, b) !== null)
  const n = (x: Result) => list.filter((m) => resultFor(m, a) === x).length
  const goals = (t: Team) => list.reduce((s, m) => s + m.score[sideOf(m, t)!], 0)
  return { list, w: n('승'), d: n('무'), l: n('패'), gf: goals(a), ga: goals(b) }
}

const DAY = ['일', '월', '화', '수', '목', '금', '토']
export const fmtDate = (d: Date) => `${d.getMonth() + 1}월 ${d.getDate()}일 (${DAY[d.getDay()]})`
export const fmtTime = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
export const signed = (n: number) => (n > 0 ? `+${n}` : `${n}`)
