# DARKGAMES v0.1

Telegram Mini App starter with a dark responsive interface, Express API and PostgreSQL persistence.

## Included in this build
- Telegram WebApp initData HMAC validation (24-hour freshness window).
- Player profile, level/EXP (levels 1–100), DarkToken wallet.
- Five playable mini-game entry points and match history.
- Global leaderboard, basic statistics, achievements (including hidden achievements), notifications.
- Daily reward claim, profile customization, restricted admin stats endpoint.
- PostgreSQL schema initialized automatically.
- Render Blueprint configuration.

## Important implementation limits
This is a functional v0.1 foundation, not a finished competitive game platform:
- Mini-game result submission is score-bounded but gameplay is client-side. Do not treat ratings as cheat-proof or use for prizes. A production competitive version needs server-authoritative game simulation and anti-cheat telemetry.
- Weekly/friends leaderboards, seasons, friend invites/duels, cosmetic shop purchases, advanced admin moderation, and fully designed unique game mechanics are not implemented in this build.
- Some mini-games are lightweight playable prototypes; expand them before public launch.
- Admin endpoint currently exposes aggregate counts only. Set `ADMIN_TELEGRAM_IDS` to comma-separated Telegram numeric IDs.

## Run locally
Requires Node.js 20+ and PostgreSQL.

```bash
npm install
```

Create a PostgreSQL database and set environment variables:
- `DATABASE_URL` — PostgreSQL connection string
- `TELEGRAM_BOT_TOKEN` — token from BotFather
- `ADMIN_TELEGRAM_IDS` — comma-separated admin Telegram IDs
- `NODE_ENV=development`

Then:
```bash
npm start
```
Open `http://localhost:10000`. Local development uses a fixed test account only when `NODE_ENV` is not production and header `X-Dev-User: 1` is present (the bundled UI sets it on localhost).

## Deploy to Render
1. Push this folder to a new GitHub repository.
2. In Render choose **New → Blueprint**, connect the repository and apply `render.yaml`.
3. Render creates the web service and a PostgreSQL database. If you already have a Render database, remove the `databases` section from `render.yaml` and set `DATABASE_URL` manually to the existing database's **Internal Database URL**. Do not overwrite or delete data in an existing database; preferably create a separate database for DARKGAMES.
4. In the web service Environment set `TELEGRAM_BOT_TOKEN` and `ADMIN_TELEGRAM_IDS`. Never put secrets in source code or commit `.env`.
5. Deploy and open `/api/health`; it should return `{"ok":true,...}`.
6. In BotFather configure the Mini App URL to the deployed HTTPS address.

## Security notes
- Never share bot tokens or database credentials in chat.
- Use HTTPS in production.
- Back up PostgreSQL before schema changes.
- Rotate any secret that was accidentally committed.
