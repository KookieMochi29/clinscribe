import { afterEach, expect, it, vi } from 'vitest'
import { Account, Storage } from 'appwrite'
import { Storage as ServerStorage } from 'node-appwrite'
import { BUCKET_SCHEMAS, FUNCTION_SCHEMAS } from '../../appwrite/schema.ts'
import { STORAGE_BUCKET_ID, LIMITS } from '../../shared/appwrite-ids.ts'
import { doctorReadOnly, ownerOnly } from '../../shared/permissions.ts'
import { prescriptionPdfFileName } from '../../shared/pdf.ts'
import { SAMPLE_APPOINTMENT_IDS, SAMPLE_DOCTOR, SAMPLE_PATIENT, SAMPLE_OTHER_PATIENT } from '../../shared/sample/data.ts'
import { createAppwriteClient } from '../../src/data/appwrite-client.ts'
import { createData } from '../_lib/adapters/appwrite.ts'
import { createTestWorld } from './harness.ts'

const endpoint = 'https://appwrite.example/v1'
const projectId = 'test'
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals() })

it('provisions only the existing bucket, with file security and no bucket-wide read/update/delete', () => {
  expect(BUCKET_SCHEMAS).toEqual([{
    bucketId: 'letterheads',
    name: 'Letterheads and Prescription PDFs',
    permissions: ['create("users")'],
    fileSecurity: true,
    maximumFileSize: LIMITS.prescriptionPdfMaxBytes,
    allowedFileExtensions: ['png', 'jpg', 'jpeg', 'pdf'],
  }])
  expect(STORAGE_BUCKET_ID).toBe(BUCKET_SCHEMAS[0]!.bucketId)
  for (const fn of FUNCTION_SCHEMAS) expect(fn.scopes).not.toContain('files.write')
})

it('uploads Letterheads and PDFs into the same bucket with only uploader permissions', async () => {
  vi.spyOn(Account.prototype, 'get').mockResolvedValue({ $id: SAMPLE_DOCTOR.userId } as Awaited<ReturnType<Account['get']>>)
  const upload = vi.spyOn(Storage.prototype, 'createFile').mockResolvedValue({ $id: 'new-file' } as Awaited<ReturnType<Storage['createFile']>>)
  const client = createAppwriteClient(endpoint, projectId)
  const image = new File([new Uint8Array([0x89])], 'letterhead.png', { type: 'image/png' })

  expect(await client.uploadLetterhead(image)).toBe('new-file')
  expect(await client.uploadPrescriptionPdf('appointment', 2, new Blob(['%PDF-1.4'], { type: 'application/pdf' }))).toBe('new-file')

  expect(upload.mock.calls[0]![0]).toMatchObject({
    bucketId: STORAGE_BUCKET_ID, permissions: ownerOnly(SAMPLE_DOCTOR.userId), file: image,
  })
  expect(upload.mock.calls[1]![0]).toMatchObject({
    bucketId: STORAGE_BUCKET_ID, permissions: doctorReadOnly(SAMPLE_DOCTOR.userId),
    file: { name: prescriptionPdfFileName('appointment', 2), type: 'application/pdf' },
  })
})

it('downloads both kinds of Doctor file from the shared bucket with the caller JWT', async () => {
  vi.spyOn(Account.prototype, 'createJWT').mockResolvedValue({ jwt: 'test-jwt' })
  const fetchFile = vi.fn<typeof fetch>(async () => new Response(new Uint8Array([0x89, 0x50])))
  vi.stubGlobal('fetch', fetchFile)
  const client = createAppwriteClient(endpoint, projectId)

  expect(await client.getLetterhead('image-id')).toMatchObject({ mimeType: 'image/png' })
  await client.downloadPrescriptionPdf('pdf-id')

  expect(fetchFile).toHaveBeenCalledTimes(2)
  for (const [index, fileId] of ['image-id', 'pdf-id'].entries()) {
    const [url, options] = fetchFile.mock.calls[index]!
    expect(String(url)).toContain(`/storage/buckets/${STORAGE_BUCKET_ID}/files/${fileId}/download`)
    expect(options).toEqual({ headers: { 'X-Appwrite-JWT': 'test-jwt' } })
  }
})

it('approves an immutable PDF and serves it only through the matching Patient request', async () => {
  const appointmentId = SAMPLE_APPOINTMENT_IDS.draftReady
  const metadata = {
    $id: 'pdf-id', name: prescriptionPdfFileName(appointmentId, 1), mimeType: 'application/pdf', sizeOriginal: 8,
    $permissions: doctorReadOnly(SAMPLE_DOCTOR.userId),
  } as Awaited<ReturnType<ServerStorage['getFile']>>
  const get = vi.spyOn(ServerStorage.prototype, 'getFile').mockResolvedValue(metadata)
  const update = vi.spyOn(ServerStorage.prototype, 'updateFile').mockRejectedValue(new Error('No file writes permitted'))
  const download = vi.spyOn(ServerStorage.prototype, 'getFileDownload').mockResolvedValue(new Uint8Array([1, 2]).buffer)
  const { files } = createData({ endpoint, projectId }, 'test-key')
  const world = createTestWorld()
  world.fakes.ports.files = files

  expect(await world.call(SAMPLE_DOCTOR, 'approve-prescription', {
    appointmentId, contentVersion: 1, pdfFileId: 'pdf-id',
  })).toMatchObject({ ok: true })
  expect(await world.call(SAMPLE_PATIENT, 'patient-get-prescription-pdf', { appointmentId })).toMatchObject({
    ok: true, data: { base64: 'AQI=' },
  })
  expect(await world.call(SAMPLE_OTHER_PATIENT, 'patient-get-prescription-pdf', { appointmentId })).toMatchObject({
    ok: false, error: { code: 'not_found' },
  })

  const ids = { bucketId: STORAGE_BUCKET_ID, fileId: 'pdf-id' }
  expect(get).toHaveBeenCalledExactlyOnceWith(ids)
  expect(update).not.toHaveBeenCalled()
  expect(download).toHaveBeenCalledExactlyOnceWith(ids)
})
