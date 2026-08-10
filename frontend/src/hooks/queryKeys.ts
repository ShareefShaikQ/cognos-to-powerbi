export const queryKeys = {
  health: ['health'] as const,
  summary: (id: string) => ['migration-summary', id] as const,
  semanticModel: (id: string) => ['semantic-model', id] as const,
  reportLayout: (id: string) => ['report-layout', id] as const,
  visuals: (id: string) => ['visuals', id] as const,
};
