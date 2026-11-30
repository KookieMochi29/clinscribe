/**
 * The browser's microphone and MediaRecorder. The audio is held in memory only: nothing here
 * stores, sends or logs it.
 */
import type { FinishedRecording } from '../../shared/recording.ts'

/** In order of preference. Chrome records WebM; Safari may offer only MP4. */
const PREFERRED_MIME_TYPES = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm']
/** What ticket 02's browser upload used. About 29 MB an hour. There is no length limit here. */
const AUDIO_BITS_PER_SECOND = 64_000

export type CapturedAudio = Omit<FinishedRecording, 'appointmentId'>

export interface Capture {
  pause(): void
  resume(): void
  /** Stops recording. onStopped then receives the audio. */
  finish(): void
  /** Turns the microphone off and drops the audio. onStopped is not called. */
  discard(): void
  recordedMs(): number
}

/** A problem whose message is already fit to show the Doctor. */
class CannotRecord extends Error {}

export async function openMicrophone(): Promise<MediaStream> {
  if (!window.isSecureContext) {
    throw new CannotRecord(
      'The browser blocks the microphone because this page is not secure. Open ClinScribe with an https:// address.',
    )
  }
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
    throw new CannotRecord('This browser cannot record audio. Try a current version of Chrome or Safari.')
  }
  return navigator.mediaDevices.getUserMedia({ audio: true })
}

export function turnOff(stream: MediaStream): void {
  for (const track of stream.getTracks()) track.stop()
}

export function microphoneProblem(error: unknown): string {
  if (error instanceof CannotRecord) return error.message
  switch (error instanceof Error ? error.name : '') {
    case 'NotAllowedError':
    case 'SecurityError':
      return 'Microphone access was refused. Allow the microphone for this site in your browser settings (and in your device’s privacy settings), then start again.'
    case 'NotFoundError':
    case 'OverconstrainedError':
      return 'No microphone was found. Connect or turn on a microphone, then start again.'
    case 'NotReadableError':
    case 'AbortError':
      return 'The microphone could not be used. Another app may be using it. Close that app, then start again.'
    default:
      return 'Recording could not start. Check your microphone, then start again.'
  }
}

/**
 * Starts recording the stream, and turns the microphone off when recording ends.
 * onStopped is told it was interrupted when recording ended without finish(), for example because
 * the microphone was unplugged. The audio captured up to then is still handed over.
 */
export function startCapture(
  stream: MediaStream,
  onStopped: (captured: CapturedAudio, interrupted: boolean) => void,
): Capture {
  const requestedType = PREFERRED_MIME_TYPES.find((type) => window.MediaRecorder.isTypeSupported(type))
  let chunks: Blob[] = []
  let bankedMs = 0
  let runningSince: number | null = null
  let finishRequested = false

  const recordedMs = () => bankedMs + (runningSince === null ? 0 : performance.now() - runningSince)
  const stopClock = () => {
    bankedMs = recordedMs()
    runningSince = null
  }

  let recorder: MediaRecorder
  const stop = () => {
    if (recorder.state !== 'inactive') recorder.stop()
  }
  try {
    recorder = new MediaRecorder(stream, { mimeType: requestedType, audioBitsPerSecond: AUDIO_BITS_PER_SECOND })
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) chunks.push(event.data)
    }
    recorder.onerror = stop
    recorder.onstop = () => {
      stopClock()
      turnOff(stream)
      const mimeType = recorder.mimeType || chunks[0]?.type || requestedType || ''
      const audio = new Blob(chunks, { type: mimeType })
      chunks = []
      onStopped({ audio, mimeType, durationMs: Math.round(bankedMs) }, !finishRequested)
    }
    // A slice each second, so what was already recorded survives if the microphone drops.
    recorder.start(1000)
  } catch (error) {
    turnOff(stream)
    throw error
  }
  runningSince = performance.now()
  for (const track of stream.getAudioTracks()) track.onended = stop

  return {
    recordedMs,
    pause() {
      if (recorder.state !== 'recording') return
      recorder.pause()
      stopClock()
    },
    resume() {
      if (recorder.state !== 'paused') return
      recorder.resume()
      runningSince = performance.now()
    },
    finish() {
      if (recorder.state === 'inactive') return
      finishRequested = true
      stopClock()
      recorder.stop()
    },
    discard() {
      recorder.ondataavailable = null
      recorder.onerror = null
      recorder.onstop = null
      stop()
      turnOff(stream)
      chunks = []
    },
  }
}
