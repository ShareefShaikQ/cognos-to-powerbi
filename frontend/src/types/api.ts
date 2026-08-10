export interface HealthResponse {
  status: 'ok' | 'degraded' | 'down';
  blobStorage: 'connected' | 'disconnected' | 'unknown';
  powerBi: 'connected' | 'disconnected' | 'unknown';
  version?: string;
  checkedAt: string;
}

export interface UploadResponse {
  migrationId: string;
  fileName: string;
  reportName?: string;
  package?: string;
  uploadedAt: string;
}

export interface RunMigrationResponse {
  migrationId: string;
  status: 'in_progress' | 'complete' | 'failed';
  message?: string;
}

export interface GenerateReportResponse {
  migrationId: string;
  status: 'complete' | 'failed';
  reportLayout?: unknown;
}

export interface ExportRequest {
  migrationId: string;
  includeSemanticModel: boolean;
  includeReport: boolean;
  uploadToBlob: boolean;
}

export interface ExportResponse {
  migrationId: string;
  fileName: string;
  downloadUrl: string;
  sizeBytes?: number;
  blobUrl?: string;
}

export interface ApiErrorPayload {
  message: string;
  code?: string;
  details?: unknown;
}
