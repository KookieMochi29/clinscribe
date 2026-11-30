import { useEffect, useRef, useState } from 'react'
import type { ChangeEvent } from 'react'
import { data } from '../../../data/index.ts'
import { Icon } from '../../../ui/index.ts'
import { LETTERHEAD_MAX_MB, readLetterhead } from './form.ts'

interface Props {
  /** The Letterhead in the saved profile, if any. */
  savedFileId: string | null
  /** A newly chosen image, uploaded when the profile is saved. */
  chosen: File | null
  onChoose(file: File | null): void
  /** True while a picked image is being checked, during which saving would leave it out. */
  onChecking(checking: boolean): void
  /** From the form, when saving needs a Letterhead. */
  error?: string
  /** The same checked image can appear on the live prescription template. */
  onPreview?(url: string | undefined): void
}

type Preview = { url: string } | { failed: true } | null

export function LetterheadField({ savedFileId, chosen, onChoose, onChecking, error, onPreview }: Props) {
  const [checking, setChecking] = useState(false)
  const [preview, setPreview] = useState<Preview>(null)
  const [rejected, setRejected] = useState('')
  const latestPick = useRef(0)

  useEffect(() => {
    onPreview?.(preview && 'url' in preview ? preview.url : undefined)
  }, [preview, onPreview])

  useEffect(() => {
    let cancelled = false
    let url: string | undefined
    async function load() {
      let image: Blob | null = chosen
      if (!image && savedFileId) {
        const { bytes, mimeType } = await data.getLetterhead(savedFileId)
        image = new Blob([new Uint8Array(bytes)], { type: mimeType })
      }
      if (cancelled || !image) return
      url = URL.createObjectURL(image)
      setPreview({ url })
    }
    setPreview(null)
    load().catch(() => !cancelled && setPreview({ failed: true }))
    return () => {
      cancelled = true
      if (url) URL.revokeObjectURL(url)
    }
  }, [chosen, savedFileId])

  async function pick(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget
    const picked = input.files?.[0]
    if (!picked) return
    const pickNumber = ++latestPick.current
    setRejected('')
    markChecking(true)
    const checked = await checkImage(picked)
    // Checking takes a moment, so ignore an image the Doctor has since replaced.
    if (pickNumber !== latestPick.current) return
    markChecking(false)
    // Cleared so that picking the same file again is noticed.
    input.value = ''
    if (checked.ok) onChoose(checked.file)
    else setRejected(checked.error)
  }

  function markChecking(value: boolean) {
    setChecking(value)
    onChecking(value)
  }

  const problem = rejected || error

  return (
    <fieldset className="profile-letterhead">
      <legend>Letterhead</legend>
      <p className="account-hint" id="letterhead-hint">
        The image shown at the top of every Prescription. PNG or JPEG, up to {LETTERHEAD_MAX_MB} MB.
      </p>
      {preview && 'url' in preview && (
        <div className="profile-letterhead-image">
          <img className="account-letterhead" src={preview.url} alt="Your Letterhead" />
        </div>
      )}
      {!preview && (savedFileId || chosen) && !checking && <p role="status" className="account-hint">Loading letterhead…</p>}
      {!savedFileId && !chosen && !preview && (
        <div className="profile-letterhead-empty"><Icon name="prescription" size={28} /><span>Your clinic, at the top of every page.</span></div>
      )}
      {preview && 'failed' in preview && (
        <p className="account-error ui-alert ui-error">Could not show your saved Letterhead. You can choose it again.</p>
      )}
      {checking && (
        <p role="status" className="account-hint">
          Checking the image…
        </p>
      )}
      {chosen && <p className="account-hint">New image chosen. Save to keep it.</p>}
      <label className="profile-file-label" htmlFor="profile-letterhead-file">
        {savedFileId || chosen ? 'Replace the image' : 'Choose an image'}
        <input
          type="file"
          id="profile-letterhead-file"
          accept="image/png,image/jpeg"
          aria-describedby={`letterhead-hint${problem ? ' letterhead-error' : ''}`}
          aria-invalid={problem ? true : undefined}
          onChange={pick}
        />
      </label>
      {problem && (
        <p id="letterhead-error" role="alert" className="account-error ui-alert ui-error">
          {problem}
        </p>
      )}
    </fieldset>
  )
}

async function checkImage(picked: File): ReturnType<typeof readLetterhead> {
  try {
    const read = await readLetterhead(picked)
    if (!read.ok || (await opensAsImage(read.file))) return read
    return { ok: false, error: 'This image could not be opened. Choose another one.' }
  } catch {
    return { ok: false, error: 'This file could not be read. Choose it again.' }
  }
}

/** A file can start like an image and still be broken, which would spoil every PDF. */
async function opensAsImage(file: File) {
  try {
    const bitmap = await createImageBitmap(file)
    bitmap.close()
    return true
  } catch {
    return false
  }
}
