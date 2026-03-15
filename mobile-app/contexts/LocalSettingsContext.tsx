import React, { createContext, useContext, type ReactNode } from 'react';
import { useLocalSettings } from '@/hooks/useLocalSettings';

type LocalSettingsValue = ReturnType<typeof useLocalSettings>;

export const LocalSettingsContext = createContext<LocalSettingsValue | undefined>(undefined);

export function LocalSettingsProvider({ children }: { children: ReactNode }) {
  const value = useLocalSettings();
  return (
    <LocalSettingsContext.Provider value={value}>
      {children}
    </LocalSettingsContext.Provider>
  );
}

export function useLocalSettingsContext(): LocalSettingsValue {
  const ctx = useContext(LocalSettingsContext);
  if (!ctx) {
    throw new Error('useLocalSettingsContext must be used within LocalSettingsProvider');
  }
  return ctx;
}
