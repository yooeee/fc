import { Link } from 'react-router-dom'
import { asString, formatDate, formatRelativeDate, isObject } from '../api'
import { getDetailNumber, getGoals, getMatchParticipant, getMatchResult, getMatchResultClass, getOpponentParticipant } from '../match'
import type { JsonObject } from '../types'

type MatchCardProps = {
  match: JsonObject
  ouid: string
  matchTypeName?: string
  divisionName?: string
}

export default function MatchCard({ match, ouid, matchTypeName, divisionName }: MatchCardProps) {
  const participant = getMatchParticipant(match, ouid)
  const opponent = getOpponentParticipant(match, ouid)
  const detail = participant && isObject(participant.matchDetail) ? participant.matchDetail : {}
  const result = getMatchResult(participant)
  const myGoals = getGoals(participant)
  const opponentGoals = getGoals(opponent)
  const matchId = asString(match.matchId)
  const typeLabel = matchTypeName ?? `매치 ${asString(match.matchType, '정보 없음')}`
  const content = (
    <>
      <div className={`match-result ${getMatchResultClass(result)}`}>{result}</div>
      <div className="match-main">
        <div className="match-topline"><span className="match-type-label">{typeLabel}</span><span>{formatRelativeDate(match.matchDate)}</span><span>{formatDate(match.matchDate)}</span></div>
        <div className="match-scoreline"><strong>{asString(participant?.nickname, '내 구단')}</strong><b>{myGoals === null ? '-' : myGoals}<i>:</i>{opponentGoals === null ? '-' : opponentGoals}</b><strong>{asString(opponent?.nickname, '상대 구단')}</strong></div>
        <div className="match-detail-line">
          <span>점유율 {asString(detail.possession, '-')}%</span>
          <span>슈팅 {getDetailNumber(participant, 'shoot', 'shootTotal') ?? '-'}</span>
          <span>유효슈팅 {getDetailNumber(participant, 'shoot', 'effectiveShootTotal') ?? '-'}</span>
          {divisionName && <span className="match-division">경기 당시 {divisionName}</span>}
        </div>
      </div>
      <span className="match-arrow" aria-hidden="true">→</span>
    </>
  )

  if (!matchId) return <article className="match-card">{content}</article>
  return <Link className="match-card" to={`/match/${encodeURIComponent(matchId)}?ouid=${encodeURIComponent(ouid)}`} aria-label="경기 상세 분석 보기">{content}</Link>
}
