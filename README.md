# 🌶️ Jalapeño Tracker

A phone-first web app (installable PWA) for growing two jalapeño plants from seed to harvest.
Data and photos stay on the phone (IndexedDB). A small Cloudflare Worker does two things:
marks photos with Claude (`claude-sonnet-5-5`, vision) and sends Web Push reminders from a
cron job that runs every 15 minutes. All dates and times use **Africa/Johannesburg**.

- **Today**: the day number, each plant's stage (actual vs what the pack card expects), today's tasks
  as tick boxes (missed ones stay until ticked), and the next milestone with a countdown.
- **Check-in** (the red ＋): plant, watered, soil, sprouted, height, leaves, flowers, chillies,
  issue chips, note, photo. Saved on the phone first; works offline. Logging "sprouted", 4+ leaves,
  flowers or chillies offers to mark the matching milestone done.
- **Timeline**: expected window vs actual date, status (upcoming / due / done / late), photo thumbnail.
  Tap a milestone to mark it done, change its window or add a note.
- **Gallery**: photos per plant by date, compare two side by side, swipe/scrub time-lapse.
- **Feedback**: AI assessments with a score ring, verdict, 2–3 tips and one-tap milestone suggestions.
- **Settings**: server URL and passcode, notifications and reminder times, plant details,
  new sowing (uses a spare block and builds its own milestones), JSON backup/restore, theme.

The garden is preloaded: Plant A (large black pot) and Plant B (small grey pot, repot by week 6–8),
both sown 13 Dec 2026 (Day 0, with a Day 0 check-in each), 3 spare blocks, and the milestone plan
from the pack card (sprout 31 Dec–2 Jan … picking to ~30 May, frost watch from 20 May 2027).

## Deploy (about 15 minutes, once)

You need Node 22+ and a free Cloudflare account. Run everything from this folder (`jalapeno/`).

```bash
npm ci
npx wrangler login                      # opens a browser to sign in to Cloudflare
```

**1. Create the KV store** (holds your push subscription and reminder schedule):

```bash
npx wrangler kv namespace create KV
```

Copy the `id` it prints into `worker/wrangler.toml`, replacing `REPLACE_WITH_KV_NAMESPACE_ID`.

**2. Pick the web app's name.** The default is `jalapeno-tracker`, giving
`https://jalapeno-tracker.pages.dev`. Create the Pages project:

```bash
npx wrangler pages project create jalapeno-tracker --production-branch main
```

If that name is taken, use another one, and change it in three places: `ALLOWED_ORIGINS` and
`VAPID_SUBJECT` in `worker/wrangler.toml`, and `--project-name` in `package.json` (`deploy:web`).

**3. Deploy the Worker:**

```bash
npm run deploy:api
```

Note the URL it prints, e.g. `https://jalapeno-api.<your-subdomain>.workers.dev`.

**4. Set the Worker's secrets.** Each command asks you to paste a value (it is never stored in the code):

```bash
npm run vapid                          # prints a fresh VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY
npx wrangler secret put VAPID_PUBLIC_KEY  -c worker/wrangler.toml
npx wrangler secret put VAPID_PRIVATE_KEY -c worker/wrangler.toml
npx wrangler secret put ANTHROPIC_API_KEY -c worker/wrangler.toml   # from console.anthropic.com → API keys
npx wrangler secret put PASSCODE          -c worker/wrangler.toml   # any phrase; you type it once in the app
```

Check it: `curl https://jalapeno-api.<your-subdomain>.workers.dev/api/health` → `{"ok":true}`.

**5. Build and deploy the web app**, pointing it at your Worker:

```bash
echo "VITE_API_BASE=https://jalapeno-api.<your-subdomain>.workers.dev" > .env.production.local
npm run deploy:web
```

## Install on Android

1. On the phone, open `https://jalapeno-tracker.pages.dev` in **Chrome**.
2. Tap **⋮ → Add to home screen → Install** (or accept the "Install app" banner).
3. Open **Jalapeños** from the home screen → ⚙️ **Settings**:
   - Type your **passcode**, tap **Test connection** (the server URL is already filled in).
   - Tap **Turn on notifications** and allow them.
   - Tap **Send test notification**. It should arrive within a few seconds; tapping it opens Today.
