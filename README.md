# 🌶️ Jalapeño Tracker

A phone-first web app (installable PWA) for growing two jalapeño plants from seed to harvest.
No server: everything (check-ins, photos, milestones) is stored on the phone in IndexedDB.
Photos are marked by Claude (`claude-sonnet-5-5`, vision), called straight from the phone with
your own Anthropic API key. All dates and times use **Africa/Johannesburg**.

- **Today**: the day number, each plant's stage (actual vs what the pack card expects), today's tasks
  as tick boxes (missed ones stay until ticked), and the next milestone with a countdown.
- **Check-in** (the red ＋): plant, watered, soil, sprouted, height, leaves, flowers, chillies,
  issue chips, note, photo. Saved on the phone first; works offline. Logging "sprouted", 4+ leaves,
  flowers or chillies offers to mark the matching milestone done.
- **Timeline**: expected window vs actual date, status (upcoming / due / done / late), photo thumbnail.
  Tap a milestone to mark it done, change its window or add a note.
- **Gallery**: photos per plant by date, compare two side by side, swipe/scrub time-lapse.
- **Feedback**: photo assessments with a score ring, verdict, 2–3 tips and one-tap milestone suggestions.
- **Settings**: API key, notifications and reminder times, plant details, new sowing (uses a spare
  block and builds its own milestones), JSON backup/restore, theme.

The garden is preloaded: Plant A (large black pot) and Plant B (small grey pot, repot by week 6–8),
both sown 13 Dec 2026 (Day 0, with a Day 0 check-in each), 3 spare blocks, and the milestone plan
from the pack card (sprout 31 Dec–2 Jan … picking to ~30 May, frost watch from 20 May 2027).

## Hosting

The app is a folder of static files. It needs an `https://` address so Android can install it.
Every push to `main` builds it and publishes it with **GitHub Pages**
(`.github/workflows/pages.yml`) at:

`https://abukad786.github.io/jalapeno-tracker/`

GitHub Pages on a **private** repository needs a paid GitHub plan (Pro). On a free plan, either make
the repository public (it holds only code: your data, photos and API key never leave the phone), or
put the `dist/` folder from `npm run build` on any static host.

One-time setup: GitHub → the repository → **Settings → Pages → Source: GitHub Actions**.

## Install on Android

1. On the phone, open the app's address in **Chrome**.
2. Tap **⋮ → Add to home screen → Install**.
3. Open **Jalapeños** from the home screen → ⚙️ **Settings**:
   - Paste your **Anthropic API key** (console.anthropic.com → API keys) and tap **Check key**.
   - Tick **Pop-up notifications**, allow them, and tap **Send test notification**.
4. Set Chrome's battery use to **Unrestricted** (Android Settings → Apps → Chrome → Battery) so
   background reminders aren't held back. OPPO and Xiaomi phones are strict about this.

The app works offline once installed. Photos taken offline are marked automatically when you are
back online (or tap **Assess** on the Feedback screen).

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

Everything due is always listed on **Today** until you tick it (a check-in ticks the matching
water / photo / check-in tasks for you). With no server, pop-up notifications come from the phone:

- **While the app is open**, due reminders pop up on time (checked every minute).
- **While it is closed**, Android's periodic background sync wakes the installed app now and then
  and shows anything that came due. Chrome decides how often: about hourly at best, less if the app
  is rarely opened. So a 17:30 reminder may arrive later than 17:30. Opening the app catches up.

## Privacy

- Data and photos stay on the phone. Export a JSON backup now and then (Settings → Backup; it
  includes the photos, not the API key).
- The API key is stored only on the phone and sent only to `api.anthropic.com`. Because the phone
  calls the API directly, anyone holding your unlocked phone could read the key. It's your own key
  on your own phone, which is fine for a personal app; don't hand out a copy with the key in it.
- A photo is sent to Anthropic only when it is assessed. If Sonnet 5.5 declines a photo for policy
  reasons, the API retries it on a fallback model in the same call (`fallbacks: "default"`).
  Each assessment costs roughly a cent or two.

## Develop

```bash
npm ci
npm run dev        # http://localhost:5173
npm test           # unit tests: dates, milestone engine, reminders
npm run build      # static site in dist/
```

`npm run icons` re-renders the PNG icons from `public/favicon.svg` (needs Playwright).

```
src/shared/         date + milestone + reminder engine (pure TS)
  dates.ts          Johannesburg calendar maths
  card.ts           pack card rules and day offsets
  milestones.ts     milestone sets, status, stages
  reminders.ts      tasks per day, Today list, due window, notification grouping
  seed.ts           the 13 Dec 2026 garden
src/screens/        Today, Checkin, Timeline, Gallery, Feedback, Settings
src/db.ts           Dexie (IndexedDB) schema + first-run seed
src/actions.ts      saving, milestones, assessments, backup
src/assess.ts       the Claude call (structured JSON output)
src/reminderRun.ts  shows due reminders (used by the page and the service worker)
src/sw.ts           service worker: offline cache, background reminders, notification tap → right screen
test/               Vitest
```
