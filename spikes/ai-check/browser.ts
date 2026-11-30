import type { Draft } from './groq.ts';

function element<T extends HTMLElement>(id: string) { return document.getElementById(id) as T; }
const record = element<HTMLButtonElement>('record');
const stop = element<HTMLButtonElement>('stop');
const processButton = element<HTMLButtonElement>('process');
const remove = element<HTMLButtonElement>('delete');
const download = element<HTMLButtonElement>('export');
const consent = element<HTMLInputElement>('consent');
const language = element<HTMLSelectElement>('language');
const people = element<HTMLSelectElement>('people');
const sections = element<HTMLTextAreaElement>('sections');
const playback = element<HTMLAudioElement>('playback');
const status = element('status');

type Run = {
  startedAt: string; language: string; people: number; durationSeconds: number; audioBytes: number; mimeType: string;
  attempts: { stage: string; status: string; elapsedMs: number }[];
  deepgram?: { elapsedMs: number; durationSeconds: number | null; requestId: string; speakerCount: number; script: string; browserTokenUpload: string };
  groq?: { draft?: Draft; usage?: Record<string, number | null>; limits?: Record<string, number | null>; elapsedMs?: number; error?: string; providerStatus?: number };
  totalElapsedMs?: number;
};
type DeepgramResult = {
  metadata?: { duration?: number; request_id?: string };
  results?: {
    utterances?: { speaker?: number; transcript: string }[];
    channels?: { alternatives?: { transcript?: string; words?: { speaker?: number; punctuated_word?: string; word: string }[] }[] }[];
  };
};
let audio: Blob | null = null;
let audioUrl = '';
let recorder: MediaRecorder | null = null;
let transcript = '';
let run: Run | null = null;
let busy = false;
let recording = false;
let timer: ReturnType<typeof setInterval> | undefined;
let startedAt = 0;

function controls() {
  record.disabled = busy || recording || !!audio || !!transcript || !consent.checked;
  stop.disabled = !recording;
  processButton.disabled = busy || recording || (!audio && !transcript);
  processButton.textContent = transcript ? 'Retry Draft' : 'Transcribe & draft';
  remove.disabled = busy || recording || !audio;
  download.disabled = !run || busy || recording;
  for (const input of [language, people, consent]) input.disabled = busy || recording || !!audio || !!transcript;
  sections.disabled = busy || recording;
}
function discardAudio() {
  audio = null;
  if (audioUrl) URL.revokeObjectURL(audioUrl);
  audioUrl = '';
  playback.removeAttribute('src');
  playback.load();
  playback.hidden = true;
}
function measurements() {
  if (!run) return;
  const tokenCount = run.groq?.usage?.total_tokens ?? 'unreported';
  const promptTokens = run.groq?.usage?.prompt_tokens;
  const projectedBytes = Math.round(run.audioBytes * 900 / Math.max(run.durationSeconds, 1));
  const projection = promptTokens ? Math.ceil(promptTokens * 900 / Math.max(run.durationSeconds, 1)) + 3000 : null;
  element('metrics').textContent = JSON.stringify({
    recordingSeconds: run.durationSeconds, audioBytes: run.audioBytes, mimeType: run.mimeType,
    deepgram: run.deepgram ?? 'Untested', groqMs: run.groq?.elapsedMs ?? 'Untested',
    totalProcessingMs: run.totalElapsedMs, usage: run.groq?.usage, totalTokens: tokenCount,
    accountLimits: run.groq?.limits, projected15MinuteBytes: projectedBytes,
    projected15MinuteTokensIncluding3000OutputBudget: projection,
    projectionCaveat: 'Conservative linear extrapolation; not a measured 15-minute test. Prompt overhead is also scaled.',
    speakerAssessment: run.people < 2 ? 'Untested — one person' : 'Needs human review',
    attempts: run.attempts,
  }, null, 2);
}
async function api(path: string, body: unknown): Promise<Record<string, unknown>> {
  const response = await fetch(path, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    signal: AbortSignal.timeout(130_000),
  });
  const result = await response.json();
  if (path === '/api/draft' && run) run.groq = result;
  if (!response.ok) throw new Error(result.error || `Local request failed (HTTP ${response.status}).`);
  return result;
}
function formatTranscript(result: DeepgramResult) {
  const utterances = result.results?.utterances;
  if (utterances?.length) return utterances.map((utterance) => `Speaker ${utterance.speaker ?? '?'}: ${utterance.transcript}`).join('\n\n');
  const alternative = result.results?.channels?.[0]?.alternatives?.[0];
  const turns: string[] = [];
  let speaker: number | undefined;
  for (const word of alternative?.words ?? []) {
    if (!turns.length || word.speaker !== speaker) {
      speaker = word.speaker;
      turns.push(`Speaker ${speaker ?? '?'}:`);
    }
    turns[turns.length - 1] += ` ${word.punctuated_word || word.word}`;
  }
  return turns.join('\n\n') || alternative?.transcript || '';
}

