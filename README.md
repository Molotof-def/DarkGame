# DARKGAMES v0.4

Telegram Mini App game hub: five skill games, DarkToken economy, EXP / levels 1–100, competitive rating with seven ranks, leaderboards, missions, reward calendar, achievements, cosmetics and an admin dashboard.
Stack: Node.js 20+, Express, PostgreSQL, vanilla ES-module front end (no build step). The UI is in Russian. Русская версия: [README.ru.md](README.ru.md).

## What's new in v0.4
- **Bot greeting:** `/start` greets the player (new: welcome text; returning: level, rank, rating, DT) with a **Play** button that opens the Mini App. `/help`, `/play`, a menu button and command list are registered automatically. Invite links `t.me/<bot>?start=f_CODE` add friends. It runs on a webhook inside the same server — no extra process.
- **Pause in every game:** ⏸ button, `Esc`, or leaving the app pauses; the time on pause is measured by the server (capped at 5 minutes), so it neither costs nor earns time bonuses.
- **Settings:** sound + volume (synthesized effects), vibration, effects (confetti / screen shake / animations), graphics quality, gameplay hints. Opened from the gear in the top bar or from the pause menu; stored on the device.
- **New game:** ORBIT STRIKE — a gravitational slingshot. Planets and anti-matter bend your shot; stars give bonuses. Physics is IEEE-exact and shared byte-for-byte with the server, which replays every shot.
- **More cosmetics:** 84 items (23 frames, 24 backgrounds, 37 titles).
- **Bug fixes:** pause-safe timers in all games, Reactor Core pause, friend share now sends a real bot invite link, referral links also work via `?ref=`.

## What's new in v0.3
- **Fix:** finishing a match returned "server error" on PostgreSQL (one SQL parameter was used with two different column types). All queries re-audited; queries inside a transaction now run sequentially.
- **Fix:** avatar rendering rebuilt (the ring is a masked pseudo-element, the photo never rotates or distorts; works with and without Telegram photo).
- **4 new games:** PULSE ECHO (rhythm), PHASE LOCK (hot/cold lock-picking, fully server-side), VOID DRIFT (inertial dodging), CHAIN BLAST (chain-reaction puzzle verified against the optimal solution). 9 games in total.
- **Cosmetics:** 58 items (was 22): 16 frames, 20 backgrounds, 22 titles.
- **54 achievements** (11 secret), more daily missions.
- **Animations:** 3-2-1 countdown, confetti, button ripples, 3-D card tilt, animated rings/backgrounds, screen shake and particles in games, page transitions.
- `DEBUG_ERRORS=1` makes the API include the real error code in 500 responses (temporary diagnostics only).
- Migration `003_v03.sql` adds indexes only; upgrading from v0.2 needs no data changes.

## Upgrading from v0.1
Nothing is dropped or rewritten. On start the server applies the SQL files in `migrations/` once each:
`001_baseline_v01.sql` is the v0.1 schema (`IF NOT EXISTS`), `002_v02_core.sql` adds columns and tables. v0.1 players keep level, EXP, rating, DarkToken, matches, achievements and daily claims. Old match rows for the v0.1 games stay visible in history under their original names. **Back up the database before the first v0.2 deploy.**

## Features
- Games: NEON RUNNER, CIPHER ZERO, RIFT NAVIGATOR, REACTOR CORE, SIGNAL WEAVER, PULSE ECHO, PHASE LOCK, VOID DRIFT, CHAIN BLAST, ORBIT STRIKE, each with controls, scoring, game-over screen and saved records.
- Progression: DarkToken, EXP, levels 1–100 (same curve as v0.1), rating, ranks IRON → SILVER → GOLD → PLATINUM → DIAMOND → MASTER → GRANDMASTER.
- Leaderboards: global, weekly (Monday–Sunday UTC), friends; every board can be filtered by game (best score). Friends are added by friend code / `@username` or an invite link `startapp=f_CODE`.
- Profile: Telegram avatar, username, level, rating, statistics, avatar frames, profile backgrounds, titles and badges (from achievements). Cosmetics unlock by level / rank / achievement or are bought with DarkToken.
- 57 achievements (12 secret), match history, notification center, 3 daily + 5 weekly missions, 7-day reward calendar with streaks, admin dashboard.

