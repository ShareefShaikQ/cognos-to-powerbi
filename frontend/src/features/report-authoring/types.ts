export type PBIVisualType =
  | 'table'
  | 'matrix'
  | 'card'
  | 'pieChart'
  | 'donutChart'
  | 'columnChart'
  | 'barChart'
  | 'lineChart'
  | 'areaChart'
  | 'scatterChart'
  | 'treemap'
  | 'slicer'
  | 'map'
  | 'gauge'
  | 'kpi'
  | 'textbox'
  | 'image'
  | 'rectangle';

export type FieldRole = 'values' | 'axis' | 'legend' | 'rows' | 'columns' | 'tooltips';

export interface DesignerField {
  id: string;
  table: string;
  column: string;
  isMeasure: boolean;
  role: FieldRole;
  aggregation?: string;
}

export interface DesignerVisual {
  id: string;
  type: PBIVisualType;
  title: string;
  x: number;
  y: number;
  width: number;
  height: number;
  z: number;
  locked: boolean;
  hidden: boolean;
  fields: DesignerField[];
  sourceCognosVisualId?: string;
  imageUrl?: string;
  textContent?: string;
}

export interface DesignerPage {
  id: string;
  name: string;
  displayName: string;
  visuals: DesignerVisual[];
}

export interface DesignerReport {
  pages: DesignerPage[];
}

export const VISUAL_LIBRARY: { type: PBIVisualType; label: string; defaultWidth: number; defaultHeight: number; acceptsFields: boolean }[] = [
  { type: 'table', label: 'Table', defaultWidth: 420, defaultHeight: 260, acceptsFields: true },
  { type: 'matrix', label: 'Matrix', defaultWidth: 420, defaultHeight: 260, acceptsFields: true },
  { type: 'card', label: 'Card', defaultWidth: 200, defaultHeight: 120, acceptsFields: true },
  { type: 'pieChart', label: 'Pie', defaultWidth: 320, defaultHeight: 280, acceptsFields: true },
  { type: 'donutChart', label: 'Donut', defaultWidth: 320, defaultHeight: 280, acceptsFields: true },
  { type: 'columnChart', label: 'Column', defaultWidth: 380, defaultHeight: 280, acceptsFields: true },
  { type: 'barChart', label: 'Bar', defaultWidth: 380, defaultHeight: 280, acceptsFields: true },
  { type: 'lineChart', label: 'Line', defaultWidth: 380, defaultHeight: 280, acceptsFields: true },
  { type: 'areaChart', label: 'Area', defaultWidth: 380, defaultHeight: 280, acceptsFields: true },
  { type: 'scatterChart', label: 'Scatter', defaultWidth: 360, defaultHeight: 280, acceptsFields: true },
  { type: 'treemap', label: 'Treemap', defaultWidth: 360, defaultHeight: 280, acceptsFields: true },
  { type: 'slicer', label: 'Slicer', defaultWidth: 220, defaultHeight: 180, acceptsFields: true },
  { type: 'map', label: 'Map', defaultWidth: 380, defaultHeight: 300, acceptsFields: true },
  { type: 'gauge', label: 'Gauge', defaultWidth: 260, defaultHeight: 220, acceptsFields: true },
  { type: 'kpi', label: 'KPI', defaultWidth: 280, defaultHeight: 160, acceptsFields: true },
  { type: 'textbox', label: 'Textbox', defaultWidth: 260, defaultHeight: 80, acceptsFields: false },
  { type: 'image', label: 'Image', defaultWidth: 240, defaultHeight: 160, acceptsFields: false },
  { type: 'rectangle', label: 'Shape', defaultWidth: 180, defaultHeight: 120, acceptsFields: false },
];

/** Maps a Cognos visual type (from the backend's parsed /visuals payload) to a default Power BI visual type. */
export function mapCognosTypeToPbi(cognosType: string): PBIVisualType {
  const t = cognosType.toLowerCase();
  if (t.includes('crosstab') || t.includes('matrix')) return 'matrix';
  if (t.includes('table') || t.includes('list')) return 'table';
  if (t.includes('pie')) return 'pieChart';
  if (t.includes('donut')) return 'donutChart';
  if (t.includes('bar')) return 'barChart';
  if (t.includes('column')) return 'columnChart';
  if (t.includes('line')) return 'lineChart';
  if (t.includes('area')) return 'areaChart';
  if (t.includes('scatter')) return 'scatterChart';
  if (t.includes('map')) return 'map';
  if (t.includes('gauge')) return 'gauge';
  if (t.includes('singleton') || t.includes('card') || t.includes('kpi')) return 'card';
  return 'table';
}
