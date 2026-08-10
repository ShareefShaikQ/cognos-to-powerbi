/**
 * The backend's exact field-naming convention (camelCase vs snake_case) isn't
 * specified by the API contract in the brief, so every normalizer here reads
 * both variants defensively and falls back to sane defaults instead of
 * throwing. If your backend uses different field names, this is the single
 * place to adjust.
 */
import type { MigrationSummary, MigrationStageState, MigrationWarning, PromptParameter, StageStatus } from '../types/migration';
import type { SemanticModel, SemanticTable, SemanticColumn, SemanticMeasure, SemanticRelationship, SemanticPartition } from '../types/semanticModel';
import type { CognosVisual, ReportLayout } from '../types/visuals';
import type { HealthResponse } from '../types/api';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Raw = Record<string, any>;

function pick<T>(obj: Raw, keys: string[], fallback: T): T {
  for (const k of keys) {
    if (obj?.[k] !== undefined && obj[k] !== null) return obj[k] as T;
  }
  return fallback;
}

export function normalizeMigrationSummary(raw: Raw, fallbackId: string): MigrationSummary {
  const complexity = pick<Raw>(raw, ['complexity_breakdown', 'complexityBreakdown'], {});
  const stagesRaw = pick<Raw[]>(raw, ['stages', 'pipeline', 'pipeline_stages'], []);
  const warningsRaw = pick<Raw[]>(raw, ['warnings', 'issues'], []);
  const paramsRaw = pick<Raw[]>(raw, ['prompt_parameters', 'promptParameters', 'parameters'], []);

  return {
    migrationId: pick(raw, ['migration_id', 'migrationId', 'id'], fallbackId),
    reportName: pick(raw, ['report_name', 'reportName', 'name'], 'Untitled report'),
    package: pick(raw, ['package', 'package_name', 'packageName'], '—'),
    createdAt: pick(raw, ['created_at', 'createdAt', 'timestamp'], new Date().toISOString()),
    status: pick<StageStatus>(raw, ['status'], 'complete'),
    totalQueries: pick(raw, ['total_queries', 'totalQueries', 'queries'], 0),
    totalTables: pick(raw, ['total_tables', 'totalTables', 'tables'], 0),
    totalMeasures: pick(raw, ['total_measures', 'totalMeasures', 'measures'], 0),
    totalVisuals: pick(raw, ['total_visuals', 'totalVisuals', 'visuals'], 0),
    ruleMappedCount: pick(raw, ['rule_mapped', 'ruleMapped', 'rule_mapped_count'], 0),
    aiMappedCount: pick(raw, ['ai_mapped', 'aiMapped', 'ai_mapped_count'], 0),
    needsReviewCount: pick(raw, ['needs_review', 'needsReview', 'needs_review_count'], 0),
    complexItemsCount: pick(raw, ['complex_items', 'complexItems', 'complex_items_count'], 0),
    complexityBreakdown: {
      simple: pick(complexity, ['simple'], 0),
      moderate: pick(complexity, ['moderate'], 0),
      complex: pick(complexity, ['complex'], 0),
      veryComplex: pick(complexity, ['very_complex', 'veryComplex'], 0),
    },
    promptParameters: paramsRaw.map((p, i): PromptParameter => ({
      // Backend now sends objects ({name, table, column, ...}) from
      // response_shapers._shape_prompt_parameters. Older/synthetic
      // payloads may still send bare strings -- keep that working too
      // instead of collapsing every param to "param_0", "param_1", ...
      name: typeof p === 'string' ? p : pick(p, ['name'], `param_${i}`),
      type: typeof p === 'string' ? 'text' : pick(p, ['type'], 'text'),
      defaultValue: typeof p === 'string' ? undefined : pick(p, ['default_value', 'defaultValue'], undefined),
      required: typeof p === 'string' ? true : pick(p, ['required'], false),
      table: typeof p === 'string' ? undefined : pick(p, ['table'], undefined),
      column: typeof p === 'string' ? undefined : pick(p, ['column'], undefined),
    })),
    warnings: warningsRaw.map((w, i): MigrationWarning => ({
      id: pick(w, ['id'], `warning_${i}`),
      severity: pick(w, ['severity'], 'warning'),
      message: pick(w, ['message', 'text'], 'Unspecified warning'),
      source: pick(w, ['source'], undefined),
    })),
    stages: stagesRaw.map((s): MigrationStageState => ({
      stage: pick(s, ['stage', 'name'], 'upload'),
      status: pick(s, ['status'], 'pending'),
      detail: pick(s, ['detail', 'message'], undefined),
      updatedAt: pick(s, ['updated_at', 'updatedAt'], undefined),
    })),
    raw,
  };
}

