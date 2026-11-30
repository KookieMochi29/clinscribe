import { beforeEach, expect, it, vi } from 'vitest'
import { AppwriteException } from 'node-appwrite'
import { DATABASE_ID, TABLES } from '../../../shared/appwrite-ids.ts'
import { appointmentToRow } from '../../../shared/rows.ts'
import { doctorReadOnly } from '../../../shared/permissions.ts'
import { SAMPLE_APPOINTMENT_IDS, SAMPLE_DOCTOR, SAMPLE_UTTERANCES, sampleWorld } from '../../../shared/sample/data.ts'
import { createTestWorld } from '../../_testing/harness.ts'
import { createData } from './appwrite.ts'

const db = vi.hoisted(() => ({
  createTransaction: vi.fn(), updateRow: vi.fn(), getRow: vi.fn(), upsertRow: vi.fn(), updateTransaction: vi.fn(),
}))
vi.mock('node-appwrite', async (importOriginal) => ({
  ...await importOriginal<typeof import('node-appwrite')>(),
  TablesDB: class {
    createTransaction = db.createTransaction
    updateRow = db.updateRow
    getRow = db.getRow
    upsertRow = db.upsertRow
    updateTransaction = db.updateTransaction
  },
}))

const appointmentId = SAMPLE_APPOINTMENT_IDS.transcriptSaved
beforeEach(() => {
  vi.resetAllMocks()
  const appointment = sampleWorld().appointments.find((a) => a.id === appointmentId)!
  db.getRow.mockResolvedValue({ $id: appointmentId, ...appointmentToRow(appointment) })
  db.createTransaction.mockResolvedValue({ $id: 'transaction' })
  db.updateRow.mockResolvedValue({})
  db.upsertRow.mockResolvedValue({})
  db.updateTransaction.mockResolvedValue({})
})

function save() {
  const world = createTestWorld()
  const real = createData({ endpoint: 'https://appwrite.example/v1', projectId: 'test' }, 'test-key')
  world.fakes.ports.tables.getAppointment = real.tables.getAppointment
  world.fakes.ports.tables.updateAppointment = real.tables.updateAppointment
  return world.call(SAMPLE_DOCTOR, 'save-transcript', { appointmentId, utterances: SAMPLE_UTTERANCES })
}

it('stages both Transcript and Appointment in one transaction with Doctor-only reads', async () => {
  expect(await save()).toMatchObject({ ok: true })
  expect(db.updateRow).toHaveBeenCalledWith(expect.objectContaining({ transactionId: 'transaction', rowId: appointmentId }))
  expect(db.upsertRow).toHaveBeenCalledWith({
    databaseId: DATABASE_ID, tableId: TABLES.transcripts, rowId: appointmentId,
    data: { appointmentId, doctorId: SAMPLE_DOCTOR.userId, utterances: JSON.stringify(SAMPLE_UTTERANCES) },
    permissions: doctorReadOnly(SAMPLE_DOCTOR.userId), transactionId: 'transaction',
  })
  expect(db.updateTransaction).toHaveBeenCalledExactlyOnceWith({ transactionId: 'transaction', commit: true })
})

it.each(['transcript write', 'commit'])('rolls back both writes when the %s fails', async (failure) => {
  if (failure === 'transcript write') db.upsertRow.mockRejectedValueOnce(new Error('Database unavailable'))
  else db.updateTransaction.mockRejectedValueOnce(new AppwriteException('Conflict', 409))

  expect(await save()).toMatchObject({
    ok: false, error: { code: failure === 'commit' ? 'version_conflict' : 'internal' },
  })

  expect(db.updateTransaction).toHaveBeenLastCalledWith({ transactionId: 'transaction', rollback: true })
  if (failure === 'transcript write') expect(db.updateTransaction).not.toHaveBeenCalledWith({ transactionId: 'transaction', commit: true })
})
