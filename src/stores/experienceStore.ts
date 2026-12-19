import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface ExperienceState {
  /** In-app override on top of the OS prefers-reduced-motion setting. */
  reducedMotion: boolean;
  muted: boolean;
  setReducedMotion: (v: boolean) => void;
  toggleMuted: () => void;
}

export const useExperienceStore = create<ExperienceState>()(
  persist(
    (set) => ({
      reducedMotion: false,
      muted: true,
      setReducedMotion: (reducedMotion) => set({ reducedMotion }),
      toggleMuted: () => set((s) => ({ muted: !s.muted })),
    }),
    { name: 'sss-experience' },
  ),
);
