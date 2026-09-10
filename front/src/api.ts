import type { JsonObject, MatchDetail, PlayerSummary, SearchResponse } from './types'

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? '/api'

async function request<T>(path: string): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    headers: { Accept: 'application/json' },
  })

  if (!response.ok) {
    let message = '데이터를 불러오지 못했습니다.'
    try {
      const error = (await response.json()) as { message?: string }
      message = error.message ?? message
    } catch {
      // 응답 본문이 JSON이 아닌 경우 기본 메시지를 사용한다.
    }
    throw new Error(message)
  }

  return response.json() as Promise<T>
}

export const api = {
  searchPlayer(nickname: string) {
    return request<SearchResponse>(`/players/search?nickname=${encodeURIComponent(nickname)}`)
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
    return request<JsonObject>(
      `/rankers/stats?matchType=${matchType}&players=${encodeURIComponent(players)}`,
    )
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
  return value.filter((item): item is string => typeof item === 'string')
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
