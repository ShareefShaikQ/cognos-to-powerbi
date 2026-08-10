import { useQuery } from '@tanstack/react-query';
import { migrationService } from '../services/migrationService';
import { queryKeys } from './queryKeys';

export function useHealth() {
  return useQuery({
    queryKey: queryKeys.health,
    queryFn: migrationService.health,
    refetchInterval: 30_000,
    retry: 1,
  });
}
