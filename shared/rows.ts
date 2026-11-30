/**
 * How each record is stored in an Appwrite table row. The functions and the browser both
 * use these, so there is one definition of the stored shape. Matches appwrite/schema.ts.
 */
import { z } from 'zod'
import { appointmentSchema, draftContentSchema, utteranceListSchema } from './domain/appointment.ts'
import type { Appointment, AppointmentChanges, Transcript } from './domain/appointment.ts'

export type RowData = Record<string, string | number | boolean | null>

export function appointmentToRow(appointment: Appointment): RowData {
  const { id: _id, content, approvedDoctor, draftFailure, ...columns } = appointment
  return {
    ...columns,
    content: toJson(content),
    approvedDoctor: toJson(approvedDoctor),
    draftFailure: toJson(draftFailure),
  }
}

/** The columns to write for a partial change. Fields that are absent are left alone. */
export function appointmentChangesToRow({ content, approvedDoctor, draftFailure, ...columns }: AppointmentChanges): RowData {
  return {
    ...columns,
    ...(draftFailure !== undefined && { draftFailure: toJson(draftFailure) }),
    ...(content !== undefined && { content: toJson(content) }),
    ...(approvedDoctor !== undefined && { approvedDoctor: toJson(approvedDoctor) }),
  }
}

export function appointmentFromRow(row: Record<string, unknown>): Appointment {
  const content = row.content == null ? null : draftContentSchema.parse(parseJson(row.content))
  const approvedDoctor = row.approvedDoctor == null ? null : parseJson(row.approvedDoctor)
  const draftFailure = row.draftFailure == null ? null : parseJson(row.draftFailure)
  return appointmentSchema.parse({ ...row, id: row.$id, content, approvedDoctor, draftFailure })
}

export function transcriptToRow(transcript: Transcript, doctorId: string): RowData {
  return {
    appointmentId: transcript.appointmentId,
    doctorId,
    utterances: JSON.stringify(transcript.utterances),
  }
}

export function transcriptFromRow(row: Record<string, unknown>): Transcript {
  return {
    appointmentId: z.string().parse(row.appointmentId),
    utterances: utteranceListSchema.parse(parseJson(row.utterances)),
  }
}

const toJson = (value: object | null) => (value === null ? null : JSON.stringify(value))

function parseJson(value: unknown): unknown {
  if (typeof value !== 'string') return undefined
  try {
    return JSON.parse(value)
  } catch {
    return undefined
  }
}
