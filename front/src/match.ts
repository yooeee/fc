import { asArray, asNumber, asString, isObject } from './api'
import type { JsonObject } from './types'

export function getMatchParticipants(match: JsonObject): JsonObject[] {
  return asArray(match.matchInfo)
}

export function getMatchParticipant(match: JsonObject, ouid: string): JsonObject | undefined {
  const participants = getMatchParticipants(match)
  return participants.find((participant) => asString(participant.ouid) === ouid) ?? participants[0]
}

export function getOpponentParticipant(match: JsonObject, ouid: string): JsonObject | undefined {
  return getMatchParticipants(match).find((participant) => asString(participant.ouid) !== ouid)
}

export function getMatchResult(participant: JsonObject | undefined): string {
  const detail = participant && isObject(participant.matchDetail) ? participant.matchDetail : undefined
  const result = asString(detail?.matchResult).toLowerCase()
  if (result.includes('win') || result.includes('승')) return '승'
  if (result.includes('lose') || result.includes('패')) return '패'
  if (result.includes('draw') || result.includes('무')) return '무'
  return '기록'
}

export function getGoals(participant: JsonObject | undefined): number | null {
  const shoot = participant && isObject(participant.shoot) ? participant.shoot : undefined
  const value = shoot?.goalTotalDisplay ?? shoot?.goalTotal
  const goals = Number(value)
  return Number.isFinite(goals) ? goals : null
}

export function getDetailNumber(participant: JsonObject | undefined, group: string, key: string): number | null {
  const values = participant && isObject(participant[group]) ? participant[group] : undefined
  const value = Number(values?.[key])
  return Number.isFinite(value) ? value : null
}

export function getMatchResultClass(result: string): string {
  if (result === '승') return 'match-win'
  if (result === '패') return 'match-loss'
  if (result === '무') return 'match-draw'
  return 'match-neutral'
}

export function getShootDetails(participant: JsonObject | undefined): JsonObject[] {
  return participant ? asArray(participant.shootDetail) : []
}

export function decodeGoalTime(value: unknown): number | null {
  const raw = Number(value)
  if (!Number.isFinite(raw) || raw < 0) return null

  const periodSize = 2 ** 24
  if (raw < periodSize) return raw
  if (raw < periodSize * 2) return raw - periodSize + 45 * 60
  if (raw < periodSize * 3) return raw - periodSize * 2 + 90 * 60
  if (raw < periodSize * 4) return raw - periodSize * 3 + 105 * 60
  if (raw < periodSize * 5) return raw - periodSize * 4 + 120 * 60
  return raw
}

export function isExtraTime(value: unknown): boolean {
  const raw = Number(value)
  const periodSize = 2 ** 24
  return Number.isFinite(raw) && raw >= periodSize * 2 && raw < periodSize * 4
}

export function isPenaltyShootTime(value: unknown): boolean {
  const raw = Number(value)
  const periodSize = 2 ** 24
  return Number.isFinite(raw) && raw >= periodSize * 4 && raw < periodSize * 5
}

export function formatShootTime(value: unknown): string {
  const seconds = decodeGoalTime(value)
  if (seconds === null) return '시간 정보 없음'
  const minute = Math.floor(seconds / 60)
  const second = Math.floor(seconds % 60)
  return `${minute}'${String(second).padStart(2, '0')}`
}

export function getShotResultLabel(value: unknown): string {
  const result = asNumber(value, -1)
  if (result === 3) return '골'
  if (result === 1) return '유효 슈팅'
  if (result === 2) return '빗나간 슈팅'
  return '슈팅'
}

export function getShotResultClass(value: unknown): string {
  const result = asNumber(value, -1)
  if (result === 3) return 'shot-goal'
  if (result === 1) return 'shot-on-target'
  return 'shot-off-target'
}

export function getShotTypeLabel(value: unknown): string {
  const types: Record<number, string> = {
    1: '일반 슈팅', 2: '감아차기', 3: '헤딩', 4: '로빙', 5: '플레어', 6: '낮은 슈팅',
    7: '발리', 8: '프리킥', 9: '페널티킥', 10: '너클볼', 11: '바이시클', 12: '슈퍼 슈팅',
  }
  return types[asNumber(value, -1)] ?? '슈팅'
}

