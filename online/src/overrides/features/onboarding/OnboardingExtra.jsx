import { useSession } from '@app/lib/session.jsx'
import { SignOut } from '../../../account.jsx'

export const OnboardingExtra = () => <div className="mt-8 border-t pt-5"><p className="mb-3 text-muted">Signed in as <span className="break-words">{useSession().user.email}</span>.</p><SignOut /></div>
