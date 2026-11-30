// Can Sarvam draft a long (about 35 minute) Transcript in ONE request?
// Typed, made-up consultation only. Run: node spikes/ai-check/sarvam-test.ts [runs] [low|medium|high|none] [no-schema]
// PROMPT=v2 adds the extra rules; TRANSCRIPT=heldout uses the unseen consultation (see SCORING.md).
// "no-schema" drops strict output and describes the JSON in the prompt, to see whether reasoning then happens.
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { stripTypeScriptTypes } from 'node:module';
import { parseEnv } from 'node:util';
import { buildHeldout, EXPECTED as HELDOUT_EXPECTED } from './heldout-transcript.ts';

const RUNS = Number(process.argv[2] || 3);
const EFFORT = process.argv[3] || 'low';
const STRICT = process.argv[4] !== 'no-schema';
const MAX_OUTPUT = Number(process.env.MAX_TOKENS || 4096); // 4096 is the documented Starter cap. Reasoning tokens count toward it.
const TEMPERATURE = Number(process.env.TEMPERATURE ?? 0.2); // 0 to 2. Sarvam says even 0 is not bit-reproducible.
const SEED = process.env.SEED ? Number(process.env.SEED) : undefined; // Marked beta by Sarvam.
const PROMPT_VERSION = process.env.PROMPT === 'v2' ? 'v2' : 'v1';
const HELDOUT = process.env.TRANSCRIPT === 'heldout';
const OUT_DIR = process.env.OUT_DIR; // When set, each reply is saved there as JSON.
const FIRST_RUN_NUMBER = Number(process.env.FIRST_RUN || 1);
const FUNCTION_LIMIT_MS = 30_000;
const GROQ_ADAPTER_TIMEOUT_MS = 25_000; // What functions/_lib/adapters/groq.ts allows today.

// ---- The same Transcript, Sections, rules and expected facts as chunk-test.ts, read from it unchanged ----
const source = await readFile(new URL('chunk-test.ts', import.meta.url), 'utf8');
function slice(from: string, to: string) {
  const start = source.indexOf(from);
  const end = source.indexOf(to, start);
  if (start < 0 || end < 0) throw new Error('chunk-test.ts changed; update the markers here.');
  return source.slice(start, end);
}
const shared = [
  slice('const SECTIONS', '// ---- Groq ----'),
  slice('const string =', 'const notesSchema'),
  slice('const draftSchema', '\n'),
  slice('const RULES =', '\n'),
  'export { SECTIONS, EXPECTED, buildTurns, split, boundaryPair, words, asText, draftSchema, RULES, topics, doctorLeads, patientLeads, doctorTails, patientTails, TOTAL_WORDS };',
].join('\n');
const fixture = await import(`data:text/javascript,${encodeURIComponent(stripTypeScriptTypes(shared))}`);

function firstTranscript() {
  const parts = fixture.split(fixture.buildTurns());
  parts[0].push(fixture.boundaryPair[0]);
  parts[1].unshift(fixture.boundaryPair[1]);
  return parts.flat();
}
const turns = HELDOUT ? buildHeldout(fixture) : firstTranscript();
const expected: string[] = HELDOUT ? HELDOUT_EXPECTED : fixture.EXPECTED;
const transcript: string = fixture.asText(turns);

const PROMPT_V1 = `You write the final Draft for one fictional consultation from its Transcript, given as numbered speaker turns. ${fixture.RULES} When a later statement changes an earlier instruction, state only the latest instruction as current in the prescription. Add no facts. doctorSummary is a short third-person account of what happened and the Patient's problems. patientSummary is a short plain-language account of the visit and what the Patient was told to do. speakerRoles values are speaker numbers as strings, or empty if unclear. This Draft is only for Doctor review.`;

// v2 adds rules against the kinds of error seen with v1. They must not name any fact in either Transcript.
const V2_RULES = [
  'Also follow these rules.',
  '(1) Keep every negative that was spoken: a symptom or condition the Patient does not have, and anything the Doctor said is not needed or must not be done. Put each in the Section it belongs to.',
  '(2) Keep certainty at exactly the strength spoken. When the Doctor was unsure, say the diagnosis is possible and not confirmed. Never make it stronger or weaker, for example by changing "possibly" into "probably" or "likely".',
  '(3) The medicines Section lists only medicines the Doctor prescribed or changed in this consultation. A medicine the Patient was already taking goes in history. Never say the Patient should continue, stop or change a medicine unless the Doctor said so.',
  '(4) Copy every number exactly as spoken. Never turn one number into a range. Keep when and how a medicine is taken.',
  '(5) When something was changed during the consultation, only the final instruction is current, in the prescription and in both summaries.',
  '(6) patientSummary must include the main complaint; the diagnosis with its certainty, if one was spoken; every current new medicine instruction with its conditions; everything the Patient was told to do or not to do, or was told is not needed; and when to return. Add nothing that was not spoken.',
  'Before replying, go through the Transcript again and check each rule.',
].join(' ');
const PROMPT = PROMPT_VERSION === 'v2' ? `${PROMPT_V1} ${V2_RULES}` : PROMPT_V1;

