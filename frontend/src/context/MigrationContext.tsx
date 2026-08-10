import { createContext, useContext, useCallback, useMemo, useState, type ReactNode } from 'react';
import type { MigrationListEntry } from '../types/migration';

const ACTIVE_KEY = 'migration-console.active-migration';
const RECENT_KEY = 'migration-console.recent-migrations';
const MAX_RECENT = 12;

function readRecent(): MigrationListEntry[] {
  try {
    const raw = window.localStorage.getItem(RECENT_KEY);
    return raw ? (JSON.parse(raw) as MigrationListEntry[]) : [];
  } catch {
    return [];
  }
}

interface MigrationContextValue {
  activeMigrationId: string | null;
  setActiveMigrationId: (id: string | null) => void;
  recentMigrations: MigrationListEntry[];
  recordMigration: (entry: MigrationListEntry) => void;
}

const MigrationContext = createContext<MigrationContextValue | undefined>(undefined);

export function MigrationProvider({ children }: { children: ReactNode }) {
  const [activeMigrationId, setActiveMigrationIdState] = useState<string | null>(
    () => window.localStorage.getItem(ACTIVE_KEY)
  );
  const [recentMigrations, setRecentMigrations] = useState<MigrationListEntry[]>(readRecent);

  const setActiveMigrationId = useCallback((id: string | null) => {
    if (id) window.localStorage.setItem(ACTIVE_KEY, id);
    else window.localStorage.removeItem(ACTIVE_KEY);
    setActiveMigrationIdState(id);
  }, []);

  const recordMigration = useCallback((entry: MigrationListEntry) => {
    setRecentMigrations((prev) => {
      const next = [entry, ...prev.filter((m) => m.migrationId !== entry.migrationId)].slice(0, MAX_RECENT);
      window.localStorage.setItem(RECENT_KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  const value = useMemo(
    () => ({ activeMigrationId, setActiveMigrationId, recentMigrations, recordMigration }),
    [activeMigrationId, setActiveMigrationId, recentMigrations, recordMigration]
  );

  return <MigrationContext.Provider value={value}>{children}</MigrationContext.Provider>;
}

export function useMigrationContext() {
  const ctx = useContext(MigrationContext);
  if (!ctx) throw new Error('useMigrationContext must be used within MigrationProvider');
  return ctx;
}
