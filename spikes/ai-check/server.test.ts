import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHandler } from './server.ts';

const origin = 'http://127.0.0.1:4317';
const keys = { deepgram: 'private-deepgram-key', groq: 'private-groq-key' };
const post = (path: string, body: unknown = {}) => new Request(`${origin}${path}`, {
  method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify(body),
});

test('browser receives only a short-lived token, never the provider key', async () => {
  const handle = createHandler({ keys,
    providerFetch: async () => Response.json({ access_token: 'temporary-token', expires_in: 30 }),
  });
  const response = await handle(post('/api/token'));
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.deepEqual(await response.json(), { access_token: 'temporary-token', expires_in: 30 });
});

test('Draft follows selected Sections, preserves blanks and reports account limits', async () => {
  const draft = { prescription: { symptoms: 'Cough', vitals: '' }, doctorSummary: 'Cough reported.', patientSummary: 'Cough discussed.', speakerRoles: { doctor: '0', patient: '1' } };
  const handle = createHandler({ keys, providerFetch: async (_url, options) => {
    const sent = JSON.parse(options!.body as string);
    assert.equal(sent.model, 'openai/gpt-oss-120b');
    assert.equal(sent.reasoning_effort, 'low');
    assert.equal(sent.response_format.json_schema.strict, true);
    assert.deepEqual(sent.response_format.json_schema.schema.properties.prescription.required, ['symptoms', 'vitals']);
    return Response.json({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(draft) } }], usage: { prompt_tokens: 200, completion_tokens: 100, total_tokens: 300 } }, {
      headers: { 'x-ratelimit-limit-tokens': '8000', 'x-ratelimit-limit-requests': '1000' },
    });
  } });
  const response = await handle(post('/api/draft', { transcript: 'Speaker 0: What happened?\nSpeaker 1: Cough.', sections: ['symptoms', 'vitals'] }));
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.deepEqual(result.draft, draft);
  assert.equal(result.usage.total_tokens, 300);
  assert.equal(result.limits.tokensPerMinute, 8000);
  assert.equal(result.limits.requestsPerDay, 1000);
  assert.equal(result.limits.requestsPerMinute, null);
});

test('untrusted browser origins cannot mint tokens or spend Groq credits', async () => {
  const handle = createHandler({ keys, providerFetch: async () => { throw new Error('must not reach provider'); } });
  const response = await handle(new Request(`${origin}/api/token`, { method: 'POST', headers: { origin: 'https://evil.example' } }));
  assert.equal(response.status, 403);
});

test('provider failures are retryable without exposing upstream secrets', async () => {
  const handle = createHandler({ keys, providerFetch: async () => new Response(keys.groq, { status: 429, headers: { 'retry-after': '10' } }) });
  const response = await handle(post('/api/draft', { transcript: 'Speaker 0: Cough.', sections: ['symptoms'] }));
  assert.equal(response.status, 502);
  const result = await response.json();
  assert.equal(result.providerStatus, 429);
  assert.equal(result.retryAfterSeconds, 10);
  assert.ok(!JSON.stringify(result).includes(keys.groq));
});

test('invalid or truncated Drafts are rejected instead of repaired with invented fields', async () => {
  for (const [content, finish_reason] of [['{}', 'stop'], ['not JSON', 'stop'], ['{}', 'length']]) {
    const handle = createHandler({ keys, providerFetch: async () => Response.json({ choices: [{ finish_reason, message: { content } }] }) });
    const response = await handle(post('/api/draft', { transcript: 'Speaker 0: Cough.', sections: ['symptoms'] }));
    assert.equal(response.status, 502);
    assert.match((await response.json()).error, /unusable/);
  }
});

test('server upload fallback always opts out and never returns the key', async () => {
  const handle = createHandler({ keys, providerFetch: async (url) => {
    const query = new URL(String(url)).searchParams;
    assert.equal(query.get('mip_opt_out'), 'true');
    assert.equal(query.get('model'), 'nova-3');
    return Response.json({ results: {} });
  } });
  const response = await handle(new Request(`${origin}/api/transcribe?language=multi&mip_opt_out=false`, {
    method: 'POST', headers: { origin, 'content-type': 'audio/webm;codecs=opus' }, body: new Uint8Array(600_000),
  }));
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { results: {} });
});

test('invalid input is rejected without contacting a provider', async () => {
  const handle = createHandler({ keys, providerFetch: async () => { throw new Error('unexpected provider call'); } });
  for (const body of [{ transcript: '', sections: ['symptoms'] }, { transcript: 'Cough.', sections: ['symptoms', 'symptoms'] }, { transcript: 'Cough.', sections: ['__proto__'] }]) {
    assert.equal((await handle(post('/api/draft', body))).status, 400);
  }
});

test('token errors and unsafe provider output never leak credentials', async () => {
  for (const providerFetch of [
    async () => new Response(keys.deepgram, { status: 403 }),
    async () => { throw new Error(keys.deepgram); },
    async () => Response.json({ access_token: keys.deepgram, expires_in: 30 }),
    async () => Response.json({ access_token: 'long-lived-token', expires_in: 3600 }),
  ]) {
    const response = await createHandler({ keys, providerFetch })(post('/api/token'));
    assert.equal(response.status, 502);
    const text = await response.text();
    assert.ok(!text.includes(keys.deepgram));
    assert.ok(!text.includes(keys.groq));
  }
});
