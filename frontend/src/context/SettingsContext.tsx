import { createContext, useContext, useCallback, useMemo, useState, type ReactNode } from 'react';
import { getBackendUrl, setBackendUrl as persistBackendUrl } from '../services/httpClient';

const AZURE_KEY = 'migration-console.azure-config';
const DEV_MODE_KEY = 'migration-console.dev-mode';

export interface AzureStorageConfig {
  accountName: string;
  containerName: string;
  sasToken: string;
}

function readAzureConfig(): AzureStorageConfig {
  try {
    const raw = window.localStorage.getItem(AZURE_KEY);
    if (!raw) return { accountName: '', containerName: '', sasToken: '' };
    return JSON.parse(raw) as AzureStorageConfig;
  } catch {
    return { accountName: '', containerName: '', sasToken: '' };
  }
}

interface SettingsContextValue {
  backendUrl: string;
  setBackendUrl: (url: string) => void;
  azureConfig: AzureStorageConfig;
  setAzureConfig: (config: AzureStorageConfig) => void;
  developerMode: boolean;
  setDeveloperMode: (value: boolean) => void;
}

const SettingsContext = createContext<SettingsContextValue | undefined>(undefined);

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [backendUrl, setBackendUrlState] = useState(getBackendUrl());
  const [azureConfig, setAzureConfigState] = useState<AzureStorageConfig>(readAzureConfig());
  const [developerMode, setDeveloperModeState] = useState(window.localStorage.getItem(DEV_MODE_KEY) === 'true');

  const setBackendUrl = useCallback((url: string) => {
    persistBackendUrl(url);
    setBackendUrlState(url);
  }, []);

  const setAzureConfig = useCallback((config: AzureStorageConfig) => {
    window.localStorage.setItem(AZURE_KEY, JSON.stringify(config));
    setAzureConfigState(config);
  }, []);

  const setDeveloperMode = useCallback((value: boolean) => {
    window.localStorage.setItem(DEV_MODE_KEY, String(value));
    setDeveloperModeState(value);
  }, []);

  const value = useMemo(
    () => ({ backendUrl, setBackendUrl, azureConfig, setAzureConfig, developerMode, setDeveloperMode }),
    [backendUrl, setBackendUrl, azureConfig, setAzureConfig, developerMode, setDeveloperMode]
  );

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings() {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error('useSettings must be used within SettingsProvider');
  return ctx;
}
