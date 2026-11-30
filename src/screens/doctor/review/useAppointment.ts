import { useEffect, useRef, useState } from 'react'
import { appointmentStatus } from '../../../../shared/domain/appointment.ts'
import type { Appointment } from '../../../../shared/domain/appointment.ts'
import { data } from '../../../data/index.ts'
import { errorMessage } from '../account/session.ts'

/** How often to re-read the Appointment while a Draft is being written. */
const POLL_MS = 4000

/**
 * The Appointment, re-read every few seconds while it is being drafted, which also covers opening
 * the screen mid-run. `appointment` is undefined while loading and null when it was not found.
 * Once a Draft exists it is re-read only through `reload`, so it never changes under an edit.
 */
export function useAppointment(appointmentId: string) {
  const [appointment, setAppointment] = useState<Appointment | null | undefined>(undefined)
  const [loadError, setLoadError] = useState('')
  const [attempt, setAttempt] = useState(0)
  /** As of the last read that worked. Kept across attempts, so any failed refresh is tried again. */
  const drafting = useRef(false)

  useEffect(() => {
    let current = true
    let timer: ReturnType<typeof setTimeout> | undefined
    // Each read is scheduled after the last one ends, so a slow one is never overtaken and dropped.
    async function read() {
      try {
        const found = await data.getAppointment(appointmentId)
        if (!current) return
        drafting.current = found !== null && appointmentStatus(found) === 'drafting'
        setAppointment(found)
        setLoadError('')
      } catch (failure) {
        if (!current) return
        setLoadError(errorMessage(failure))
      }
      if (drafting.current) timer = setTimeout(read, POLL_MS)
    }
    read()
    return () => {
      current = false
      clearTimeout(timer)
    }
  }, [appointmentId, attempt])

  return { appointment, setAppointment, loadError, reload: () => setAttempt((n) => n + 1) }
}
