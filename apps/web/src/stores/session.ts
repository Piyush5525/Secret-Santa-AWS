import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface SessionState {
  token: string | null;
  /** ISO time the token stops working (12 hours after login). */
  expiresAt: string | null;
  email: string | null;
  /** Invite codes this device created, so the organizer can share the link again later. */
  inviteCodes: Record<string, string>;
  signIn: (token: string, expiresAt: string, email: string) => void;
  signOut: () => void;
  rememberInvite: (eventId: string, code: string) => void;
}

export const useSession = create<SessionState>()(
  persist(
    (set) => ({
      token: null,
      expiresAt: null,
      email: null,
      inviteCodes: {},
      signIn: (token, expiresAt, email) => set({ token, expiresAt, email }),
      signOut: () => set({ token: null, expiresAt: null }),
      rememberInvite: (eventId, code) => set((s) => ({ inviteCodes: { ...s.inviteCodes, [eventId]: code } })),
    }),
    { name: 'sss-session' },
  ),
);

/** A token that exists and has not expired. */
export function isSignedIn() {
  const { token, expiresAt } = useSession.getState();
  return !!token && (!expiresAt || new Date(expiresAt).getTime() > Date.now());
}

export function useSignedIn() {
  const token = useSession((s) => s.token);
  const expiresAt = useSession((s) => s.expiresAt);
  return !!token && (!expiresAt || new Date(expiresAt).getTime() > Date.now());
}
