import { useEffect, useRef, useState } from 'react'
import { isReleased } from '../../shared/domain/appointment.ts'
import { prescriptionPdfFileName } from '../../shared/pdf.ts'
import type { PrescriptionDownloadProps } from '../../shared/pdf.ts'
import { data } from '../data/index.ts'
import { Icon } from '../ui/index.ts'

/** The Doctor's download of the stored PDF: the file recorded with the Approval, never a new build. */
export function PrescriptionDownload({ appointment }: PrescriptionDownloadProps) {
  if (!isReleased(appointment)) return null
  const { id, contentVersion, pdfFileId } = appointment
  // Keyed, so that an edit or another Approval drops any download still on its way.
  return (
    <DownloadButton
      key={`${id}:${pdfFileId}`}
      fileId={pdfFileId!}
      fileName={prescriptionPdfFileName(id, contentVersion)}
    />
  )
}

function DownloadButton({ fileId, fileName }: { fileId: string; fileName: string }) {
  const [state, setState] = useState<'idle' | 'downloading' | 'failed'>('idle')
  const isMounted = useRef(false)
  useEffect(() => {
    isMounted.current = true
    return () => {
      isMounted.current = false
    }
  }, [])

  async function download() {
    setState('downloading')
    try {
      const pdf = await data.downloadPrescriptionPdf(fileId)
      if (!isMounted.current) return
      saveFile(pdf, fileName)
      setState('idle')
    } catch {
      if (isMounted.current) setState('failed')
    }
  }

  return (
    <div className="review-download">
      <button type="button" onClick={download} disabled={state === 'downloading'}>
        <Icon name="download" />{state === 'downloading' ? 'Downloading…' : 'Download PDF'}
      </button>
      {state === 'downloading' && <p role="status">Downloading the approved PDF…</p>}
      {state === 'failed' && <p role="alert">Could not download the PDF. Check your connection and try again.</p>}
    </div>
  )
}

function saveFile(file: Blob, fileName: string) {
  const url = URL.createObjectURL(file)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  link.click()
  // Some browsers read the file after the click returns.
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}
