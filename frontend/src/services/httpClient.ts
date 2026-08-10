import axios, { AxiosError, type AxiosInstance } from 'axios';

const BACKEND_URL_KEY = 'migration-console.backend-url';

function readStoredBackendUrl(): string {
  if (typeof window === 'undefined') return '';
  return window.localStorage.getItem(BACKEND_URL_KEY) ?? '';
}

export function getBackendUrl(): string {
  return readStoredBackendUrl() || (import.meta.env.VITE_API_BASE_URL as string) || 'http://localhost:8000';
}

export function setBackendUrl(url: string) {
  window.localStorage.setItem(BACKEND_URL_KEY, url);
  httpClient.defaults.baseURL = url;
}

export const httpClient: AxiosInstance = axios.create({
  baseURL: getBackendUrl(),
  timeout: 60_000,
});

export interface NormalizedApiError {
  message: string;
  status?: number;
  code?: string;
}

export function normalizeApiError(error: unknown): NormalizedApiError {
  if (axios.isAxiosError(error)) {
    const err = error as AxiosError<{ message?: string; detail?: string; code?: string }>;
    const backendMessage = err.response?.data?.message ?? err.response?.data?.detail;
    if (err.code === 'ECONNABORTED') {
      return { message: 'The backend took too long to respond. It may still be processing your request.', code: 'TIMEOUT' };
    }
    if (!err.response) {
      return { message: `Could not reach the backend at ${getBackendUrl()}. Check the URL in Settings and confirm the API is running.`, code: 'NETWORK' };
    }
    return {
      message: backendMessage || err.message || 'The backend returned an error.',
      status: err.response.status,
      code: err.response.data?.code,
    };
  }
  if (error instanceof Error) return { message: error.message };
  return { message: 'An unknown error occurred.' };
}
