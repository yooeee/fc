import type { JsonObject, MatchDetail, PlayerMeta, PlayerSummary, SearchResponse } from './types'

const API_BASE = (import.meta.env.VITE_API_BASE_URL?.trim() || '/api').replace(/\/+$/, '')

async function request<T>(path: string): Promise<T> {
  let response: Response
  try {
    response = await fetch(`${API_BASE}${path}`, {
      headers: { Accept: 'application/json' },
    })
  } catch {
    throw new Error('백엔드 서버에 연결할 수 없습니다. Nginx의 /api 프록시와 Spring Boot 서버를 확인해 주세요.')
  }

  if (!response.ok) {
    let message = `데이터를 불러오지 못했습니다. (${response.status})`
    const responseText = await response.text()
    try {
      const error = JSON.parse(responseText) as {
        message?: unknown
        error?: unknown
      }
      if (typeof error.message === 'string' && error.message.trim()) {
        message = error.message
      } else if (typeof error.error === 'string' && error.error.trim()) {
        message = error.error
      } else if (isObject(error.error)) {
        const name = typeof error.error.name === 'string' ? error.error.name : ''
        const nestedMessage = typeof error.error.message === 'string' ? error.error.message : ''
        if (nestedMessage) message = name ? `${name}: ${nestedMessage}` : nestedMessage
      }
    } catch {
      if (responseText.trim()) message = responseText.trim()
    }
    throw new Error(message)
  }

  return response.json() as Promise<T>
}

export const api = {
  searchPlayer(nickname: string) {
    return request<SearchResponse>(`/players/search?nickname=${encodeURIComponent(nickname)}`)
  },

  searchPlayers(query: string, limit = 8, seasonId?: number | null) {
    const params = new URLSearchParams({ query, limit: String(limit) })
    if (seasonId !== null && seasonId !== undefined) params.set('seasonId', String(seasonId))
    return request<PlayerMeta[]>(
      `/meta/players/search?${params.toString()}`,
    )
  },

  getPlayersByIds(ids: string[]) {
    if (!ids.length) return Promise.resolve([] as PlayerMeta[])
    return request<PlayerMeta[]>(`/meta/players/lookup?ids=${encodeURIComponent(ids.join(','))}`)
  },

  getPlayerImageUrl(id: number | string) {
    return `${API_BASE}/images/players/${encodeURIComponent(String(id))}`
  },

  getPlayerBaseImageUrl(id: number | string) {
    const value = Number(id)
    const baseId = Number.isSafeInteger(value) && value >= 1_000_000
      ? String(value % 1_000_000)
      : String(id)
    return `${API_BASE}/images/players/${encodeURIComponent(baseId)}`
  },

  getPlayerActionImageUrl(id: number | string) {
    return `${API_BASE}/images/players/${encodeURIComponent(String(id))}/action`
  },

  getPlayerBaseActionImageUrl(id: number | string) {
    const value = Number(id)
    const baseId = Number.isSafeInteger(value) && value >= 1_000_000
      ? String(value % 1_000_000)
      : String(id)
    return `${API_BASE}/images/players/${encodeURIComponent(baseId)}/action`
  },

  getPlayerSummary(ouid: string) {
    return request<PlayerSummary>(`/players/${encodeURIComponent(ouid)}/summary`)
  },

  getMatchIds(ouid: string, matchType: number, limit = 12) {
    return request<unknown>(
      `/players/${encodeURIComponent(ouid)}/matches?matchType=${matchType}&limit=${limit}`,
    )
  },

  getMatchDetail(matchId: string) {
    return request<MatchDetail>(`/matches/${encodeURIComponent(matchId)}`)
  },

  getMetadata(type: string) {
    return request<unknown>(`/meta/${type}`)
  },

  getRankerStats(matchType: number, players: string) {
    return request<unknown>(
      `/rankers/stats?matchType=${matchType}&players=${encodeURIComponent(players)}`,
    )
  },

  getTrades(tradeType: 'buy' | 'sell', limit = 20) {
    return request<unknown>(`/trades?tradeType=${tradeType}&limit=${limit}`)
  },
}

export function asArray(value: unknown): JsonObject[] {
  return Array.isArray(value) ? value.filter(isObject) : []
}

export function isObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function asString(value: unknown, fallback = ''): string {
  return typeof value === 'string' || typeof value === 'number' ? String(value) : fallback
}

export function asNumber(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

export function getMatchIdList(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return value.flatMap((item) => {
    if (typeof item === 'string') return [item]
    if (isObject(item) && typeof item.matchId === 'string') return [item.matchId]
    return []
  })
}

export function formatNumber(value: unknown): string {
  const number = Number(value)
  return Number.isFinite(number) ? number.toLocaleString('ko-KR') : '-'
}

export function formatDate(value: unknown): string {
  if (!value) return '날짜 정보 없음'
  const date = new Date(String(value))
  if (Number.isNaN(date.getTime())) return String(value)
  return new Intl.DateTimeFormat('ko-KR', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}

export function formatRelativeDate(value: unknown): string {
  if (!value) return '날짜 정보 없음'
  const date = new Date(String(value))
  if (Number.isNaN(date.getTime())) return String(value)

  const elapsedSeconds = Math.floor((Date.now() - date.getTime()) / 1000)
  if (elapsedSeconds < 60) return '방금 전'
  if (elapsedSeconds < 60 * 60) return `${Math.floor(elapsedSeconds / 60)}분 전`
  if (elapsedSeconds < 60 * 60 * 24) return `${Math.floor(elapsedSeconds / (60 * 60))}시간 전`
  if (elapsedSeconds < 60 * 60 * 24 * 7) return `${Math.floor(elapsedSeconds / (60 * 60 * 24))}일 전`
  return formatDate(value)
}