## How rewards are protected
The client never submits EXP, tokens or rating. A match is a server-issued session (`POST /api/games/start`); the only thing the client sends is raw play data, and the server computes the score and rewards.
| Game | Verification |
|---|---|
| CIPHER ZERO | Fully server-side. The secret code never leaves the server; each guess is evaluated by the server. |
| RIFT NAVIGATOR | Server generates the mazes and replays the submitted path (walls, exit, minimum time). |
| SIGNAL WEAVER | Server generates the puzzles and re-evaluates the submitted tile rotations; move count must be ≥ the rotations needed. |
| REACTOR CORE | Server generates rounds and recomputes accuracy from the reported tap times; total time must match the session clock. |
| PULSE ECHO | Server generates the beat map and re-judges every tap by timestamp; stray taps cost points. |
| ORBIT STRIKE | Server generates solvable levels and replays each integer launch vector with the same IEEE-exact physics as the browser. |
| PHASE LOCK | Fully server-side. Secret angles never leave the server; each probe and lock-in is a server call. |
| CHAIN BLAST | Server generates the nodes, recomputes the chain and compares with the brute-forced optimum. |
| NEON RUNNER / VOID DRIFT | Client simulation. The server enforces physical caps (distance/s, coins/s, combo bounds, duration vs. session time) and recomputes the score. |

Other protections: HMAC verification of Telegram `initData` (24 h freshness), a session can be rewarded exactly once (row lock + `status` check + unique index on `matches.session_id`), starting a new match voids the previous one, leaving a match pays nothing, daily token cap from matches (400), idempotent daily/mission claims, IP and per-player rate limits, Helmet with CSP, admin API only for `ADMIN_TELEGRAM_IDS` with an audit log.
**Limitation:** client-simulated games (NEON RUNNER, VOID DRIFT) and tap timing (REACTOR CORE, PULSE ECHO) can only be bounded, not proven, by a server. A modified client that plays perfectly can still earn a legitimate-looking score. Do not attach real-money prizes to these without server-authoritative simulation.

## Local run
```bash
npm install
cp .env.example .env     # edit values, then export them (or use your shell's dotenv)
createdb darkgames
npm start                # migrations run automatically
```
Open `http://localhost:10000`. Outside Telegram the app only works when `NODE_ENV` is not `production` **and** `ALLOW_DEV_AUTH=1`; use `?dev=2` to act as another test player.

### Tests
```bash
npm test                 # game rules, validation, progression, auth (no database needed)
npm run smoke            # needs a running server + PostgreSQL (see header of scripts/smoke.js)
```
`scripts/ui-test/` contains a headless-browser test that plays all nine games against a database-less mock API (`PLAYWRIGHT_MODULE=… node scripts/ui-test/run.js`).

## Deploy to Render
1. Push this folder to a GitHub repository.
2. Render → **New → Blueprint**, pick the repo; `render.yaml` creates the web service and a PostgreSQL database.
   Using an existing database instead? Remove the `databases:` block and set `DATABASE_URL` to its **Internal Database URL** (back it up first).
3. In the web service Environment set `TELEGRAM_BOT_TOKEN` and `ADMIN_TELEGRAM_IDS` (comma-separated numeric Telegram IDs).
4. Deploy and open `/api/health` → `{"ok":true,"db":"up",...}`.
5. The bot registers its own webhook, commands and menu button on start (needs `TELEGRAM_BOT_TOKEN`; the URL comes from Render automatically). In BotFather you only need `/newapp` (or `/setmenubutton`) with the same HTTPS URL. Send `/start` to the bot to check the greeting.
6. Optional: run `npm run smoke` against the deployed URL only on a staging copy (it needs `ALLOW_DEV_AUTH=1`, never enable that in production).

## Environment variables
| Name | Required | Purpose |
|---|---|---|
| `DATABASE_URL` | yes | PostgreSQL connection string |
| `TELEGRAM_BOT_TOKEN` | yes | Validates Telegram `initData` |
| `ADMIN_TELEGRAM_IDS` | for admin | Comma-separated Telegram IDs allowed to use `/api/admin/*` |
| `NODE_ENV` | yes | `production` on Render |
| `PORT` | no | Provided by Render |
| `ALLOW_DEV_AUTH` | dev only | `1` enables the local test-player header when not in production |
| `PUBLIC_URL` | for the bot | Public HTTPS URL of the service. On Render `RENDER_EXTERNAL_URL` is used automatically. |
| `BOT_USERNAME` | no | Bot username without `@` (otherwise taken from Telegram `getMe`); used for invite links |
| `DISABLE_BOT` | no | `1` skips webhook/menu registration |
| `DEBUG_ERRORS` | no | `1` adds the internal error code to 500 responses (diagnostics only) |
| `RATE_LIMIT_IP`, `RATE_LIMIT_USER`, `PG_POOL_MAX`, `PGSSL` | no | Tuning |

## Project layout
```
server/    index.js (boot + migrations), app.js (middleware), auth.js, db.js, routes/, lib/ (rules, rewards, missions, achievements, catalog)
migrations/  plain SQL, applied once, in order
public/    index.html, css/app.css, js/ (views, games, api, ui)
scripts/   migrate.js, smoke.js, ui-test/
test/      node:test unit tests
```
Adding a migration: create `migrations/003_name.sql`; it runs once on the next start (or `npm run migrate`).

## Fonts
Manrope and DM Mono load from Google Fonts (allowed in the CSP). To self-host, download the files into `public/fonts/` and replace the stylesheet link in `index.html`.
