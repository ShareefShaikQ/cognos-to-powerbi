// import type {
//   DesignerReport,
//   DesignerPage,
//   DesignerVisual,
//   DesignerField,
//   FieldRole,
// } from './types';
// import { mapCognosTypeToPbi } from './types';

// // ---- Shapes coming from the backend (response_shapers.py) ----
// interface ApiVisualField {
//   name: string;
//   role: 'dimension' | 'measure' | 'attribute';
// }

// interface ApiVisual {
//   id: string;
//   name: string;
//   type: string; // e.g. "clusteredColumn", "pie", "line", "table"
//   page: string | null;
//   query: string | null;
//   fields: ApiVisualField[]; // <-- FLAT array, not {category, series, values}
// }

// interface SemanticModelColumn {
//   name: string;
// }
// interface SemanticModelMeasure {
//   name: string;
// }
// interface SemanticModelTable {
//   name: string;
//   columns: SemanticModelColumn[];
//   measures: SemanticModelMeasure[];
// }
// interface SemanticModel {
//   tables: SemanticModelTable[];
// }

// /**
//  * Cross-references a flat {name, role} field (from the API) against the
//  * semantic model to find which table it lives in and whether it's a measure.
//  *
//  * Priorities search based on field.role so columns and measures with identical
//  * names are resolved accurately according to backend intent.
//  *
//  * Falls back to table: 'Unmapped' if not found in the model.
//  */
// function resolveTableAndMeasure(
//   field: ApiVisualField,
//   model: SemanticModel | undefined
// ): { table: string; column: string; isMeasure: boolean } {
//   if (model) {
//     for (const table of model.tables) {
//       if (field.role === 'measure') {
//         // Prefer measure match first when API explicitly tags role as 'measure'
//         const measureMatch = table.measures.find((m) => m.name === field.name);
//         if (measureMatch) {
//           return { table: table.name.trim(), column: measureMatch.name.trim(), isMeasure: true };
//         }
//         const columnMatch = table.columns.find((c) => c.name === field.name);
//         if (columnMatch) {
//           return { table: table.name.trim(), column: columnMatch.name.trim(), isMeasure: false };
//         }
//       } else {
//         // Prefer column match first when API tags role as 'dimension' or 'attribute'
//         const columnMatch = table.columns.find((c) => c.name === field.name);
//         if (columnMatch) {
//           return { table: table.name.trim(), column: columnMatch.name.trim(), isMeasure: false };
//         }
//         const measureMatch = table.measures.find((m) => m.name === field.name);
//         if (measureMatch) {
//           return { table: table.name.trim(), column: measureMatch.name.trim(), isMeasure: true };
//         }
//       }
//     }
//   }
//   return { table: 'Unmapped', column: field.name, isMeasure: field.role === 'measure' };
// }

// // DesignerField.role is the canvas-facing role (values/axis/legend/...),
// // separate from the Power BI addDataField role reportAuthoringSdk.ts computes
// // itself via getCandidateRoles().
// function resolveFieldRole(apiRole: ApiVisualField['role'], isMeasure: boolean): FieldRole {
//   if (isMeasure) return 'values';
//   if (apiRole === 'attribute') return 'columns';
//   return 'axis';
// }

// function resolveField(
//   field: ApiVisualField,
//   index: number,
//   visualId: string,
//   model: SemanticModel | undefined
// ): DesignerField {
//   const { table, column, isMeasure } = resolveTableAndMeasure(field, model);

//   console.log('[resolveField Inspection]', {
//     fieldName: field.name,
//     apiRole: field.role,
//     matchedAs: isMeasure ? 'measure' : 'column',
//     table,
//   });

//   return {
//     id: `${visualId}-field-${index}`,
//     table,
//     column,
//     isMeasure,
//     role: resolveFieldRole(field.role, isMeasure),
//   };
// }

// const GRID_COLS = 2;
// const CELL_WIDTH = 380;
// const CELL_HEIGHT = 280;
// const GRID_ORIGIN_X = 20;
// const GRID_ORIGIN_Y = 20;

// function layoutVisual(index: number): { x: number; y: number; width: number; height: number } {
//   return {
//     x: GRID_ORIGIN_X + (index % GRID_COLS) * CELL_WIDTH,
//     y: GRID_ORIGIN_Y + Math.floor(index / GRID_COLS) * CELL_HEIGHT,
//     width: CELL_WIDTH - 20,
//     height: CELL_HEIGHT - 20,
//   };
// }

