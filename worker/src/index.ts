import Anthropic from '@anthropic-ai/sdk';
import { assess, type AssessInput } from './assess';
import { sendPush, type PushSubscriptionJSON, type Vapid } from './webpush';
import { groupForPush, tasksDueBetween } from '../../src/shared/reminders';
import type { EngineState } from '../../src/shared/types';

export interface Env {
  KV: KVNamespace;
  ANTHROPIC_API_KEY: string;
  PASSCODE: string;
  VAPID_PUBLIC_KEY: string;
  VAPID_PRIVATE_KEY: string;
  VAPID_SUBJECT: string;
  ANTHROPIC_BASE_URL?: string; // optional, only for local testing against a mock
  ALLOWED_ORIGINS?: string; // comma-separated; empty = any origin (the passcode still guards everything)
}

const CRON_WINDOW_MS = 20 * 60_000; // cron runs every 15 min; overlap a little, dedupe by task id
const MAX_IMAGE_B64 = 8_000_000;

function cors(req: Request, env: Env): Record<string, string> {
  const origin = req.headers.get('Origin') ?? '';
  const allowed = (env.ALLOWED_ORIGINS ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  const ok = !allowed.length || allowed.includes(origin) || origin.startsWith('http://localhost');
  return {
    'Access-Control-Allow-Origin': ok ? origin || '*' : allowed[0],
    'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-Passcode',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

function json(data: unknown, status: number, headers: Record<string, string>): Response {
  return new Response(JSON.stringify(data), { status, headers: { ...headers, 'Content-Type': 'application/json' } });
}

async function safeEqual(a: string, b: string): Promise<boolean> {
  const enc = new TextEncoder();
  const [ha, hb] = await Promise.all([
    crypto.subtle.digest('SHA-256', enc.encode(a)),
    crypto.subtle.digest('SHA-256', enc.encode(b)),
  ]);
  const x = new Uint8Array(ha), y = new Uint8Array(hb);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0 && a.length > 0;
}

/** Passcode check with a small lockout: 10 wrong tries per IP per 15 minutes. */
async function checkPasscode(req: Request, env: Env): Promise<'ok' | 'bad' | 'locked'> {
  const ip = req.headers.get('CF-Connecting-IP') ?? 'unknown';
  const failKey = `fail:${ip}`;
  const fails = Number((await env.KV.get(failKey)) ?? 0);
  if (fails >= 10) return 'locked';
  if (env.PASSCODE && (await safeEqual(req.headers.get('X-Passcode') ?? '', env.PASSCODE))) return 'ok';
  await env.KV.put(failKey, String(fails + 1), { expirationTtl: 900 });
  return 'bad';
}

function vapid(env: Env): Vapid {
  return { publicKey: env.VAPID_PUBLIC_KEY, privateKey: env.VAPID_PRIVATE_KEY, subject: env.VAPID_SUBJECT };
}

async function getSubs(env: Env): Promise<PushSubscriptionJSON[]> {
  return (await env.KV.get<PushSubscriptionJSON[]>('subs', 'json')) ?? [];
}

async function pushToAll(env: Env, msg: unknown): Promise<{ sent: number; failed: number }> {
  const subs = await getSubs(env);
  let sent = 0, failed = 0;
  const keep: PushSubscriptionJSON[] = [];
  for (const s of subs) {
    try {
      const r = await sendPush(s, msg, vapid(env));
      if (r.ok) sent++; else failed++;
      if (!r.gone) keep.push(s);
    } catch {
      failed++;
      keep.push(s);
    }
  }
  if (keep.length !== subs.length) await env.KV.put('subs', JSON.stringify(keep));
  return { sent, failed };
}

async function runReminders(env: Env, now = Date.now()): Promise<number> {
  const state = await env.KV.get<EngineState>('state', 'json');
  if (!state) return 0;
  const due = tasksDueBetween(state, now - CRON_WINDOW_MS, now);
  let n = 0;
  for (const msg of groupForPush(due)) {
    const fresh = [];
    for (const id of msg.ids) if (!(await env.KV.get(`sent:${id}`))) fresh.push(id);
    if (!fresh.length) continue;
    await pushToAll(env, { title: msg.title, body: msg.body, url: msg.url, tag: msg.tag });
    for (const id of fresh) await env.KV.put(`sent:${id}`, '1', { expirationTtl: 3 * 86400 });
    n++;
  }
  return n;
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    const h = cors(req, env);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: h });
    if (!url.pathname.startsWith('/api/')) return json({ error: 'Not found' }, 404, h);

    if (url.pathname === '/api/health') return json({ ok: true }, 200, h);

    const auth = await checkPasscode(req, env);
    if (auth === 'locked') return json({ error: 'Too many wrong passcodes. Wait 15 minutes.' }, 429, h);
    if (auth === 'bad') return json({ error: 'Wrong passcode' }, 401, h);

    try {
      switch (`${req.method} ${url.pathname}`) {
        case 'GET /api/ping':
          return json({ ok: true, push: (await getSubs(env)).length }, 200, h);

        case 'POST /api/assess': {
          if (!env.ANTHROPIC_API_KEY) return json({ error: 'ANTHROPIC_API_KEY secret is not set' }, 500, h);
          const body = (await req.json()) as AssessInput;
          if (!body?.image || typeof body.image !== 'string' || body.image.length > MAX_IMAGE_B64) {
            return json({ error: 'Send a JPEG photo (base64) under ~6 MB' }, 400, h);
          }
          return json(await assess(env.ANTHROPIC_API_KEY, body, env.ANTHROPIC_BASE_URL), 200, h);
        }

        case 'GET /api/push/key':
          return json({ publicKey: env.VAPID_PUBLIC_KEY }, 200, h);

        case 'POST /api/push/subscribe': {
          const sub = (await req.json()) as PushSubscriptionJSON;
          if (!sub?.endpoint || !sub.keys?.p256dh || !sub.keys?.auth) return json({ error: 'Bad subscription' }, 400, h);
          const subs = (await getSubs(env)).filter((s) => s.endpoint !== sub.endpoint);
          subs.push({ endpoint: sub.endpoint, keys: sub.keys });
          await env.KV.put('subs', JSON.stringify(subs.slice(-5)));
          return json({ ok: true, devices: subs.length }, 200, h);
        }

        case 'POST /api/push/test': {
          const r = await pushToAll(env, {
            title: '🌶️ Test notification', body: 'Push works. Tap to open Today.', url: '#/today', tag: `test-${Date.now()}`,
          });
          return json(r, r.sent ? 200 : 502, h);
        }

        case 'PUT /api/state': {
          const state = (await req.json()) as EngineState;
          if (!Array.isArray(state?.plants) || !Array.isArray(state?.milestones)) return json({ error: 'Bad state' }, 400, h);
          await env.KV.put('state', JSON.stringify(state));
          return json({ ok: true }, 200, h);
        }

        case 'POST /api/reminders/run': // manual trigger for checking the cron logic
          return json({ sent: await runReminders(env) }, 200, h);
      }
      return json({ error: 'Not found' }, 404, h);
    } catch (e) {
      if (e instanceof Anthropic.AuthenticationError) return json({ error: 'Anthropic API key was rejected' }, 502, h);
      if (e instanceof Anthropic.RateLimitError) return json({ error: 'Anthropic rate limit, try again shortly' }, 429, h);
      if (e instanceof Anthropic.APIError) return json({ error: `Anthropic API error ${e.status ?? ''}: ${e.message}` }, 502, h);
      return json({ error: e instanceof Error ? e.message : String(e) }, 500, h);
    }
  },

  async scheduled(_event: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    ctx.waitUntil(runReminders(env));
  },
} satisfies ExportedHandler<Env>;

export { runReminders };
