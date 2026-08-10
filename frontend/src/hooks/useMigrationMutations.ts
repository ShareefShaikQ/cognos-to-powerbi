import { useMutation, useQueryClient } from '@tanstack/react-query';
import { migrationService } from '../services/migrationService';
import { queryKeys } from './queryKeys';
import type { ExportRequest } from '../types/api';
import type { DesignerReport } from '../features/report-authoring/types';

export function useUploadMigration() {
  return useMutation({
    mutationFn: ({ file, onProgress }: { file: File; onProgress?: (pct: number) => void }) =>
      migrationService.upload(file, onProgress),
  });
}

export function useRunMigration() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (migrationId: string) => migrationService.runMigration(migrationId),
    onSuccess: (_data, migrationId) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.summary(migrationId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.semanticModel(migrationId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.visuals(migrationId) });
    },
  });
}

export function useGenerateReport() {
  return useMutation({
    mutationFn: ({ migrationId, report }: { migrationId: string; report: DesignerReport }) =>
      migrationService.generateReport(migrationId, report),
  });
}

export function useExportProject() {
  return useMutation({
    mutationFn: (request: ExportRequest) => migrationService.exportProject(request),
  });
}