// /** Creates an empty single-page DesignerReport, e.g. for a fresh canvas session. */
// export function createBlankReport(): DesignerReport {
//   const page: DesignerPage = {
//     id: 'page-1',
//     name: 'Page1',
//     displayName: 'Page 1',
//     visuals: [],
//   };
//   return { pages: [page] };
// }

// export function buildDesignerReportFromCognos(
//   visuals: ApiVisual[],
//   model: SemanticModel | undefined
// ): DesignerReport {
//   const designerVisuals: DesignerVisual[] = visuals.map((v, i) => {
//     const { x, y, width, height } = layoutVisual(i);
//     return {
//       id: v.id,
//       type: mapCognosTypeToPbi(v.type),
//       title: v.name,
//       x,
//       y,
//       width,
//       height,
//       z: i,
//       locked: false,
//       hidden: false,
//       fields: (v.fields ?? []).map((f, fi) => resolveField(f, fi, v.id, model)),
//       sourceCognosVisualId: v.id,
//     };
//   });

//   const page: DesignerPage = {
//     id: 'page-1',
//     name: 'Page1',
//     displayName: 'Page 1',
//     visuals: designerVisuals,
//   };

//   return { pages: [page] };
// }


import type {
  DesignerReport,
  DesignerPage,
  DesignerVisual,
  DesignerField,
  FieldRole,
} from './types';
import { mapCognosTypeToPbi } from './types';

// ---- Shapes coming from the backend (response_shapers.py) ----
interface ApiVisualField {
  name: string;
  role: 'dimension' | 'measure' | 'attribute';
}

interface ApiVisual {
  id: string;
  name: string;
  type: string; // e.g. "clusteredColumn", "pie", "line", "table"
  page: string | null;
  query: string | null;
  fields: ApiVisualField[]; // <-- FLAT array, not {category, series, values}
}

interface SemanticModelColumn {
  name: string;
}
interface SemanticModelMeasure {
  name: string;
}
interface SemanticModelTable {
  name: string;
  columns: SemanticModelColumn[];
  measures: SemanticModelMeasure[];
}
interface SemanticModel {
  tables: SemanticModelTable[];
}

/**
 * Cross-references a flat {name, role} field (from the API) against the
 * semantic model to find which table it lives in and whether it's a measure.
 *
 * Priorities search based on field.role so columns and measures with identical
 * names are resolved accurately according to backend intent.
 *
 * Falls back to table: 'Unmapped' if not found in the model.
 */
function resolveTableAndMeasure(
  field: ApiVisualField,
  model: SemanticModel | undefined
): { table: string; column: string; isMeasure: boolean } {
  if (model) {
    for (const table of model.tables) {
      if (field.role === 'measure') {
        // Prefer measure match first when API explicitly tags role as 'measure'
        const measureMatch = table.measures.find((m) => m.name === field.name);
        if (measureMatch) {
          return { table: table.name.trim(), column: measureMatch.name.trim(), isMeasure: true };
        }
        const columnMatch = table.columns.find((c) => c.name === field.name);
        if (columnMatch) {
          return { table: table.name.trim(), column: columnMatch.name.trim(), isMeasure: false };
        }
      } else {
        // Prefer column match first when API tags role as 'dimension' or 'attribute'
        const columnMatch = table.columns.find((c) => c.name === field.name);
        if (columnMatch) {
          return { table: table.name.trim(), column: columnMatch.name.trim(), isMeasure: false };
        }
        const measureMatch = table.measures.find((m) => m.name === field.name);
        if (measureMatch) {
          return { table: table.name.trim(), column: measureMatch.name.trim(), isMeasure: true };
        }
      }
    }
  }
  return { table: 'Unmapped', column: field.name, isMeasure: field.role === 'measure' };
}

// DesignerField.role is the canvas-facing role (values/axis/legend/...),
// separate from the Power BI addDataField role reportAuthoringSdk.ts computes
// itself via getCandidateRoles().
function resolveFieldRole(apiRole: ApiVisualField['role'], isMeasure: boolean): FieldRole {
  if (isMeasure) return 'values';
  if (apiRole === 'attribute') return 'columns';
  return 'axis';
}

function resolveField(
  field: ApiVisualField,
  index: number,
  visualId: string,
  model: SemanticModel | undefined
): DesignerField {
  const { table, column, isMeasure } = resolveTableAndMeasure(field, model);

  console.log('[resolveField Inspection]', {
    fieldName: field.name,
    apiRole: field.role,
    matchedAs: isMeasure ? 'measure' : 'column',
    table,
  });

  return {
    id: `${visualId}-field-${index}`,
    table,
    column,
    isMeasure,
    role: resolveFieldRole(field.role, isMeasure),
  };
}