consent.addEventListener('change', controls);
record.addEventListener('click', async () => {
  if (!consent.checked || busy || recording || audio || transcript) return;
  busy = true; controls();
  let stream: MediaStream | undefined;
  try {
    if (!navigator.mediaDevices?.getUserMedia || !globalThis.MediaRecorder) throw new Error('This browser cannot record audio. Open in current Chrome or Safari on this computer.');
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const mimeType = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm'].find((type) => MediaRecorder.isTypeSupported(type));
    recorder = new MediaRecorder(stream, mimeType ? { mimeType, audioBitsPerSecond: 64_000 } : undefined);
    const chunks: Blob[] = [];
    const recordingStream = stream;
    recorder.ondataavailable = (event) => { if (event.data.size) chunks.push(event.data); };
    recorder.onerror = () => { status.textContent = 'Recording failed. Stop to recover any captured audio, or refresh to try again.'; stop.click(); };
    recorder.onstop = () => {
      clearInterval(timer);
      recordingStream.getTracks().forEach((track) => track.stop());
      audio = new Blob(chunks, { type: recorder?.mimeType || chunks[0]?.type || 'audio/webm' });
      chunks.length = 0;
      recorder = null;
      recording = false;
      run = { startedAt: new Date().toISOString(), language: language.value, people: Number(people.value), durationSeconds: Math.round((performance.now() - startedAt) / 100) / 10, audioBytes: audio.size, mimeType: audio.type, attempts: [] };
      audioUrl = URL.createObjectURL(audio);
      playback.src = audioUrl; playback.hidden = false;
      status.textContent = 'Recording kept in this tab. Press Transcribe & draft when ready.';
      controls(); measurements();
    };
    recorder.start(1000);
    recording = true;
    startedAt = performance.now();
    timer = setInterval(() => {
      const seconds = Math.floor((performance.now() - startedAt) / 1000);
      element('timer').textContent = `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
      if (seconds >= 900) stop.click();
    }, 250);
    status.textContent = 'Recording… Speak naturally. Stop after 3–5 minutes.';
  } catch (error) {
    stream?.getTracks().forEach((track) => track.stop());
    status.textContent = error instanceof Error && error.name === 'NotAllowedError' ? 'Microphone permission was denied. Allow it in browser settings and retry.' : 'Could not start recording. Check microphone access and browser support.';
  } finally { busy = false; controls(); }
});
stop.addEventListener('click', () => { if (recorder && recorder.state !== 'inactive') { stop.disabled = true; recorder.stop(); } });
remove.addEventListener('click', () => { discardAudio(); status.textContent = 'Audio deleted. You can make a new recording.'; controls(); });

processButton.addEventListener('click', async () => {
  if (busy || recording || !run) return;
  const selectedSections = sections.value.split('\n').map((title) => title.trim()).filter(Boolean);
  if (!selectedSections.length || selectedSections.length > 16 || new Set(selectedSections).size !== selectedSections.length || selectedSections.some((title) => !/^[a-zA-Z][a-zA-Z0-9 _-]{0,59}$/.test(title))) {
    status.textContent = 'Enter 1–16 unique Section titles using letters, numbers, spaces, underscores or hyphens.'; return;
  }
  busy = true; controls();
  const processingStarted = performance.now();
  let stage = transcript ? 'groq' : 'deepgram';
  try {
    if (!transcript && audio) {
      status.textContent = 'Uploading this recording to Nova-3…';
      const query = new URLSearchParams({ model: 'nova-3', language: run.language, diarize_model: 'latest', mip_opt_out: 'true', smart_format: 'true', utterances: 'true' });
      let started = performance.now();
      let result: DeepgramResult;
      let browserTokenUpload = 'Passed: direct browser upload with temporary Bearer token';
      try {
        const token = await api('/api/token', {});
        started = performance.now();
        const response = await fetch(`https://api.deepgram.com/v1/listen?${query}`, {
          method: 'POST', headers: { Authorization: `Bearer ${token.access_token}`, 'Content-Type': audio.type },
          body: audio, signal: AbortSignal.timeout(660_000),
        });
        if (!response.ok) throw new Error(`Deepgram upload failed (HTTP ${response.status}).`);
        result = await response.json();
      } catch (error) {
        // Record why the token path failed, then send the same audio through the local server so the test can continue.
        browserTokenUpload = `FAILED: ${error instanceof Error ? error.message : 'unknown error'} Used the local server upload instead.`;
        run.attempts.push({ stage: 'browser token upload', status: browserTokenUpload, elapsedMs: Math.round(performance.now() - processingStarted) });
        status.textContent = 'Token upload failed. Sending the recording through the local server instead…';
        started = performance.now();
        const response = await fetch(`/api/transcribe?language=${run.language}`, {
          method: 'POST', headers: { 'Content-Type': audio.type }, body: audio, signal: AbortSignal.timeout(670_000),
        });
        const body = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(`${body.error || `Local upload failed (HTTP ${response.status}).`} Audio is retained for retry.`);
        result = body;
      }
      transcript = formatTranscript(result).trim();
      if (!transcript) throw new Error('Nova-3 returned an empty Transcript. Audio is retained for retry.');
      const speakerNumbers = [...transcript.matchAll(/Speaker (\d+):/g)].map((match) => match[1]);
      const hasDevanagari = /[\u0900-\u097f]/.test(transcript);
      const hasLatin = /[a-z]/i.test(transcript.replace(/Speaker [\d?]+:/g, ''));
      run.deepgram = { elapsedMs: Math.round(performance.now() - started), durationSeconds: result.metadata?.duration ?? null, requestId: result.metadata?.request_id ?? '', speakerCount: new Set(speakerNumbers).size, script: hasDevanagari ? (hasLatin ? 'Devanagari and Latin' : 'Devanagari') : 'No Devanagari detected; inspect for Latin transliteration', browserTokenUpload };
      run.attempts.push({ stage, status: 'success', elapsedMs: Math.round(performance.now() - processingStarted) });
      element('transcript').textContent = transcript;
      discardAudio(); // Successful transcription deletes all tab-held audio before drafting.
    }
    stage = 'groq';
    element('draft').textContent = 'Writing Draft…';
    status.textContent = 'Transcript received; audio deleted. Writing the English Draft with strict output…';
    const started = performance.now();
    await api('/api/draft', { transcript, sections: selectedSections });
    element('draft').textContent = JSON.stringify(run.groq?.draft, null, 2);
    run.attempts.push({ stage, status: 'success', elapsedMs: Math.round(performance.now() - started) });
    status.textContent = 'Draft ready for your check. Audio deleted. Assess the result below, then download the notes. Refresh to start another visit.';
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Processing failed. Retry.';
    run.attempts.push({ stage, status: message, elapsedMs: Math.round(performance.now() - processingStarted) });
    status.textContent = `${message} ${transcript ? 'Transcript kept; retry Draft without recording again.' : 'Audio remains in this tab until deleted or refreshed.'}`;
    if (stage === 'groq') element('draft').textContent = message;
  } finally {
    run.totalElapsedMs = Math.round(performance.now() - processingStarted);
    busy = false; controls(); measurements();
  }
});

