import { useQuery } from '@tanstack/react-query';
import { migrationService } from '../services/migrationService';
import { queryKeys } from './queryKeys';

export function useMigrationSummary(migrationId: string | null) {
  return useQuery({
    queryKey: queryKeys.summary(migrationId ?? ''),
    queryFn: () => migrationService.getMigrationSummary(migrationId as string),
    enabled: Boolean(migrationId),
  });
}

export function useSemanticModel(migrationId: string | null) {
  return useQuery({
    queryKey: queryKeys.semanticModel(migrationId ?? ''),
    queryFn: () => migrationService.getSemanticModel(migrationId as string),
    enabled: Boolean(migrationId),
  });
}

export function useReportLayout(migrationId: string | null) {
  return useQuery({
    queryKey: queryKeys.reportLayout(migrationId ?? ''),
    queryFn: () => migrationService.getReportLayout(migrationId as string),
    enabled: Boolean(migrationId),
  });
}

export function useCognosVisuals(migrationId: string | null) {
  return useQuery({
    queryKey: queryKeys.visuals(migrationId ?? ''),
    queryFn: () => migrationService.getVisuals(migrationId as string),
    enabled: Boolean(migrationId),
  });
}
