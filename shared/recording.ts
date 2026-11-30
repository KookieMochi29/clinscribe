/**
 * How the recorder (ticket 04) hands finished audio to transcription (ticket 07).
 * The audio lives only in browser memory: never write it to storage, a database or a log.
 * "Releasing" the audio means the Recording screen dropping every reference to this object.
 * The Recording screen does that when TranscriptionStep calls either callback.
 */
export interface FinishedRecording {
  appointmentId: string
  audio: Blob
  /** The MediaRecorder MIME type actually used. It differs between browsers. */
  mimeType: string
  /** Recorded time, excluding pauses. */
  durationMs: number
}

/**
 * src/recorder/Recorder.tsx (ticket 04). It is removed as soon as onFinished fires, so its
 * "closing this tab loses the audio" warning covers only the time spent recording.
 */
export interface RecorderProps {
  appointmentId: string
  onFinished: (recording: FinishedRecording) => void
}

/**
 * src/transcription/TranscriptionStep.tsx (ticket 07). It keeps the audio until one callback fires.
 * It is on screen for exactly that time, so it must keep warning about closing, refreshing and
 * leaving the screen (beforeunload, and React Router's useBlocker).
 */
export interface TranscriptionStepProps {
  recording: FinishedRecording
  /** Call only after "save-transcript" has succeeded. */
  onTranscriptSaved: () => void
  /** The Doctor chose to delete the audio. */
  onDeleteAudio: () => void
}
