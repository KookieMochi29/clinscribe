import { Link } from 'react-router'
import { paths } from '../routes.ts'
import { Icon, Logo } from '../ui/index.ts'
import './public.css'

export function NotFound() {
  return (
    <div className="public-auth">
      <header className="public-auth-brand"><Link className="public-brand" to={paths.home}><Logo /></Link></header>
      <main className="public-auth-main">
        <div className="public-not-found">
          <h1>Page not found</h1>
          <p>This page may have moved, or the address may be incomplete.</p>
          <Link className="ui-button" to={paths.home}><Icon name="back" />Go to the start</Link>
        </div>
      </main>
    </div>
  )
}
