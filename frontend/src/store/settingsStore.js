// Modified by the Folia project, 2026-12-31. See CHANGES.
/* Folia local edition • modified 2026-12-30 • see CHANGES */
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export const useSettingsStore = create(
  persist(
    (set) => ({
      theme: 'light', visual: false, spell: false, suggest: true, family: 'DM Mono',
      setPref: (key,value) => set({[key]:value}),
      fontSize: 14,
      wordWrap: true,
      autoCompile: false,
      // When a compile needs a package that is not installed: 'ask' | 'always' | 'never'
      missingPackages: 'never',
      
      setTheme: (theme) => set({ theme }),
      setFontSize: (fontSize) => set({ fontSize }),
      setWordWrap: (wordWrap) => set({ wordWrap }),
      setAutoCompile: (autoCompile) => set({ autoCompile }),
      setMissingPackages: (missingPackages) => set({ missingPackages }),
    }),
    {
      name: 'texowl-settings', // localStorage unique key
    }
  )
);
