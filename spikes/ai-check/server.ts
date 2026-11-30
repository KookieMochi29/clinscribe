import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { stripTypeScriptTypes } from 'node:module';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';
import { writeDraft } from './groq.ts';

type Keys = { deepgram: string; groq: string };
type Options = { keys: Keys; providerFetch?: typeof fetch };
const MAX_BODY = 512_000;
const MAX_AUDIO = 50_000_000;
const maxBytes = (path: string) => path.startsWith('/api/transcribe') ? MAX_AUDIO : MAX_BODY;
const HEADERS = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self' https://api.deepgram.com; media-src blob:; frame-ancestors 'none'",
};

export function createHandler({ keys, providerFetch = fetch }: Options) {
  return async (request: Request): Promise<Response> => {
    const json = (status: number, payload: unknown) => {
      const serialized = JSON.stringify(payload);
      if ([keys.deepgram, keys.groq].some((key) => key && serialized.includes(key))) {
        return Response.json({ error: 'Unsafe upstream response was withheld.' }, { status: 502, headers: HEADERS });
      }
      return Response.json(payload, { status, headers: HEADERS });
    };
    const url = new URL(request.url);
    if (!['127.0.0.1', 'localhost'].includes(url.hostname) ||
        (request.method === 'POST' && request.headers.get('origin') !== url.origin)) {
      return json(403, { error: 'Open the spike on localhost or 127.0.0.1.' });
    }
    try {
      const isAudio = url.pathname === '/api/transcribe';
      const contentType = request.headers.get('content-type') ?? '';
      if (url.pathname.startsWith('/api/') && request.method === 'POST' &&
          !(isAudio ? contentType.startsWith('audio/') : contentType === 'application/json')) {
        return json(415, { error: isAudio ? 'Send audio.' : 'Send JSON.' });
      }
      if (request.method === 'POST' && (await request.clone().arrayBuffer()).byteLength > maxBytes(url.pathname)) {
        return json(413, { error: 'Request is too large.' });
      }
      if (url.pathname === '/api/token' && request.method === 'POST') {
        if (!keys.deepgram) return json(503, { error: 'Deepgram key is missing from .env.' });
        const result = await providerFetch('https://api.deepgram.com/v1/auth/grant', {
          method: 'POST', headers: { Authorization: `Token ${keys.deepgram}` },
          signal: AbortSignal.timeout(30_000),
        });
        if (!result.ok) {
          return json(502, { error: `Deepgram token request failed (HTTP ${result.status}). Check Member permission; retry or use a server upload proxy.`, providerStatus: result.status });
        }
        const token = await result.json();
        if (typeof token.access_token !== 'string' || token.access_token === keys.deepgram ||
            !(typeof token.expires_in === 'number' && token.expires_in > 0 && token.expires_in <= 300)) {
          return json(502, { error: 'Deepgram returned an unusable temporary token.' });
        }
        return json(200, { access_token: token.access_token, expires_in: token.expires_in });
      }
      // Test-only fallback for when the temporary-token upload fails. Audio is held in memory, never stored or logged.
      if (isAudio && request.method === 'POST') {
        if (!keys.deepgram) return json(503, { error: 'Deepgram key is missing from .env.' });
        const language = url.searchParams.get('language');
        if (language !== 'multi' && language !== 'en') return json(400, { error: 'Language must be multi or en.' });
        const query = new URLSearchParams({ model: 'nova-3', language, diarize_model: 'latest', mip_opt_out: 'true', smart_format: 'true', utterances: 'true' });
        const result = await providerFetch(`https://api.deepgram.com/v1/listen?${query}`, {
          method: 'POST', headers: { Authorization: `Token ${keys.deepgram}`, 'Content-Type': contentType },
          body: await request.arrayBuffer(), signal: AbortSignal.timeout(660_000),
        });
        if (!result.ok) return json(502, { error: `Deepgram upload through the local server failed (HTTP ${result.status}).`, providerStatus: result.status });
        return json(200, await result.json());
      }
      if (url.pathname === '/api/config' && request.method === 'GET') {
        return json(200, { deepgramConfigured: Boolean(keys.deepgram), groqConfigured: Boolean(keys.groq) });
      }
      if (url.pathname === '/api/draft' && request.method === 'POST') {
        let input: unknown;
        try { input = await request.json(); } catch { return json(400, { error: 'Invalid JSON.' }); }
        const result = await writeDraft(input, keys.groq, providerFetch);
        return json(result.status, result.body);
      }
      const files: Record<string, [string, string]> = {
        '/': ['index.html', 'text/html; charset=utf-8'],
        '/style.css': ['style.css', 'text/css; charset=utf-8'],
        '/browser.js': ['browser.ts', 'text/javascript; charset=utf-8'],
      };
      const file = files[url.pathname];
      if (request.method === 'GET' && file) {
        let content = await readFile(new URL(file[0], import.meta.url), 'utf8');
        if (file[0].endsWith('.ts')) content = stripTypeScriptTypes(content);
        return new Response(content, { headers: { ...HEADERS, 'Content-Type': file[1] } });
      }
      return json(404, { error: 'Not found.' });
    } catch {
      // Never return or log upstream bodies, exceptions, headers or credentials.
      return json(502, { error: 'Request failed or timed out. Retry; check the provider console if it persists.' });
    }
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  let env: Record<string, string | undefined> = {};
  try { env = parseEnv(await readFile(new URL('../../.env', import.meta.url), 'utf8')); } catch { /* Process environment is also supported. */ }
  // Wave-0 .env still uses these legacy labels. Never modify the shared file.
  const keys = {
    deepgram: process.env.DEEPGRAM_API_KEY || env.DEEPGRAM_API_KEY || env['Nova-3'] || '',
    groq: process.env.GROQ_API_KEY || env.GROQ_API_KEY || env.groqcloud || '',
  };
  const port = Number(process.env.AI_CHECK_PORT || 4317);
  const handler = createHandler({ keys });
  const server = createServer(async (incoming, outgoing) => {
    let size = 0;
    const chunks: Buffer[] = [];
    try {
      for await (const chunk of incoming) {
        size += chunk.length;
        if (size > maxBytes(incoming.url ?? '')) {
          outgoing.writeHead(413, HEADERS).end(); return;
        }
        chunks.push(chunk);
      }
      const headers = new Headers();
      for (const [key, value] of Object.entries(incoming.headers)) {
        if (typeof value === 'string') headers.set(key, value);
      }
      const result = await handler(new Request(`http://${incoming.headers.host}${incoming.url}`, {
        method: incoming.method, headers,
        body: ['GET', 'HEAD'].includes(incoming.method ?? '') ? undefined : Buffer.concat(chunks),
      }));
      outgoing.writeHead(result.status, Object.fromEntries(result.headers));
      outgoing.end(Buffer.from(await result.arrayBuffer()));
    } catch { outgoing.writeHead(400, HEADERS).end(); }
  });
  server.on('error', () => { console.error('Could not start the spike. Check AI_CHECK_PORT.'); process.exitCode = 1; });
  server.listen(port, '127.0.0.1', () => console.log(`AI check: http://127.0.0.1:${port}`));
}
