export type CognosVisualType =
  | 'table'
  | 'crosstab'
  | 'list'
  | 'pie'
  | 'bar'
  | 'column'
  | 'line'
  | 'area'
  | 'scatter'
  | 'map'
  | 'gauge'
  | 'singleton'
  | string;

export type CognosFieldRole = 'dimension' | 'measure' | 'filter' | 'attribute' | string;

export interface CognosVisualField {
  name: string;
  role: CognosFieldRole;
  dataType?: string;
  aggregation?: string;
}

export interface CognosVisual {
  id: string;
  name: string;
  type: CognosVisualType;
  page?: string;
  query?: string;
  fields: CognosVisualField[];
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  complexity?: 'simple' | 'moderate' | 'complex' | 'very_complex';
  mappingSource?: 'rule' | 'ai' | 'unmapped';
}

export interface ReportLayoutPage {
  name: string;
  displayName: string;
  visuals: CognosVisual[];
}

export interface ReportLayout {
  pages: ReportLayoutPage[];
}
