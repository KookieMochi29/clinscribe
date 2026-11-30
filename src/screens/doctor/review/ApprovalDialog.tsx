import { Dialog, Icon } from '../../../ui/index.ts'

/** Confirmation wraps the editor's existing save, PDF, upload and Approval call. */
export function ApprovalDialog({ open, patientName, patientEmail, busy, disabled, onDismiss, onConfirm }: {
  open: boolean
  patientName: string
  patientEmail: string
  busy: boolean
  disabled: boolean
  onDismiss: () => void
  onConfirm: () => void
}) {
  return (
    <Dialog open={open} title="Approve this prescription?" onDismiss={onDismiss}>
      <div className="review-approval-dialog">
        <p>Approval makes this prescription and the Patient summary visible to:</p>
        <div className="review-recipient"><strong>{patientName}</strong><span>{patientEmail}</span></div>
        <p>Check every medicine name and dose yourself, from your own knowledge of the visit.</p>
        <p className="account-hint">Your edits will be saved first. ClinScribe sends no message to the Patient.</p>
        {busy && <p className="ui-alert ui-info" role="status">Preparing the PDF and confirming Approval…</p>}
        <div className="review-dialog-actions">
          <button type="button" className="ui-button-secondary" onClick={onDismiss} disabled={busy} autoFocus>
            Go back and review
          </button>
          <button type="button" onClick={onConfirm} disabled={disabled}>
            <Icon name="check" />{busy ? 'Approving…' : 'Approve and share'}
          </button>
        </div>
      </div>
    </Dialog>
  )
}
