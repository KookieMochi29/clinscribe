import type { AppointmentStatus } from '../../shared/domain/appointment.ts'
import { Icon } from './Icon.tsx'
import type { IconName } from './Icon.tsx'

const presentation = {
  awaiting_recording: ['neutral', 'clock', 'Not recorded'],
  transcript_saved: ['processing', 'check', 'Processing · Transcript saved'],
  drafting: ['processing', 'refresh', 'Processing'],
  draft_ready: ['draft', 'prescription', 'Draft'],
  edited_after_approval: ['draft', 'prescription', 'Draft · Needs approval again'],
  approved: ['approved', 'check', 'Approved'],
  draft_failed: ['failed', 'warning', 'Failed'],
} satisfies Record<AppointmentStatus, [string, IconName, string]>

export function StatusChip({ status }: { status: AppointmentStatus }) {
  const [tone, icon, label] = presentation[status]
  return <span className={`ui-chip ui-chip-${tone}`}><Icon name={icon} size={16} />{label}</span>
}
