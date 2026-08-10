import { httpClient } from './httpClient';
import {
  normalizeMigrationSummary,
  normalizeSemanticModel,
  normalizeVisuals,
  normalizeReportLayout,
  normalizeHealth,
} from './normalize';
import type { MigrationSummary } from '../types/migration';
import type { SemanticModel } from '../types/semanticModel';
import type { CognosVisual, ReportLayout } from '../types/visuals';
import type {
  HealthResponse,
  UploadResponse,
  RunMigrationResponse,
  GenerateReportResponse,
  ExportRequest,
  ExportResponse,
} from '../types/api';
import type { DesignerReport } from '../features/report-authoring/types';

export const migrationService = {
  async health(): Promise<HealthResponse> {
    const { data } = await httpClient.get('/health');
    return normalizeHealth(data);
  },

  async upload(file: File, onProgress?: (pct: number) => void): Promise<UploadResponse> {
    const form = new FormData();
    form.append('file', file);
    const { data } = await httpClient.post('/upload', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
      onUploadProgress: (evt) => {
        if (onProgress && evt.total) onProgress(Math.round((evt.loaded / evt.total) * 100));
      },
    });
    return {
      migrationId: data.migration_id ?? data.migrationId ?? data.id,
      fileName: data.file_name ?? data.fileName ?? file.name,
      reportName: data.report_name ?? data.reportName,
      package: data.package,
      uploadedAt: data.uploaded_at ?? data.uploadedAt ?? new Date().toISOString(),
    };
  },

  async runMigration(migrationId: string): Promise<RunMigrationResponse> {
    const { data } = await httpClient.post('/run-migration', { migration_id: migrationId });
    return {
      migrationId: data.migration_id ?? data.migrationId ?? migrationId,
      status: data.status ?? 'complete',
      message: data.message,
    };
  },

  async getMigrationSummary(migrationId: string): Promise<MigrationSummary> {
    const { data } = await httpClient.get('/migration-summary', { params: { migration_id: migrationId } });
    return normalizeMigrationSummary(data, migrationId);
  },

  async getSemanticModel(migrationId: string): Promise<SemanticModel> {
    const { data } = await httpClient.get('/semantic-model', { params: { migration_id: migrationId } });
    return normalizeSemanticModel(data);
  },

  async getReportLayout(migrationId: string): Promise<ReportLayout> {
    const { data } = await httpClient.get('/report-layout', { params: { migration_id: migrationId } });
    return normalizeReportLayout(data);
  },

  async getVisuals(migrationId: string): Promise<CognosVisual[]> {
    const { data } = await httpClient.get('/visuals', { params: { migration_id: migrationId } });
    return normalizeVisuals(Array.isArray(data) ? data : (data.visuals ?? []));
  },

  async generateReport(migrationId: string, report?: DesignerReport): Promise<GenerateReportResponse> {
    const { data } = await httpClient.post('/generate-report', {
      migration_id: migrationId,
      ...(report && { report }),
    });
    return {
      migrationId: data.migration_id ?? data.migrationId ?? migrationId,
      status: data.status ?? 'complete',
      reportLayout: data.report_layout ?? data.reportLayout,
    };
  },

  async exportProject(request: ExportRequest): Promise<ExportResponse> {
    const { data } = await httpClient.post('/export', {
      migration_id: request.migrationId,
      include_semantic_model: request.includeSemanticModel,
      include_report: request.includeReport,
      upload_to_blob: request.uploadToBlob,
    });
    return {
      migrationId: data.migration_id ?? data.migrationId ?? request.migrationId,
      fileName: data.file_name ?? data.fileName,
      downloadUrl: data.download_url ?? data.downloadUrl ?? `/download/${data.file_name ?? data.fileName}`,
      sizeBytes: data.size_bytes ?? data.sizeBytes,
      blobUrl: data.blob_url ?? data.blobUrl,
    };
  },

  downloadUrl(fileName: string): string {
    const base = httpClient.defaults.baseURL?.replace(/\/$/, '') ?? '';
    return `${base}/download/${encodeURIComponent(fileName)}`;
  },
};