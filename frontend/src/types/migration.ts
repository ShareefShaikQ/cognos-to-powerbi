export type MigrationStage =
  | 'upload'
  | 'parse'
  | 'complexity'
  | 'rule_mapping'
  | 'ai_mapping'
  | 'semantic_model'
  | 'report'
  | 'export';

export type StageStatus = 'pending' | 'in_progress' | 'complete' | 'failed';

export interface MigrationStageState {
  stage: MigrationStage;
  status: StageStatus;
  detail?: string;
  updatedAt?: string;
}

export interface ComplexityBreakdown {
  simple: number;
  moderate: number;
  complex: number;
  veryComplex: number;
}

export interface PromptParameter {
  name: string;
  type: string;
  defaultValue?: string;
  required: boolean;
  /** Semantic-model table/column this Cognos prompt (e.g. ?pYear?) actually
   * filters, resolved by the backend from the detailFilter expression.
   * Undefined when the backend couldn't resolve a binding (malformed
   * filter) -- callers should treat that param as unmapped, not build a
   * slicer for it. */
  table?: string;
  column?: string;
}

export interface MigrationWarning {
  id: string;
  severity: 'info' | 'warning' | 'error';
  message: string;
  source?: string;
}

export interface MigrationSummary {
  migrationId: string;
  reportName: string;
  package: string;
  createdAt: string;
  status: StageStatus;
  totalQueries: number;
  totalTables: number;
  totalMeasures: number;
  totalVisuals: number;
  ruleMappedCount: number;
  aiMappedCount: number;
  needsReviewCount: number;
  complexItemsCount: number;
  complexityBreakdown: ComplexityBreakdown;
  promptParameters: PromptParameter[];
  warnings: MigrationWarning[];
  stages: MigrationStageState[];
  /** Full untouched payload from the backend, kept for the raw JSON viewer. */
  raw: Record<string, unknown>;
}

export interface MigrationListEntry {
  migrationId: string;
  reportName: string;
  package?: string;
  createdAt: string;
  status: StageStatus;
}
