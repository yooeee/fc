export type JsonObject = Record<string, unknown>

export type SearchResponse = {
  ouid?: string
}

export type PlayerSummary = {
  ouid: string
  basic?: JsonObject
  maxDivision?: unknown
}

export type MatchType = {
  matchtype?: number
  matchType?: number
  desc?: string
  name?: string
  [key: string]: unknown
}

export type PlayerMeta = {
  id: number
  name: string
  [key: string]: unknown
}

export type PositionMeta = {
  spposition?: number
  desc?: string
  [key: string]: unknown
}

export type SeasonMeta = {
  seasonId?: number
  className?: string
  seasonImg?: string
  [key: string]: unknown
}

export type DivisionMeta = {
  divisionId?: number
  divisionName?: string
  [key: string]: unknown
}

export type RankerStat = {
  spid?: number
  spId?: number
  spPosition?: number
  status?: JsonObject
  createDate?: string
  name?: string
  [key: string]: unknown
}

export type MatchDetail = JsonObject
