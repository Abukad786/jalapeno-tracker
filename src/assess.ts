import Anthropic from '@anthropic-ai/sdk';
import type { AssessmentResult } from './shared/types';

export const MODEL = 'claude-sonnet-5-5';

const MILESTONE_KINDS = [
  'sprout', 'true_leaves', 'repot', 'buds', 'first_harvest', 'est_harvest', 'picking_end',
];

const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: [
    'stage_detected', 'on_track', 'health_score_1_to_10', 'verdict', 'observations',
    'issues', 'actions_next_3_days', 'milestone_suggestions',
  ],
  properties: {
    stage_detected: { type: 'string', description: 'e.g. "Germinating (nothing visible yet)", "Seedling, cotyledons only", "Leafy growth, 6 true leaves"' },
    on_track: { type: 'string', enum: ['ahead', 'on_track', 'behind'] },
    health_score_1_to_10: { type: 'integer', description: '1 = dying, 10 = perfect. Before sprouting, score the growing conditions you can see.' },
    verdict: { type: 'string', description: 'One short, plain sentence for a phone screen.' },
    observations: { type: 'array', items: { type: 'string' } },
    issues: {
      type: 'array',
      items: {
        type: 'object', additionalProperties: false, required: ['issue', 'likelihood', 'fix'],
        properties: {
          issue: { type: 'string' },
          likelihood: { type: 'string', enum: ['low', 'medium', 'high'] },
          fix: { type: 'string' },
        },
      },
    },
    actions_next_3_days: { type: 'array', items: { type: 'string' } },
    milestone_suggestions: {
      type: 'array',
      items: {
        type: 'object', additionalProperties: false, required: ['milestone', 'date', 'reason'],
        properties: {
          milestone: { type: 'string', enum: MILESTONE_KINDS },
          date: { type: 'string', description: 'YYYY-MM-DD, normally the photo date' },
          reason: { type: 'string' },
        },
      },
    },
  },
} as const;

const SYSTEM = `You are an experienced chilli grower checking photos of a home gardener's jalapeño plants in South Africa (Africa/Johannesburg, southern-hemisphere summer).
You are given one photo, the plant's details, its day number since sowing, the stage the pack card expects today, the last check-ins and the pack card rules.

Mark the photo like a friendly expert:
- stage_detected: what you can actually see.
- on_track: compare what you see with the expected stage for this day number. Sprouting anywhere up to day 20 is on track.
- health_score_1_to_10: an honest score. Give 2–3 observations, only real issues (an empty list is fine), and 2–3 short, concrete actions for the next 3 days.
- Before anything has sprouted there may be nothing to see. Then do NOT invent plant problems: comment on the soil or seed block surface (moist / dry / waterlogged colour and texture), crusting, mould or fungus gnats, light and shade in the shot, and whether the pot drains. Score the growing conditions, and say plainly that nothing has emerged yet if so.
- milestone_suggestions: only for milestones the photo clearly shows have happened and that are NOT already marked done in the context (sprout = seedling above the soil; true_leaves = first leaves after the two seed leaves; buds = flower buds; first_harvest = a chilli ready to pick). Use the photo date.
- If the photo is not of a plant or pot, say so in the verdict, score 1 and return empty lists.
Keep every string short and plain: they are read on a phone. Rand and metric units.`;

export interface AssessInput {
  image: string;       // base64 JPEG, no data: prefix
  context: Record<string, unknown>;
}

/**
 * Calls the Anthropic API straight from the phone. The key lives only in this phone's
 * storage and is sent only to api.anthropic.com. Fine for a single-user personal app;
 * don't share an installed copy with the key in it.
 */
export async function assess(apiKey: string, input: AssessInput): Promise<AssessmentResult> {
  const client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true, maxRetries: 2, timeout: 90_000 });
  const response = await client.beta.messages.create({
    model: MODEL,
    max_tokens: 4000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: { effort: 'medium', format: { type: 'json_schema', schema: SCHEMA } },
    system: SYSTEM,
    messages: [{
      role: 'user',
      content: [
        { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: input.image } },
        { type: 'text', text: `Context (JSON):\n${JSON.stringify(input.context, null, 1)}\n\nAssess this photo. Reply with the JSON object only.` },
      ],
    }],
  });

  if (response.stop_reason === 'refusal') throw new Error('The model declined to assess this photo.');
  if (response.stop_reason === 'max_tokens') throw new Error('The assessment was cut off. Try again.');
  const text = response.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('');
  const parsed = JSON.parse(text) as Record<string, unknown>;
  const score = Math.round(Number(parsed.health_score_1_to_10));
  parsed.health_score_1_to_10 = Math.min(10, Math.max(1, Number.isFinite(score) ? score : 5));
  return parsed as unknown as AssessmentResult;
}

/** Turn SDK errors into a short message for the phone screen. */
export function assessErrorMessage(e: unknown): string {
  if (e instanceof Anthropic.AuthenticationError) return 'The Anthropic API key was rejected. Check it in Settings.';
  if (e instanceof Anthropic.PermissionDeniedError) return 'This API key is not allowed to use the model.';
  if (e instanceof Anthropic.RateLimitError) return 'Rate limited. Try again in a minute.';
  if (e instanceof Anthropic.APIConnectionError) return 'Could not reach Anthropic. Check your connection.';
  if (e instanceof Anthropic.APIError) return `Anthropic error ${e.status ?? ''}: ${e.message}`;
  return e instanceof Error ? e.message : String(e);
}

/** Checks the key without spending tokens: looks up the model. */
export async function checkKey(apiKey: string): Promise<string> {
  const client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true, maxRetries: 1 });
  const m = await client.models.retrieve(MODEL);
  return `Key works. ${m.display_name} is ready.`;
}
