# Krikbuzz Live Architecture

## Components
- **React/Vite frontend**: existing match-centre design and responsive panels.
- **Node HTTP API**: auth, match read, chat, predictions, leaderboard, Ask Match and admin actions.
- **WebSocket gateway**: `/ws?matchId=demo&since=N`; emits persisted sequence replay on connection, then new events.
- **Persistent store**: local JSON file for self-contained challenge demo; production should replace with transactional SQL storage.
- **Demo simulator**: emits at least one delivery every 3 seconds while match status is live.

## Delivery and reconnect
Each ball receives a monotonically increasing `seq`, is persisted before broadcast, and is broadcast as `{type:'ball',data}`. Client reconnects with its last handled sequence; the gateway sends all persisted balls with `seq > since` as a replay packet before live events. Clients should deduplicate by sequence.

## Scoring
Score derives from all persisted deliveries. Wides and no-balls do not increment legal-ball count. Runs include batter runs and extras; wickets are tracked separately. Prediction entries are unique per fan, match, innings and over. After the over closes, predictions are awarded 3 points for the exact bucket and 1 for a near bucket, otherwise 0. The leaderboard aggregates persisted points.

## Auth and moderation
Register/login issue HMAC-signed bearer tokens with expiration. Admin role is assigned only to the configured `ADMIN_EMAIL`; admin simulator and match-status routes enforce it. Chat is authenticated, capped at 280 characters, rate-limited per user and checked by a basic moderation rule. Replace the demo rule with a dedicated moderation provider before public launch.

## Grounded Q&A
Ask Match calculates answers directly from stored deliveries and only supports facts the dataset can answer. Unsupported questions return a fixed no-data response rather than allowing invented match statistics.

## Scale to 100,000 fans
The single-process JSON demo is not designed for that load. Use horizontally scaled stateless API/WebSocket nodes, shared durable DB, Redis/managed pub-sub fan-out, connection-aware load balancing, backpressure, CDN for static UI, monitoring, and load tests. Replay should be queried by indexed matchId+seq and paged/capped to prevent unbounded reconnect payloads.
