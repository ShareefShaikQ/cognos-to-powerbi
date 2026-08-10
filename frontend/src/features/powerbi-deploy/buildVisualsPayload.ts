import type { DeployVisualPayload } from '../../services/powerbiApi';
import type { ReportLayout } from '../../types/visuals';
import type { DesignerReport, DesignerVisual } from '../report-authoring/types';

/**
 * The backend's push-dataset only understands a handful of chart_type
 * strings (kpi, bar/column, line/area, pie/donut, scatter, funnel,
 * histogram, table) -- see powerbi_router.build_rows_for_powerbi on the
 * backend. Everything else is dropped there rather than erroring, so it's
 * fine to be permissive here.
 */
function toBackendChartType(pbiType: string): string {
  const t = pbiType.toLowerCase();
  if (t.includes('pie')) return 'pie';
  if (t.includes('donut')) return 'donut';
  if (t.includes('bar')) return 'bar';
  if (t.includes('column')) return 'column';
  if (t.includes('line')) return 'line';
  if (t.includes('area')) return 'area';
  if (t.includes('scatter')) return 'scatter';
  if (t.includes('card') || t.includes('kpi')) return 'kpi';
  if (t.includes('table') || t.includes('matrix')) return 'table';
  return 'kpi';
}

/**
 * Preferred path: send the visual's real field bindings (table/column/role/
 * aggregation, exactly as the report-authoring canvas captured them) and
 * let the backend resolve real values against Blob -- see
 * blob_data_reader.resolve_visual_data() on the backend. No numbers are
 * invented in the browser anymore.
 */
function realDataFor(visual: DesignerVisual, backendType: string): DeployVisualPayload {
  const fields = visual.fields
    .filter((f) => f.table && f.column)
    .map((f) => ({
      table: f.table,
      column: f.column,
      isMeasure: f.isMeasure,
      role: f.role,
      aggregation: f.aggregation,
    }));

  if (fields.length > 0) {
    return { chart_type: backendType, chart_name: visual.title, fields };
  }

  // Nothing bound yet (empty visual dropped on canvas) -- send a minimal
  // placeholder so the report still renders a shape instead of erroring.
  // This only fires for genuinely empty visuals; anything with real field
  // bindings goes through the `fields` path above and gets real numbers.
  if (backendType === 'kpi') {
    return { chart_type: 'kpi', chart_name: visual.title, value: 0 };
  }
  if (backendType === 'table') {
    return { chart_type: 'table', chart_name: visual.title, data: { rows: [] } };
  }
  if (backendType === 'pie' || backendType === 'donut') {
    return { chart_type: backendType, chart_name: visual.title, data: { labels: [], values: [] } };
  }
  if (backendType === 'scatter') {
    return { chart_type: 'scatter', chart_name: visual.title, data: { x: [], y: [] } };
  }
  return { chart_type: backendType, chart_name: visual.title, data: { x: [], series: {} } };
}

/** Preferred source: the hand-arranged report authoring canvas, since it's
 * what the user actually configured (visual types + field bindings) before
 * clicking Deploy. */
export function visualsFromDesignerReport(report: DesignerReport): DeployVisualPayload[] {
  const visuals: DeployVisualPayload[] = [];
  for (const page of report.pages) {
    for (const visual of page.visuals) {
      if (visual.type === 'textbox' || visual.type === 'image' || visual.type === 'rectangle') continue;
      const backendType = toBackendChartType(visual.type);
      visuals.push(realDataFor(visual, backendType));
    }
  }
  return visuals;
}

/** The parsed Cognos layout doesn't carry a `table` per field (Cognos
 * queries aren't scoped to our merged semantic model's table names), so we
 * default to the one shared fact table -- see master_semantic_model.json /
 * FACT_TABLE_NAME. Update this if/when the model has more than one table. */
const DEFAULT_SEMANTIC_TABLE = 'Fact_SalesData';

/** Fallback: no designer canvas saved yet -- derive straight from the
 * parsed Cognos report layout instead, still sending real field bindings
 * (not fabricated numbers) so the backend can resolve real values. */
export function visualsFromReportLayout(layout: ReportLayout): DeployVisualPayload[] {
  const visuals: DeployVisualPayload[] = [];
  for (const page of layout.pages) {
    for (const v of page.visuals) {
      const backendType = toBackendChartType(v.type);
      const fields = v.fields
        .filter((f) => f.name)
        .map((f) => ({
          table: DEFAULT_SEMANTIC_TABLE,
          column: f.name,
          isMeasure: f.role === 'measure',
          role: f.role === 'measure' ? 'values' : 'axis',
          aggregation: f.aggregation,
        }));

      if (fields.length > 0) {
        visuals.push({ chart_type: backendType, chart_name: v.name, fields });
      } else if (backendType === 'kpi') {
        visuals.push({ chart_type: 'kpi', chart_name: v.name, value: 0 });
      } else {
        visuals.push({ chart_type: backendType, chart_name: v.name, data: { x: [], series: {} } });
      }
    }
  }
  return visuals;
}
