/**
 * The browser's one request to Deepgram: it sends the finished Recording and turns the reply into
 * the Transcript. Nothing here stores or logs the audio, the token, the reply or its text.
 */
import { z } from 'zod'
import { deepgramListenUrl } from '../../shared/deepgram.ts'
import { utteranceSchema } from '../../shared/domain/appointment.ts'
import type { Utterance } from '../../shared/domain/appointment.ts'
import type { SpokenLanguage } from '../../shared/domain/doctor.ts'
import type { FinishedRecording } from '../../shared/recording.ts'

/** Long, because it covers both the upload and Deepgram's work on a visit of half an hour or more. */
const TIMEOUT_MS = 15 * 60_000
/** The longest text one utterance of a saved Transcript may hold. */
const MAX_TEXT = utteranceSchema.shape.text.maxLength!

const replySchema = z.object({
  results: z.object({
    utterances: z.array(
      z.object({
        transcript: z.string(),
        speaker: z.number().int().min(0),
        start: z.number().min(0),
        end: z.number().min(0),
      }),
    ),
  }),
})

/** A problem whose message is already fit to show the Doctor. */
export class TranscriptionProblem extends Error {}

/** Aborting the signal stops the upload. The caller then ignores whatever this throws. */
export async function transcribe(
  recording: FinishedRecording,
  spokenLanguage: SpokenLanguage,
  accessToken: string,
  signal: AbortSignal,
): Promise<Utterance[]> {
  // Not AbortSignal.any(), which some phone browsers still lack.
  const request = new AbortController()
  const giveUp = () => request.abort()
  signal.addEventListener('abort', giveUp)
  const timer = setTimeout(giveUp, TIMEOUT_MS)
  try {
    if (signal.aborted) giveUp()
    let response: Response
    try {
      response = await fetch(deepgramListenUrl(spokenLanguage), {
        method: 'POST',
        headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': recording.mimeType },
        body: recording.audio,
        signal: request.signal,
      })
    } catch {
      throw new TranscriptionProblem(
        request.signal.aborted
          ? 'The transcription took too long.'
          : 'Could not reach the transcription service. Check your connection.',
      )
    }
    if (response.status === 429) throw new TranscriptionProblem('The transcription service is busy.')
    if (!response.ok) {
      throw new TranscriptionProblem(`The transcription service could not take the recording (${response.status}).`)
    }
    return toUtterances(await response.json().catch(() => null))
  } finally {
    clearTimeout(timer)
    signal.removeEventListener('abort', giveUp)
  }
}

function toUtterances(body: unknown): Utterance[] {
  const reply = replySchema.safeParse(body)
  if (!reply.success) throw new TranscriptionProblem('The transcription service sent a reply that could not be read.')

  const utterances = reply.data.results.utterances.flatMap(({ speaker, transcript, start, end }) =>
    splitText(transcript.trim()).map((text) => ({ speaker, text, startSeconds: start, endSeconds: end })),
  )
  if (utterances.length === 0) throw new TranscriptionProblem('No speech was heard in the recording.')
  return utterances
}

/** Pieces short enough to save, cut between words where possible. Empty text gives no pieces. */
function splitText(text: string): string[] {
  const pieces = []
  let rest = text
  while (rest.length > MAX_TEXT) {
    const space = rest.lastIndexOf(' ', MAX_TEXT)
    const cut = space > 0 ? space : MAX_TEXT
    pieces.push(rest.slice(0, cut))
    rest = rest.slice(cut).trimStart()
  }
  if (rest) pieces.push(rest)
  return pieces
}