download.addEventListener('click', () => {
  if (!run) return;
  const value = (id: string) => element<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(id).value;
  const notes = `# Ticket 02 — AI pipeline result\n\nRecorded: ${run.startedAt}\n\nVerdict: ${value('verdict')}\n\nSpeaker roles: ${run.people < 2 ? 'UNTESTED — one person' : value('roles') || 'Pending review'}\n\n## Measurements\n\n${element('metrics').textContent}\n\nAccount RPM (human verified): ${value('rpm') || 'UNVERIFIED'}\nAccount TPD (human verified): ${value('tpd') || 'UNVERIFIED'}\n\n## Reference facts\n\n${value('reference')}\n\n## Medicine names, doses and instructions\n\n${value('medicines') || 'Pending review'}\n\n## Missing, invented or non-English details\n\n${value('accuracy') || 'Pending review'}\n\n## Hindi Transcript script\n\n${value('script') || 'Pending review'}\n\n## Transcript (fictional; Doctor only)\n\n${transcript || 'No successful transcription'}\n\n## Draft (unapproved)\n\n${JSON.stringify(run.groq?.draft ?? null, null, 2)}\n\n## Limits of this check\n\nA 15-minute visit remains untested. See spikes/ai-check/RESULTS.md for provider limits, pricing uncertainty and integration notes. A failure or pending verdict does not unblock tickets 05 or 07.\n`;
  const url = URL.createObjectURL(new Blob([notes], { type: 'text/markdown;charset=utf-8' }));
  const link = document.createElement('a'); link.href = url; link.download = 'clinscribe-ai-check-result.md'; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

fetch('/api/config').then((response) => response.json()).then((config) => {
  element('config').textContent = `Server keys: Deepgram ${config.deepgramConfigured ? 'configured' : 'missing'} · Groq ${config.groqConfigured ? 'configured' : 'missing'}. No live service call yet.`;
}).catch(() => { element('config').textContent = 'Cannot reach local server. Start it using the README command.'; });
controls();