4. If reminders arrive late, set Chrome's battery use to **Unrestricted**
   (Android Settings → Apps → Chrome → Battery). Some phones (OPPO, Xiaomi…) are strict about this.

The app works offline once installed. Check-ins and photos save on the phone; photos are sent
for marking automatically when you're back online (or tap **Assess** on the Feedback screen).

## Reminders

| Reminder | When (default, editable in Settings) |
|---|---|
| Daily check-in | 07:30 |
| Water | daily 17:30 until Sprout is marked done for that plant |
| Check soil | every 3 days after sprouting, 17:30 |
| "Last watered N days ago" | 07:30 when the last logged watering is more than 5 days old |
| Photo | 12:00 every 3 days before sprouting, weekly after, and on every milestone day |
| Fertiliser | 08:00 at planting, then every 14 days from the day you mark First flower buds |
| Milestone heads-up / late | 08:00, 2 days before a window opens / the day after it closes |
| Jobs | Repot Plant B (27 Jan), sow next block (7 Feb), frost watch (20 May) |

Tasks at the same time are grouped into one notification. A check-in ticks the matching tasks
(water, photo, check-in) automatically. If push is off, the app shows reminders while it is open,
and everything is always listed on Today.

## Security and privacy

- Every API call needs the passcode (`X-Passcode` header). 10 wrong tries from one IP locks it
  for 15 minutes. CORS only allows your Pages site (`ALLOWED_ORIGINS`).
- The Anthropic key and VAPID private key are Worker secrets; the app never sees them.
- The Worker stores only your push subscription and a reminder snapshot (plants, milestones,
  the last 60 days of check-in flags, ticked task ids) in KV. Photos are sent to Anthropic only
  when assessed, and are not stored on the server.
- Export a JSON backup now and then (Settings → Backup). It includes the photos.

## Develop

```bash
npm run dev            # app on http://localhost:5173
npm test               # unit tests: dates, milestone engine, reminders, push crypto
npm run typecheck
npx wrangler dev -c worker/wrangler.toml   # Worker on :8787; put secrets in worker/.dev.vars
```

`worker/.dev.vars` (git-ignored) takes the same names as the secrets, one `NAME=value` per line.
To try the app against a local Worker, set `VITE_API_BASE=http://localhost:8787` in `.env.local`.
`npm run icons` re-renders the PNG icons from `public/favicon.svg` (needs Playwright).

### Layout

```
src/shared/      date + milestone + reminder engine (pure TS, used by app AND Worker)
  dates.ts       Johannesburg calendar maths
  card.ts        pack card rules and day offsets
  milestones.ts  milestone sets, status, stages
  reminders.ts   tasks per day, Today list, cron window, push grouping
  seed.ts        the 13 Dec 2026 garden
src/screens/     Today, Checkin, Timeline, Gallery, Feedback, Settings
src/db.ts        Dexie (IndexedDB) schema + first-run seed
src/actions.ts   saving, milestones, assessments, sync to Worker, backup
src/sw.ts        service worker: offline cache, push, notification tap → right screen
worker/src/      Cloudflare Worker: /api/assess, push (VAPID + aes128gcm), cron
test/            Vitest
```

### API (all need `X-Passcode`, except health)

| Method & path | What it does |
|---|---|
| `GET /api/health` | liveness |
| `GET /api/ping` | checks the passcode, returns the number of push devices |
| `POST /api/assess` | `{ image: base64 JPEG, context }` → structured assessment JSON |
| `GET /api/push/key` | VAPID public key |
| `POST /api/push/subscribe` | saves this phone's push subscription |
| `POST /api/push/test` | sends a test notification |
| `PUT /api/state` | saves the reminder snapshot used by the cron job |
| `POST /api/reminders/run` | runs the cron check now (for debugging) |

Assessments cost roughly a cent or two each (one ~1600 px photo plus context on Sonnet 5.5).
The Worker asks for server-side fallback (`fallbacks: "default"`), so if Sonnet 5.5 declines a
photo for policy reasons, the API retries it on a fallback model inside the same call.
