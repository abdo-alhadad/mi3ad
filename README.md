# ميعاد · Mi3ad — clinic appointment booking

A one-page booking app for a small clinic. It shows the day's appointment slots, you pick a free
one, enter a name and a phone number, and the booking is written to a database on the server.
Reload the page and the slot is still taken by the same person.

- Live app: https://mi3ad.maracana-coffee.workers.dev/
- Demo video: [demo.mp4](demo.mp4)
- Screenshot: [screenshot.png](screenshot.png)
- - Deployed from `main` by Cloudflare Workers Builds.

## What it does

- Lists the 14 daily slots (09:00 to 12:30, 17:00 to 19:30) with the booked ones marked and the
  name of whoever booked them.
- Booking form with name, phone and a chosen slot. The same slot cannot be booked twice: the
  database has a unique constraint on `(day, slot)` and the API answers `409` for a taken slot.
- Cancel a booking, and a "latest bookings" panel that reads straight from the server.
- Day picker, so you can move between days and see each day's own bookings.
- Arabic right-to-left interface.

## How it is built

- **One Cloudflare Worker module** (`worker.js`) serves both the JSON API and the HTML page.
  No build step, no bundler, no framework CLI.
- **React 18 + htm** are loaded from `esm.sh` inside the page, so the UI is a few components in
  one file instead of a whole toolchain.
- **Cloudflare D1** (SQLite) stores the appointments. One table, one index.

```
appointments
  id         integer primary key
  day        text     -- YYYY-MM-DD
  slot       text     -- HH:MM
  name       text
  phone      text
  created_at text     -- default datetime('now')
  unique (day, slot)
```

## API

| Method | Path | What it does |
| --- | --- | --- |
| `GET` | `/api/day?date=YYYY-MM-DD` | Every slot for that day plus the booking on it |
| `GET` | `/api/recent` | Last 6 bookings and the total count |
| `POST` | `/api/appointments` | Book a slot: `{ date, slot, name, phone }` |
| `DELETE` | `/api/appointments/:id` | Cancel a booking |

## Run it locally

```bash
npm install
npx wrangler d1 execute mi3ad --local --file=schema.sql
npx wrangler dev
```

`wrangler dev` runs the Worker and a local D1 database on `http://localhost:8787`.

## Deploy it

```bash
npx wrangler d1 create mi3ad          # put the returned id in wrangler.toml
npx wrangler d1 execute mi3ad --remote --file=schema.sql
npx wrangler deploy
```

The Worker is also connected to this repository, so a push to `main` deploys the new version
through Cloudflare's build pipeline.

## Notes

- Personal side project, built to try out D1 and Workers as a full back end without a server to
  manage. No client or company work is involved.
