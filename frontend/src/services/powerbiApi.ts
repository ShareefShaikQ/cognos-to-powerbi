import axios from 'axios';
import { getBackendUrl, normalizeApiError } from './httpClient';

const TOKEN_KEY = 'pbi_access_token';
const EMAIL_KEY = 'pbi_user_email';
const AUTH_TIME_KEY = 'pbi_auth_time';
const AUTH_FRESH_MS = 60 * 60 * 1000; // 1 hour, matches backend session max_age

export function getStoredPbiToken(): string | null {
  return window.localStorage.getItem(TOKEN_KEY);
}

export function storePbiAuth(accessToken: string, userEmail?: string) {
  window.localStorage.setItem(TOKEN_KEY, accessToken);
  if (userEmail) window.localStorage.setItem(EMAIL_KEY, userEmail);
  window.sessionStorage.setItem(AUTH_TIME_KEY, Date.now().toString());
}

export function clearPbiAuth() {
  window.localStorage.removeItem(TOKEN_KEY);
  window.localStorage.removeItem(EMAIL_KEY);
  window.sessionStorage.removeItem(AUTH_TIME_KEY);
}

export function isPbiAuthFresh(): boolean {
  const t = window.sessionStorage.getItem(AUTH_TIME_KEY);
  return Boolean(t) && Date.now() - parseInt(t as string, 10) < AUTH_FRESH_MS;
}

// Separate axios instance (rather than the shared httpClient) because every
// Power BI call needs the delegated bearer token attached, and calls made
// with credentials:true so the session-cookie fallback also works.
const pbiClient = axios.create({ withCredentials: true, timeout: 60_000 });

pbiClient.interceptors.request.use((config) => {
  config.baseURL = getBackendUrl();
  const token = getStoredPbiToken();
  if (token) {
    config.headers = config.headers ?? {};
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export interface PowerBIWorkspace {
  id: string;
  name: string;
}

/** Mirrors DesignerField -- sent as-is so the backend can pull real values
 * out of Blob (see blob_data_reader.py) instead of the frontend guessing. */
export interface DeployFieldBinding {
  table: string;
  column: string;
  isMeasure: boolean;
  role: string;
  aggregation?: string;
}

export interface DeployVisualPayload {
  chart_type: string;
  chart_name: string;
  /** Real field bindings -- preferred. The backend resolves these against
   * Blob-stored data. Omit `value`/`data` when `fields` is present. */
  fields?: DeployFieldBinding[];
  /** Legacy/fallback path: pre-computed value or data, used only when a
   * visual has no bound fields (e.g. nothing dragged onto it yet) or the
   * backend couldn't resolve `fields` against Blob. */
  value?: number;
  data?: Record<string, unknown>;
  x_axis_column?: string;
  y_axis_columns?: string[];
}

export interface DeployRequest {
  migration_id?: string;
  report_name: string;
  target_workspace_id: string;
  visuals: DeployVisualPayload[];
  detected_structure?: Record<string, unknown>;
}

export interface DeployResult {
  status: string;
  report_id: string;
  dataset_id: string;
  workspace_id: string;
  embed_url: string;
  embed_token: string | null;
  embed_mode: 'edit' | 'view';
  edit_url: string;
  webUrl: string;
  rows_pushed?: { fact_generic: number; fact_visual_points: number };
}

export const powerbiApi = {
  async getLoginUrl(): Promise<string> {
    const { data } = await pbiClient.get('/auth/login');
    if (!data.login_url) throw new Error('No login URL received from backend');
    return data.login_url as string;
  },

  async checkAuth(): Promise<boolean> {
    try {
      await pbiClient.get('/auth/me');
      return true;
    } catch {
      return false;
    }
  },

  async listWorkspaces(): Promise<PowerBIWorkspace[]> {
    const { data } = await pbiClient.get('/powerbi/workspaces');
    return (data.workspaces ?? []).map((ws: { id: string; name?: string; displayName?: string }) => ({
      id: ws.id,
      name: ws.name || ws.displayName || 'Unnamed workspace',
    }));
  },

  async createWorkspace(name: string): Promise<PowerBIWorkspace> {
    const { data } = await pbiClient.post('/powerbi/workspaces', { name });
    return { id: data.workspace_id ?? data.id, name: data.name ?? name };
  },

  async deploy(request: DeployRequest): Promise<DeployResult> {
    const { data } = await pbiClient.post('/powerbi/clone-and-preview-to-workspace', request);
    return data as DeployResult;
  },

  async refreshEmbedToken(args: { workspace_id: string; report_id: string; dataset_id?: string }): Promise<{ embed_token: string; embed_mode: 'edit' | 'view' }> {
    const { data } = await pbiClient.post('/powerbi/refresh-embed-token', args);
    return data;
  },
};

export { normalizeApiError };