const SHAPE = `Reply with only one JSON object matching this JSON Schema, with no other text: ${JSON.stringify(fixture.draftSchema)}`;

// ---- Sarvam ----
const env = parseEnv(await readFile(new URL('../../.env', import.meta.url), 'utf8'));
const key = process.env.SARVAM_API_KEY || env.SARVAM_API_KEY || '';
if (!key) throw new Error('SARVAM_API_KEY is missing from .env.');
const clean = (text: string) => text.split(key).join('[redacted]').slice(0, 400);

type Schema = { type: string; properties?: Record<string, Schema>; required?: string[] };
function matches(value: unknown, schema: Schema): boolean {
  if (schema.type === 'string') return typeof value === 'string';
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const record = value as Record<string, unknown>;
  return Object.keys(record).length === schema.required!.length &&
    schema.required!.every((name) => Object.hasOwn(record, name) && matches(record[name], schema.properties![name]));
}

console.log(`transcript: ${fixture.words(turns)} words, ${transcript.length} characters, sent in one request`);
console.log(`model sarvam-105b, ${STRICT ? 'strict json_schema' : 'no schema (JSON described in the prompt)'}, reasoning_effort ${EFFORT}, max_tokens ${MAX_OUTPUT}, temperature ${TEMPERATURE}, seed ${SEED ?? 'none'}, prompt ${PROMPT_VERSION}, ${HELDOUT ? 'unseen' : 'first'} Transcript`);

if (OUT_DIR) await mkdir(OUT_DIR, { recursive: true });

for (let run = FIRST_RUN_NUMBER; run < FIRST_RUN_NUMBER + RUNS; run++) {
  const started = performance.now();
  let response: Response;
  try {
    response = await fetch('https://api.sarvam.ai/v1/chat/completions', {
      method: 'POST', headers: { 'api-subscription-key': key, 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(180_000),
      body: JSON.stringify({
        model: 'sarvam-105b', reasoning_effort: EFFORT === 'none' ? null : EFFORT, max_tokens: MAX_OUTPUT, temperature: TEMPERATURE, seed: SEED,
        messages: [{ role: 'system', content: STRICT ? PROMPT : `${PROMPT} ${SHAPE}` }, { role: 'user', content: JSON.stringify({ transcript, sections: fixture.SECTIONS }) }],
        ...(STRICT && { response_format: { type: 'json_schema', json_schema: { name: 'visit_draft', strict: true, schema: fixture.draftSchema } } }),
      }),
    });
  } catch (error) {
    console.log(`\nrun ${run}: no reply after ${Math.round(performance.now() - started)} ms (${(error as Error).name})`);
    continue;
  }
  const raw = await response.text();
  const ms = Math.round(performance.now() - started);
  console.log(`\n==== run ${run}: HTTP ${response.status} in ${ms} ms | under 25 s: ${ms < GROQ_ADAPTER_TIMEOUT_MS} | under 30 s: ${ms < FUNCTION_LIMIT_MS}`);
  if (!response.ok) {
    console.log(clean(raw));
    if ([401, 402, 403].includes(response.status)) break;
    continue;
  }
  const body = JSON.parse(raw);
  const choice = body.choices?.[0];
  let draft: unknown;
  try { draft = JSON.parse(String(choice?.message?.content).trim().replace(/^```(?:json)?\s*|\s*```$/g, '')); } catch { /* Reported as unusable below. */ }
  console.log('finish_reason:', choice?.finish_reason, '| usage:', JSON.stringify(body.usage));
  const usable = choice?.finish_reason === 'stop' && matches(draft, fixture.draftSchema);
  console.log('reasoning text returned (characters):', choice?.message?.reasoning_content?.length ?? 0);
  console.log('matches the required shape:', usable, '| Devanagari in Draft:', draft ? /[ऀ-ॿ]/.test(JSON.stringify(draft)) : 'n/a');
  if (draft) console.log('draft fingerprint (equal only if identical):', createHash('sha256').update(JSON.stringify(draft)).digest('hex').slice(0, 12));
  if (OUT_DIR) {
    const record = { run, prompt: PROMPT_VERSION, transcript: HELDOUT ? 'unseen' : 'first', temperature: TEMPERATURE, effort: EFFORT, strict: STRICT, maxTokens: MAX_OUTPUT, ms, finishReason: choice?.finish_reason, usage: body.usage, matchesShape: usable, draft: draft ?? null };
    await writeFile(`${OUT_DIR}/${HELDOUT ? 'unseen' : 'first'}-${PROMPT_VERSION}-run${String(run).padStart(2, '0')}.json`, `${JSON.stringify(record, null, 2)}\n`);
  }
  console.log(draft ? JSON.stringify(draft, null, 1) : `no JSON; content starts: ${clean(String(choice?.message?.content))}`);
}

console.log('\n---- expected (judge by reading) ----\n' + expected.map((e: string, i: number) => `${i + 1}. ${e}`).join('\n'));
