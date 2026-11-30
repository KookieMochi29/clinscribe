import type { ReactNode } from 'react'
import { NavLink, useLocation } from 'react-router'
import { paths } from '../routes.ts'
import { Icon } from './Icon.tsx'
import type { IconName } from './Icon.tsx'
import { Logo } from './Brand.tsx'

const destinations: ReadonlyArray<[string, IconName, string]> = [
  ['Dashboard', 'dashboard', paths.dashboard],
  ['Visits', 'visits', paths.appointmentList],
  ['Patients', 'patients', paths.patients],
  ['Prescriptions', 'prescription', paths.prescriptions],
  ['Settings', 'settings', paths.settings],
]

interface ShellProps {
  email: string
  onSignOut: () => void
  signOutError: string
  children: ReactNode
}

function DoctorNavigation({ onSignOut }: Pick<ShellProps, 'onSignOut'>) {
  return (
    <>
      <nav className="ui-nav" aria-label="Doctor">
        {destinations.map(([label, icon, to]) => (
          <NavLink key={to} to={to}><Icon name={icon} />{label}</NavLink>
        ))}
      </nav>
      <button type="button" className="ui-signout" onClick={onSignOut}><Icon name="logout" />Sign out</button>
    </>
  )
}

export function DoctorShell({ email, doctorName, onSignOut, signOutError, children }: ShellProps & { doctorName?: string }) {
  const { pathname } = useLocation()
  const initials = doctorName?.replace(/^dr\.?\s+/i, '').split(/\s+/u).filter((part) => /^\p{L}/u.test(part))
    .filter((_, index, parts) => index === 0 || index === parts.length - 1)
    .map((part) => Array.from(part)[0]).join('').toLocaleUpperCase()
  return (
    <div className="ui-doctor-shell">
      <a className="ui-skip" href="#workspace">Skip to content</a>
      <header className="ui-topbar">
        <Logo />
        <div className="ui-identity">
          {initials && <span className="ui-avatar" aria-hidden="true">{initials}</span>}
          <span>{doctorName && <strong>{doctorName}</strong>}<span>{email}</span></span>
        </div>
        {!doctorName && <button type="button" className="ui-button-quiet" onClick={onSignOut}>Sign out</button>}
      </header>
      {signOutError && <p className="ui-alert ui-error" role="alert">{signOutError}</p>}
      {doctorName && (
        <details className="ui-mobile-nav" key={pathname}>
          <summary><Icon name="menu" />Menu</summary>
          <DoctorNavigation onSignOut={onSignOut} />
        </details>
      )}
      <div className={doctorName ? 'ui-shell-body ui-with-sidebar' : 'ui-shell-body'}>
        {doctorName && <aside className="ui-sidebar"><DoctorNavigation onSignOut={onSignOut} /></aside>}
        <div id="workspace" tabIndex={-1} className="ui-content">{children}</div>
      </div>
    </div>
  )
}

export function PatientShell({ email, onSignOut, signOutError, children }: ShellProps) {
  return (
    <div className="ui-patient-shell">
      <header className="ui-patient-bar">
        <Logo />
        <button type="button" className="ui-button-quiet" onClick={onSignOut}>Sign out</button>
      </header>
      {signOutError && <p className="ui-alert ui-error" role="alert">{signOutError}</p>}
      <div className="ui-patient-identity">{email}</div>
      {children}
    </div>
  )
}
