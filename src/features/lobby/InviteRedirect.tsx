import { Navigate, useSearchParams } from 'react-router-dom';
import type { ReactNode } from 'react';

/** Invite links look like /?invite=CODE; send them to the join page. Otherwise show the landing page. */
export default function InviteRedirect({ children }: { children: ReactNode }) {
  const [params] = useSearchParams();
  const code = params.get('invite');
  return code ? <Navigate to={`/join/${encodeURIComponent(code)}`} replace /> : <>{children}</>;
}
