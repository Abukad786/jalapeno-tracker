// Calendar helpers. All "dates" are local calendar days in Africa/Johannesburg,
// stored as 'YYYY-MM-DD' strings. Day arithmetic happens on UTC midnights, so
// it never drifts with the host machine's own timezone.

export const TZ = 'Africa/Johannesburg';

const DAY = 86_400_000;

function parse(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

function fmt(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

export function addDays(iso: string, n: number): string {
  return fmt(parse(iso) + n * DAY);
}

/** Whole days from a to b (b - a). */
export function diffDays(a: string, b: string): number {
  return Math.round((parse(b) - parse(a)) / DAY);
}

export function maxDate(a: string, b: string): string {
  return a > b ? a : b;
}

type Parts = { year: number; month: number; day: number; hour: number; minute: number; second: number };

const partFormatters = new Map<string, Intl.DateTimeFormat>();
function zoneParts(ms: number, tz: string): Parts {
  let f = partFormatters.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: tz, hourCycle: 'h23',
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit',
    });
    partFormatters.set(tz, f);
  }
  const out: Record<string, number> = {};
  for (const p of f.formatToParts(new Date(ms))) {
    if (p.type !== 'literal') out[p.type] = Number(p.value);
  }
  return out as unknown as Parts;
}

/** The local calendar day of an instant. */
export function localDate(at: Date | number = Date.now(), tz = TZ): string {
  const p = zoneParts(+at, tz);
  return `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`;
}

/** The local wall-clock time 'HH:MM' of an instant. */
export function localTime(at: Date | number = Date.now(), tz = TZ): string {
  const p = zoneParts(+at, tz);
  return `${String(p.hour).padStart(2, '0')}:${String(p.minute).padStart(2, '0')}`;
}

function offsetMs(ms: number, tz: string): number {
  const p = zoneParts(ms, tz);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return asUtc - Math.floor(ms / 1000) * 1000;
}

/** The instant (epoch ms) of a local date + 'HH:MM' in the zone. */
export function zonedInstant(iso: string, hhmm: string, tz = TZ): number {
  const [h, m] = hhmm.split(':').map(Number);
  const guess = parse(iso) + (h * 60 + m) * 60_000;
  let t = guess - offsetMs(guess, tz);
  t = guess - offsetMs(t, tz); // second pass settles DST edges (none in SAST, but safe)
  return t;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** '13 Dec' or '13 Dec 2026' */
export function shortDate(iso: string, withYear = false): string {
  const [y, m, d] = iso.split('-').map(Number);
  return `${d} ${MONTHS[m - 1]}${withYear ? ` ${y}` : ''}`;
}

/** 'Sun 13 Dec' */
export function dayLabel(iso: string): string {
  return `${WEEKDAYS[new Date(parse(iso)).getUTCDay()]} ${shortDate(iso)}`;
}

/** '31 Dec – 2 Jan' or '10 Jan' */
export function windowLabel(start: string, end: string): string {
  if (start === end) return shortDate(start);
  return `${shortDate(start)} – ${shortDate(end)}`;
}

export function inDays(n: number): string {
  if (n === 0) return 'today';
  if (n === 1) return 'tomorrow';
  if (n === -1) return 'yesterday';
  return n > 0 ? `in ${n} days` : `${-n} days ago`;
}
