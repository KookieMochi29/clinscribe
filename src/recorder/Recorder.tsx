import { useEffect, useRef, useState } from 'react'
import { Link, useBlocker } from 'react-router'
import type { RecorderProps } from '../../shared/recording.ts'
import { usingSampleData } from '../data/index.ts'
import { microphoneProblem, openMicrophone, startCapture, turnOff } from './capture.ts'
import type { Capture, CapturedAudio } from './capture.ts'
import { Icon, InkWave } from '../ui/index.ts'
import { paths } from '../routes.ts'
import '../screens/doctor/visits.css'

type State =
  | { phase: 'idle'; problem?: string }
  | { phase: 'starting' }
  | { phase: 'recording' }
  | { phase: 'paused' }
  | { phase: 'finishing' }
  /** Recording ended without the Doctor asking. They decide what happens to the audio. */
  | { phase: 'interrupted'; captured: CapturedAudio }

const STATUS_TEXT: Record<Exclude<State['phase'], 'idle' | 'interrupted'>, string> = {
  starting: 'Waiting for the microphone. Allow access if your browser asks.',
  recording: 'Recording',
  paused: 'Paused. Nothing is being recorded.',
  finishing: 'Finishing the recording…',
}

function formatTime(ms: number): string {
  const seconds = Math.floor(ms / 1000)
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`
}

function Question({ text, choices }: { text: string; choices: [label: string, choose: () => void][] }) {
  return (
    <div className="recorder-panel" role="alert">
      <p>{text}</p>
      <div className="recorder-buttons">
        {choices.map(([label, choose]) => (
          <button key={label} type="button" onClick={choose}>
            {label}
          </button>
        ))}
      </div>
    </div>
  )
}

export function Recorder({ appointmentId, onFinished }: RecorderProps) {
  const [state, setState] = useState<State>({ phase: 'idle' })
  const [elapsedMs, setElapsedMs] = useState(0)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const captureRef = useRef<Capture | null>(null)
  /** Goes up on every start and on removal, so a late reply to an old microphone request is ignored. */
  const attemptRef = useRef(0)

  const { phase } = state
  const holdsAudio = phase !== 'idle' && phase !== 'starting'

  // Leaving another screen of the app removes the recorder, and the audio with it.
  const blocker = useBlocker(holdsAudio)

  // If the audio goes while the question about leaving is open, there is nothing left to ask.
  useEffect(() => {
    if (!holdsAudio && blocker.state === 'blocked') blocker.reset()
  }, [holdsAudio, blocker])

  useEffect(() => {
    if (!holdsAudio) return
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = true // Needed by older browsers.
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [holdsAudio])

  useEffect(() => {
    if (phase !== 'recording') return
    const timer = setInterval(() => setElapsedMs(captureRef.current?.recordedMs() ?? 0), 250)
    return () => clearInterval(timer)
  }, [phase])

  // The microphone must never stay on after the recorder is gone.
  useEffect(
    () => () => {
      attemptRef.current += 1
      captureRef.current?.discard()
      captureRef.current = null
    },
    [],
  )

  function handOver(captured: CapturedAudio) {
    onFinished({ appointmentId, ...captured })
  }

  function handleStopped(captured: CapturedAudio, interrupted: boolean) {
    captureRef.current = null
    setConfirmingDelete(false)
    setElapsedMs(captured.durationMs)
    if (captured.audio.size === 0) {
      setState({ phase: 'idle', problem: 'No audio was captured. Check your microphone, then start again.' })
    } else if (interrupted) {
      setState({ phase: 'interrupted', captured })
    } else {
      handOver(captured)
    }
  }

  async function start() {
    const attempt = ++attemptRef.current
    setState({ phase: 'starting' })
    try {
      const stream = await openMicrophone()
      if (attempt !== attemptRef.current) return turnOff(stream)
      captureRef.current = startCapture(stream, handleStopped)
      setElapsedMs(0)
      setState({ phase: 'recording' })
    } catch (error) {
      if (attempt === attemptRef.current) setState({ phase: 'idle', problem: microphoneProblem(error) })
    }
  }

  // Recording can end just before a click arrives. The click must then do nothing, or its new state
  // would replace the "interrupted" one, which holds the audio.
  function pause() {
    const capture = captureRef.current
    if (!capture) return
    capture.pause()
    setElapsedMs(capture.recordedMs())
    setState({ phase: 'paused' })
  }

  function resume() {
    const capture = captureRef.current
    if (!capture) return
    capture.resume()
    setState({ phase: 'recording' })
  }

  function finish() {
    const capture = captureRef.current
    if (!capture) return
    setState({ phase: 'finishing' })
    capture.finish()
  }

  function deleteRecording() {
    captureRef.current?.discard()
    captureRef.current = null
    setConfirmingDelete(false)
    setState({ phase: 'idle' })
  }

  function controls() {
    if (blocker.state === 'blocked') {
      return (
        <Question
          text="Leaving this screen deletes the recording. It cannot be recovered."
          choices={[
            ['Stay on this screen', () => blocker.reset()],
            ['Leave and delete recording', () => blocker.proceed()],
          ]}
        />
      )
    }

    if (confirmingDelete) {
      return (
        <Question
          text="Delete this recording? It cannot be recovered."
          choices={[
            ['Keep it', () => setConfirmingDelete(false)],
            ['Yes, delete it', deleteRecording],
          ]}
        />
      )
    }

    switch (state.phase) {
      case 'idle':
        return (
          <div className="recorder-buttons">
            <button type="button" onClick={start}>
              <Icon name="mic" />{state.problem ? 'Retry microphone' : 'Start recording'}
            </button>
            <Link className="ui-button ui-button-quiet visits-recorder-cancel" to={paths.appointmentList}>Cancel</Link>
            {usingSampleData && (
              <button
                type="button"
                className="visits-recorder-sample"
                onClick={() =>
                  handOver({ audio: new Blob([], { type: 'audio/webm' }), mimeType: 'audio/webm', durationMs: 0 })
                }
              >
                Use an empty sample Recording
              </button>
            )}
          </div>
        )
      case 'recording':
      case 'paused':
        return (
          <div className="recorder-buttons">
            {state.phase === 'recording' ? (
              <button type="button" onClick={pause}>
                <Icon name="pause" />Pause
              </button>
            ) : (
              <button type="button" onClick={resume}>
                <Icon name="play" />Resume
              </button>
            )}
            <button type="button" className="visits-recorder-end" onClick={finish}>
              End Session
            </button>
            <button type="button" className="visits-recorder-cancel" onClick={() => setConfirmingDelete(true)}>
              Cancel
            </button>
          </div>
        )
      case 'interrupted':
        return (
          <Question
            text={`The recording stopped on its own. The microphone may have been disconnected or taken by another app. Nothing after ${formatTime(state.captured.durationMs)} was recorded. The audio up to then is still in this tab.`}
            choices={[
              ['Use this recording', () => handOver(state.captured)],
              ['Delete recording', () => setConfirmingDelete(true)],
            ]}
          />
        )
      case 'starting':
      case 'finishing':
        return <div className="recorder-buttons"><button type="button" disabled>{state.phase === 'starting' ? 'Requesting microphone…' : 'Finishing…'}</button></div>
    }
  }

  return (
    <section className={`recorder visits-recorder visits-recorder-${phase}`} aria-label="Audio recorder">
      <p role="status" className="visits-recorder-status">
        {state.phase === 'recording' && <span className="visits-live-dot" aria-hidden="true" />}
        {state.phase === 'idle' ? 'Ready to record' : state.phase === 'interrupted' ? 'Recording interrupted' : STATUS_TEXT[state.phase]}
      </p>
      <p className="recorder-time" aria-label={`Elapsed time ${formatTime(holdsAudio ? elapsedMs : 0)}`}>{formatTime(holdsAudio ? elapsedMs : 0)}</p>
      {/* Kept still: it is decoration, and movement would suggest the microphone is hearing sound. */}
      <div className="visits-recording-slip"><InkWave /></div>
      {state.phase === 'idle' && state.problem && <p role="alert" className="visits-mic-error"><Icon name="warning" />{state.problem}</p>}
      {controls()}
      <p className="recorder-warning">
        The audio is kept only in this tab. Closing or refreshing the tab loses it. On a phone, keep the screen on and
        stay in the browser while recording.
      </p>
    </section>
  )
}
