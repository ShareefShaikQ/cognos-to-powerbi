export interface SemanticColumn {
  name: string;
  dataType: string;
  sourceColumn?: string;
  isHidden: boolean;
  formatString?: string;
  summarizeBy?: string;
}

export interface SemanticMeasure {
  name: string;
  expression: string;
  formatString?: string;
  isHidden: boolean;
  description?: string;
}

export interface SemanticPartition {
  name: string;
  mode: string;
  source: string;
}

export interface SemanticTable {
  name: string;
  isHidden: boolean;
  columns: SemanticColumn[];
  measures: SemanticMeasure[];
  partitions: SemanticPartition[];
}

export type CrossFilterDirection = 'single' | 'both';

export interface SemanticRelationship {
  id: string;
  fromTable: string;
  fromColumn: string;
  toTable: string;
  toColumn: string;
  crossFilterDirection: CrossFilterDirection;
  isActive: boolean;
  cardinality?: string;
}

export interface SemanticModel {
  name: string;
  compatibilityLevel?: number;
  tables: SemanticTable[];
  relationships: SemanticRelationship[];
}
