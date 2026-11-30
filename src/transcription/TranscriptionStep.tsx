import { useCallback, useEffect, useRef, useState } from 'react'
import { useBlocker } from 'react-router'
import type { BlockerFunction } from 'react-router'
import type { ApiError } from '../../shared/contracts/errors.ts'
import { canSaveTranscript } from '../../shared/domain/appointment.ts'
import type { Appointment, Utterance } from '../../shared/domain/appointment.ts'
import type { TranscriptionStepProps } from '../../shared/recording.ts'
import { SAMPLE_UTTERANCES } from '../../shared/sample/data.ts'
import { data, usingSampleData } from '../data/index.ts'
import { TranscriptionProblem, transcribe } from './deepgram.ts'
import { Icon, InkWave } from '../ui/index.ts'
import '../screens/doctor/visits.css'

type State =
  | { phase: 'preparing' }
  | { phase: 'transcribing' }
  | { phase: 'saving' }
  | { phase: 'failed'; problem: string }

const STATUS_TEXT: Record<Exclude<State['phase'], 'failed'>, string> = {
  preparing: 'Preparing to transcribe…',
  transcribing: 'Sending the recording to be transcribed. A long visit can take a few minutes.',
  saving: 'Saving the Transcript…',
}

function Question({ text, choices }: { text: string; choices: [label: string, choose: () => void][] }) {
  return (
    <div role="alert" className="ui-alert ui-warning visits-transcription-question">
      <p>{text}</p>
      <div className="transcription-buttons">
        {choices.map(([label, choose]) => (
          <button key={label} type="button" onClick={choose}>
            {label}
          </button>
        ))}
      </div>
    </div>
  )
}

/** Leaving this tab loses the audio, so a Doctor who is signed out must sign in elsewhere. */
const SIGN_IN_ELSEWHERE = 'Sign in again in a new tab, then try again here.'

function failureText({ code, message }: ApiError): string {
  return code === 'unauthenticated' ? `${message}. ${SIGN_IN_ELSEWHERE}` : message
}

/** Why an Appointment could not be read. When signed out, reading it fails or finds nothing. */
async function loadProblem(otherwise: string): Promise<TranscriptionProblem> {
  const user = await data.currentUser().catch(() => undefined)
  return new TranscriptionProblem(user === null ? `You are signed out. ${SIGN_IN_ELSEWHERE}` : otherwise)
}

async function loadAppointment(appointmentId: string): Promise<Appointment> {
  const appointment = await data.getAppointment(appointmentId).catch(async () => {
    throw await loadProblem('Could not load the Appointment. Check your connection.')
  })
  if (!appointment) throw await loadProblem('The Appointment was not found.')
  // "save-transcript" would refuse these, so do not send the audio anywhere.
  if (!canSaveTranscript(appointment)) {
    throw new TranscriptionProblem(
      'This Appointment already has a Draft, or one is being written, so a new Transcript cannot be saved.',
    )
  }
  return appointment
}

/** Sample mode sends the audio nowhere. This stands in for Deepgram. */
async function sampleTranscription(): Promise<Utterance[]> {
  await new Promise((resolve) => setTimeout(resolve, 1500))
  return structuredClone(SAMPLE_UTTERANCES)
}