export function normalizeSemanticModel(raw: Raw): SemanticModel {
  const tablesRaw = pick<Raw[]>(raw, ['tables'], []);
  const relationshipsRaw = pick<Raw[]>(raw, ['relationships'], []);

  const tables: SemanticTable[] = tablesRaw.map((t): SemanticTable => ({
    name: pick(t, ['name'], 'Table'),
    isHidden: pick(t, ['is_hidden', 'isHidden', 'hidden'], false),
    columns: pick<Raw[]>(t, ['columns'], []).map((c): SemanticColumn => ({
      name: pick(c, ['name'], 'Column'),
      dataType: pick(c, ['data_type', 'dataType', 'type'], 'string'),
      sourceColumn: pick(c, ['source_column', 'sourceColumn'], undefined),
      isHidden: pick(c, ['is_hidden', 'isHidden', 'hidden'], false),
      formatString: pick(c, ['format_string', 'formatString'], undefined),
      summarizeBy: pick(c, ['summarize_by', 'summarizeBy'], undefined),
    })),
    measures: pick<Raw[]>(t, ['measures'], []).map((m): SemanticMeasure => ({
      name: pick(m, ['name'], 'Measure'),
      expression: pick(m, ['expression', 'dax'], ''),
      formatString: pick(m, ['format_string', 'formatString'], undefined),
      isHidden: pick(m, ['is_hidden', 'isHidden', 'hidden'], false),
      description: pick(m, ['description'], undefined),
    })),
    partitions: pick<Raw[]>(t, ['partitions'], []).map((p): SemanticPartition => ({
      name: pick(p, ['name'], 'Partition'),
      mode: pick(p, ['mode'], 'import'),
      source: pick(p, ['source', 'query', 'm', 'power_query'], ''),
    })),
  }));

  const relationships: SemanticRelationship[] = relationshipsRaw.map((r, i): SemanticRelationship => ({
    id: pick(r, ['id'], `rel_${i}`),
    fromTable: pick(r, ['from_table', 'fromTable'], ''),
    fromColumn: pick(r, ['from_column', 'fromColumn'], ''),
    toTable: pick(r, ['to_table', 'toTable'], ''),
    toColumn: pick(r, ['to_column', 'toColumn'], ''),
    crossFilterDirection: pick(r, ['cross_filter_direction', 'crossFilterDirection'], 'single'),
    isActive: pick(r, ['is_active', 'isActive'], true),
    cardinality: pick(r, ['cardinality'], undefined),
  }));

  return {
    name: pick(raw, ['name', 'model_name'], 'Semantic Model'),
    compatibilityLevel: pick(raw, ['compatibility_level', 'compatibilityLevel'], undefined),
    tables,
    relationships,
  };
}

export function normalizeVisuals(raw: Raw[]): CognosVisual[] {
  return (raw ?? []).map((v, i): CognosVisual => ({
    id: pick(v, ['id'], `visual_${i}`),
    name: pick(v, ['name', 'title'], `Visual ${i + 1}`),
    type: pick(v, ['type', 'visual_type'], 'table'),
    page: pick(v, ['page', 'page_name'], undefined),
    query: pick(v, ['query'], undefined),
    fields: pick<Raw[]>(v, ['fields'], []).map((f) => ({
      name: pick(f, ['name'], ''),
      role: pick(f, ['role'], 'dimension'),
      dataType: pick(f, ['data_type', 'dataType'], undefined),
      aggregation: pick(f, ['aggregation'], undefined),
    })),
    x: pick(v, ['x'], undefined),
    y: pick(v, ['y'], undefined),
    width: pick(v, ['width'], undefined),
    height: pick(v, ['height'], undefined),
    complexity: pick(v, ['complexity'], undefined),
    mappingSource: pick(v, ['mapping_source', 'mappingSource'], undefined),
  }));
}

export function normalizeReportLayout(raw: Raw): ReportLayout {
  const pagesRaw = pick<Raw[]>(raw, ['pages'], []);
  return {
    pages: pagesRaw.map((p, i) => ({
      name: pick(p, ['name'], `page_${i}`),
      displayName: pick(p, ['display_name', 'displayName', 'name'], `Page ${i + 1}`),
      visuals: normalizeVisuals(pick<Raw[]>(p, ['visuals'], [])),
    })),
  };
}

export function normalizeHealth(raw: Raw): HealthResponse {
  return {
    status: pick(raw, ['status'], 'ok'),
    blobStorage: pick(raw, ['blob_storage', 'blobStorage'], 'unknown'),
    powerBi: pick(raw, ['power_bi', 'powerBi'], 'unknown'),
    version: pick(raw, ['version'], undefined),
    checkedAt: new Date().toISOString(),
  };
}