const GRID_COLS = 2;
const CELL_WIDTH = 380;
const CELL_HEIGHT = 280;
const GRID_ORIGIN_X = 20;
const GRID_ORIGIN_Y = 20;

// ---- Prompt filters (Cognos ?pYear?/?pRegion?/?pCategory? style prompts) ----
// Cognos prompts are interactive "pick a value, report re-runs filtered to
// it" controls (<selectValue>). The direct Power BI equivalent is a Slicer
// visual bound to the same column. Without this, a migrated report has NO
// filtering mechanism at all: every visual aggregates across the ENTIRE
// table, so the numbers will never match a Cognos screenshot that was
// taken with prompts selected (e.g. Year=2023, Region=Middle East,
// Category=Electronics) -- that's the "data is mismatching" / "only shows
// after selecting the filter in Cognos" symptom.
export interface PromptFilterInput {
  name: string;
  table?: string;
  column?: string;
}

const SLICER_WIDTH = 220;
const SLICER_HEIGHT = 90;
const SLICER_GAP = 20;

function layoutSlicer(index: number): { x: number; y: number; width: number; height: number } {
  return {
    x: GRID_ORIGIN_X + index * (SLICER_WIDTH + SLICER_GAP),
    y: GRID_ORIGIN_Y,
    width: SLICER_WIDTH,
    height: SLICER_HEIGHT,
  };
}

/** Builds one Slicer DesignerVisual per resolved prompt filter. Filters
 * that never resolved to a table/column (backend couldn't parse the
 * detailFilter expression) are skipped rather than creating a broken,
 * unbound slicer. */
function buildPromptSlicers(promptFilters: PromptFilterInput[] | undefined): DesignerVisual[] {
  if (!promptFilters || promptFilters.length === 0) return [];
  return promptFilters
    .filter((p): p is Required<PromptFilterInput> => Boolean(p.table && p.column))
    .map((p, i) => {
      const { x, y, width, height } = layoutSlicer(i);
      return {
        id: `prompt-slicer-${p.name}`,
        type: 'slicer',
        title: p.name,
        x,
        y,
        width,
        height,
        z: 1000 + i, // above the chart grid, doesn't matter much since they don't overlap
        locked: false,
        hidden: false,
        fields: [
          {
            id: `prompt-slicer-${p.name}-field-0`,
            table: p.table,
            column: p.column,
            isMeasure: false,
            role: 'axis',
          },
        ],
      } as DesignerVisual;
    });
}

function layoutVisual(index: number, rowOffsetY: number): { x: number; y: number; width: number; height: number } {
  return {
    x: GRID_ORIGIN_X + (index % GRID_COLS) * CELL_WIDTH,
    y: rowOffsetY + Math.floor(index / GRID_COLS) * CELL_HEIGHT,
    width: CELL_WIDTH - 20,
    height: CELL_HEIGHT - 20,
  };
}

/** Creates an empty single-page DesignerReport, e.g. for a fresh canvas session. */
export function createBlankReport(): DesignerReport {
  const page: DesignerPage = {
    id: 'page-1',
    name: 'Page1',
    displayName: 'Page 1',
    visuals: [],
  };
  return { pages: [page] };
}

export function buildDesignerReportFromCognos(
  visuals: ApiVisual[],
  model: SemanticModel | undefined,
  promptFilters?: PromptFilterInput[]
): DesignerReport {
  const slicers = buildPromptSlicers(promptFilters);
  // Push the chart grid down below the slicer row (if any) so the two
  // don't overlap on the canvas.
  const chartRowOffsetY = slicers.length > 0 ? GRID_ORIGIN_Y + SLICER_HEIGHT + SLICER_GAP : GRID_ORIGIN_Y;

  const designerVisuals: DesignerVisual[] = visuals.map((v, i) => {
    const { x, y, width, height } = layoutVisual(i, chartRowOffsetY);
    return {
      id: v.id,
      type: mapCognosTypeToPbi(v.type),
      title: v.name,
      x,
      y,
      width,
      height,
      z: i,
      locked: false,
      hidden: false,
      fields: (v.fields ?? []).map((f, fi) => resolveField(f, fi, v.id, model)),
      sourceCognosVisualId: v.id,
    };
  });

  const page: DesignerPage = {
    id: 'page-1',
    name: 'Page1',
    displayName: 'Page 1',
    visuals: [...slicers, ...designerVisuals],
  };

  return { pages: [page] };
}