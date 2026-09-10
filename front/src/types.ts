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

export type MatchDetail = JsonObject
