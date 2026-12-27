// Auto-generated from your database schema — do not edit by hand.
// Regenerates automatically whenever a table is created or altered.

export type BallsRow = {
  id: string
  matchId: string
  seq: number | string
  innings: number | string
  overNumber: number | string
  ballNumber: number | string
  batter: string
  bowler: string
  runs: number | string
  extras: number | string
  wicket: boolean
  commentary: string
  createdAt: string
}

export type ChatMessagesRow = {
  id: string
  userId: string
  matchId: string
  userName: string
  text: string
  createdAt: string
}

export type MatchesRow = {
  id: string
  title: string
  status: string
  teamA: string
  teamB: string
  venue: string
  innings: number | string
  createdAt: string
}

export type PredictionsRow = {
  id: string
  userId: string
  matchId: string
  innings: number | string
  overNumber: number | string
  bucket: string
  points: number | string
  createdAt: string
}
