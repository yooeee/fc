import { asArray, asString, formatDate, isObject } from '../api'
import type { JsonObject } from '../types'

type MatchCardProps = {
  match: JsonObject
  ouid: string
}

function getParticipant(match: JsonObject, ouid: string): JsonObject | undefined {
  const participants = asArray(match.matchInfo)
  return participants.find((participant) => asString(participant.ouid) === ouid) ?? participants[0]
}

function resultFor(participant: JsonObject | undefined): string {
  const detail = participant && isObject(participant.matchDetail) ? participant.matchDetail : undefined
  const result = asString(detail?.matchResult).toLowerCase()
  if (result.includes('win') || result.includes('승')) return '승'
  if (result.includes('lose') || result.includes('패')) return '패'
  if (result.includes('draw') || result.includes('무')) return '무'
  return '기록'
}

function resultClass(result: string): string {
  if (result === '승') return 'match-win'
  if (result === '패') return 'match-loss'
  if (result === '무') return 'match-draw'
  return 'match-neutral'
}

export default function MatchCard({ match, ouid }: MatchCardProps) {
  const participant = getParticipant(match, ouid)
  const detail = participant && isObject(participant.matchDetail) ? participant.matchDetail : {}
  const result = resultFor(participant)
  const opponent = asArray(match.matchInfo).find(
    (item) => asString(item.ouid) !== ouid,
  )

  return (
    <article className="match-card">
      <div className={`match-result ${resultClass(result)}`}>{result}</div>
      <div className="match-main">
        <div className="match-topline">
          <span>{formatDate(match.matchDate)}</span>
          <span className="match-type-label">{asString(match.matchType, '매치')}</span>
        </div>
        <div className="match-scoreline">
          <strong>{asString(participant?.nickname, '내 구단')}</strong>
          <span className="score-divider">vs</span>
          <strong>{asString(opponent?.nickname, '상대 구단')}</strong>
        </div>
        <div className="match-detail-line">
          <span>점유율 {asString(detail.possession, '-')}%</span>
          <span>슈팅 {isObject(detail.shoot) ? asString(detail.shoot.total, '-') : '-'}</span>
          <span>패스 {isObject(detail.pass) ? asString(detail.pass.try, '-') : '-'}</span>
        </div>
      </div>
      <span className="match-arrow" aria-hidden="true">→</span>
    </article>
  )
}