export function TranscriptionStep({ recording, onTranscriptSaved, onDeleteAudio }: TranscriptionStepProps) {
  const [state, setState] = useState<State>({ phase: 'preparing' })
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  /** The attempt in progress. Aborting it stops the upload and makes its later replies count for nothing. */
  const attemptRef = useRef<AbortController | null>(null)
  /** Kept if only saving failed, so trying again does not send the audio a second time. */
  const utterancesRef = useRef<Utterance[] | null>(null)
  /** Set once the Transcript is saved, just before the screen releases the audio and moves on. */
  const savedRef = useRef(false)

  // This step is on screen only while the audio is held, so it always warns until the save.
  const blocker = useBlocker(
    useCallback<BlockerFunction>(
      ({ currentLocation, nextLocation }) => !savedRef.current && currentLocation.pathname !== nextLocation.pathname,
      [],
    ),
  )

  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (savedRef.current) return
      event.preventDefault()
      event.returnValue = true // Needed by older browsers.
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [])

  async function transcribeAndSave() {
    attemptRef.current?.abort()
    const attempt = new AbortController()
    attemptRef.current = attempt
    const { signal } = attempt
    const { appointmentId } = recording
    const fail = (problem: string) => setState({ phase: 'failed', problem })

    try {
      let utterances = utterancesRef.current
      if (!utterances) {
        setState({ phase: 'preparing' })
        const appointment = await loadAppointment(appointmentId)
        if (signal.aborted) return
        // A new token for each upload: it lasts only seconds.
        const token = await data.call('transcription-token', {})
        if (signal.aborted) return
        if (!token.ok) return fail(failureText(token.error))

        setState({ phase: 'transcribing' })
        utterances = usingSampleData
          ? await sampleTranscription()
          : await transcribe(recording, appointment.spokenLanguage, token.data.accessToken, signal)
        if (signal.aborted) return
        utterancesRef.current = utterances
      }

      setState({ phase: 'saving' })
      const saved = await data.call('save-transcript', { appointmentId, utterances })
      if (signal.aborted) return
      if (!saved.ok) return fail(failureText(saved.error))
      savedRef.current = true
      onTranscriptSaved()
    } catch (error) {
      if (signal.aborted) return
      fail(error instanceof TranscriptionProblem ? error.message : 'Transcription failed.')
    }
  }

  // Starts at once. Removal (the audio deleted, or the screen left) ends the attempt.
  useEffect(() => {
    transcribeAndSave()
    return () => attemptRef.current?.abort()
    // Only on arrival: a new render must not send the audio again.
  }, [])

  function stop() {
    attemptRef.current?.abort()
    setState({ phase: 'failed', problem: 'You stopped the transcription.' })
  }

  function controls() {
    if (blocker.state === 'blocked') {
      return (
        <Question
          text="Leaving this screen deletes the audio. It cannot be recovered."
          choices={[
            ['Stay on this screen', () => blocker.reset()],
            ['Leave and delete audio', () => blocker.proceed()],
          ]}
        />
      )
    }

    if (confirmingDelete) {
      return (
        <Question
          text="Delete the audio? It cannot be recovered."
          choices={[
            ['Keep it', () => setConfirmingDelete(false)],
            ['Yes, delete it', onDeleteAudio],
          ]}
        />
      )
    }

    switch (state.phase) {
      case 'failed':
        return (
          <>
            <p role="alert" className="ui-alert ui-error">{state.problem} The audio is still in this tab.</p>
            <div className="transcription-buttons">
              <button type="button" onClick={transcribeAndSave}>
                Try again
              </button>
              <button type="button" className="ui-button-secondary" onClick={() => setConfirmingDelete(true)}>
                Delete audio
              </button>
            </div>
          </>
        )
      case 'preparing':
      case 'transcribing':
        return (
          <div className="transcription-buttons">
            <button type="button" className="ui-button-secondary" onClick={stop}>
              Stop
            </button>
          </div>
        )
      case 'saving':
        return null
    }
  }

  return (
    <section className="visits-transcription" aria-label="Transcription progress">
      <ol className="ui-steps visits-transcription-steps" aria-label="Visit progress">
        <li aria-current="step">Transcribing</li><li>Writing draft</li><li>Ready</li>
      </ol>
      <div className="visits-transcription-stroke"><InkWave active={state.phase !== 'failed'} /></div>
      <div className="visits-transcription-message">
        {state.phase !== 'failed' && <Icon name={state.phase === 'saving' ? 'check' : 'mic'} size={28} />}
        <p role="status">{state.phase === 'failed' ? '' : STATUS_TEXT[state.phase]}</p>
      </div>
      <p className="visits-transcription-reassurance">Your appointment is saved. Your patient cannot see a draft until you approve it.</p>
      {controls()}
      <p className="transcription-warning">
        The audio is kept only in this tab until the Transcript is saved. Closing or refreshing the tab loses it.
      </p>
      {usingSampleData && <p className="ui-alert ui-info">Sample data: the audio is not sent anywhere, and a made-up Transcript is saved.</p>}
    </section>
  )
}
