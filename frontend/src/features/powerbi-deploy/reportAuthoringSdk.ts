// import 'powerbi-report-authoring';
// import type {
//   DesignerReport,
//   DesignerVisual,
//   DesignerField,
//   PBIVisualType,
// } from '../report-authoring/types';

// const PBI_VISUAL_TYPE: Record<PBIVisualType, string> = {
//   table: 'tableEx',
//   matrix: 'matrix',
//   card: 'card',
//   pieChart: 'pieChart',
//   donutChart: 'donutChart',
//   columnChart: 'clusteredColumnChart',
//   barChart: 'clusteredBarChart',
//   lineChart: 'lineChart',
//   areaChart: 'areaChart',
//   scatterChart: 'scatterChart',
//   treemap: 'treemap',
//   slicer: 'slicer',
//   map: 'map',
//   gauge: 'gauge',
//   kpi: 'kpi',
//   textbox: 'textbox',
//   image: 'image',
//   rectangle: 'basicShape',
// };

// function fieldToTarget(field: DesignerField): Record<string, unknown> {
//   if (field.isMeasure) {
//     return {
//       $schema: 'http://powerbi.com/product/schema#measure',
//       table: field.table,
//       measure: field.column,
//     };
//   }
//   return {
//     $schema: 'http://powerbi.com/product/schema#column',
//     table: field.table,
//     column: field.column,
//   };
// }

// function fieldToColumnAggrTarget(field: DesignerField, aggregationFunction = 'Sum'): Record<string, unknown> {
//   return {
//     $schema: 'http://powerbi.com/product/schema#columnAggr',
//     table: field.table,
//     column: field.column,
//     aggregationFunction,
//   };
// }

// function field_isMeasureTargets(field: DesignerField): Record<string, unknown>[] {
//   if (!field.isMeasure) {
//     return [fieldToTarget(field)];
//   }
//   return [fieldToTarget(field), fieldToColumnAggrTarget(field, 'Sum')];
// }

// interface VisualDataRole {
//   name: string;
//   kind: 'Grouping' | 'Measure' | 'GroupingOrMeasure' | 0 | 1 | 2;
//   displayName?: string;
// }

// type NormalizedKind = 'Grouping' | 'Measure' | 'GroupingOrMeasure' | 'Unknown';

// function normalizeKind(kind: VisualDataRole['kind']): NormalizedKind {
//   if (kind === 0 || kind === 'Grouping') return 'Grouping';
//   if (kind === 1 || kind === 'Measure') return 'Measure';
//   if (kind === 2 || kind === 'GroupingOrMeasure') return 'GroupingOrMeasure';
//   return 'Unknown';
// }

// async function getRealDataRoles(visual: any): Promise<VisualDataRole[]> {
//   try {
//     const capabilities = await visual.getCapabilities();
//     return (capabilities?.dataRoles ?? []) as VisualDataRole[];
//   } catch (err) {
//     console.error('[reportAuthoringSdk] getCapabilities() failed:', err);
//     return [];
//   }
// }

// function pickCandidateRoles(dataRoles: VisualDataRole[], field: DesignerField): string[] {
//   const wantKind: NormalizedKind = field.isMeasure ? 'Measure' : 'Grouping';
//   const exact = dataRoles.filter((r) => normalizeKind(r.kind) === wantKind).map((r) => r.name);
//   const flexible = dataRoles.filter((r) => normalizeKind(r.kind) === 'GroupingOrMeasure').map((r) => r.name);
//   return [...exact, ...flexible];
// }

// export interface ApplyResult {
//   applied: number;
//   skipped: { visual: string; reason: string }[];
// }

// export async function applyDesignerReportToEmbed(
//   report: any,
//   designerReport: DesignerReport
// ): Promise<ApplyResult> {
//   const result: ApplyResult = { applied: 0, skipped: [] };
//   let page: any = null;
//   const createdVisualNames: string[] = [];

//   try {
//     const pages = await report.getPages();
//     console.info(
//       '[reportAuthoringSdk] All pages:',
//       pages.map((p: any) => ({ name: p.name, displayName: p.displayName, isActive: p.isActive }))
//     );
//     page = pages.find((p: any) => p.isActive) ?? pages[0];
//     if (!page) {
//       result.skipped.push({ visual: '(all)', reason: 'Report has no active pages' });
//       return result;
//     }

//     try {
//       if (typeof page.setActive === 'function') {
//         await page.setActive();
//         console.info(
//           `[reportAuthoringSdk] Activated page "${page.name}" before creating visuals.`
//         );
//       }
//     } catch (err) {
//       console.warn('[reportAuthoringSdk] Could not activate page before creation:', err);
//     }

//     console.info(`[reportAuthoringSdk] Applying visuals to page "${page.name}" (displayName: "${page.displayName}")`);

//     const targetVisuals: DesignerVisual[] = designerReport.pages[0]?.visuals ?? [];
//     console.info(`[reportAuthoringSdk] Found ${targetVisuals.length} visual(s) to apply.`);

//     for (const dv of targetVisuals) {
//       const pbiType = PBI_VISUAL_TYPE[dv.type] ?? 'tableEx';

//       console.log(`[Field Inspection] Raw fields for visual "${dv.title}":`, dv.fields);

//       const usableFields = dv.fields.filter((f) => f.table !== 'Unmapped' && Boolean(f.column));

//       if (usableFields.length === 0) {
//         console.warn(`[reportAuthoringSdk] Skipping "${dv.title}": No valid fields mapped. Inspect dv.fields above.`);
//         result.skipped.push({ visual: dv.title, reason: 'No valid fields mapped' });
//         continue;
//       }

//       try {
//         console.info(`[reportAuthoringSdk] Creating visual "${dv.title}" (${pbiType})`);

//         const { visual } = await page.createVisual(
//           pbiType,
//           {
//             x: dv.x,
//             y: dv.y,
//             z: dv.z,
//             width: dv.width,
//             height: dv.height,
//             // FIX: Power BI defaults newly-created visuals to
//             // VisualContainerDisplayMode.Hidden (mode: 1) unless told
//             // otherwise. Every visual we create was coming back as
//             // Hidden, which is why the model was correct but the
//             // canvas stayed blank. Explicitly force Visible (mode: 0).
//             displayState: { mode: 0 },
//           },
//           false
//         );

//         console.log(
//           `[VISIBILITY CHECK] "${dv.title}" layout right after createVisual:`,
//           JSON.stringify(visual?.layout)
//         );

//         if (visual?.name) {
//           createdVisualNames.push(visual.name);
//         }

//         console.log(
//           `[VERIFY] Created visual "${dv.title}"`,
//           {
//             type: pbiType,
//             x: dv.x,
//             y: dv.y,
//             width: dv.width,
//             height: dv.height,
//             visualName: visual?.name,
//           }
//         );

//         const visualsAfterCreate = await page.getVisuals();
//         console.log(
//           `[VERIFY] Page now contains ${visualsAfterCreate.length} visual(s):`,
//           visualsAfterCreate.map((v: any) => ({
//             name: v.name,
//             type: v.type,
//             title: v.title,
//           }))
//         );

//         const dataRoles = await getRealDataRoles(visual);
//         console.info(
//           `[reportAuthoringSdk] "${dv.title}" real data roles:`,
//           dataRoles.map((r) => `${r.name} [raw kind=${JSON.stringify(r.kind)} -> ${normalizeKind(r.kind)}]`)
//         );

//         const roleIndex = new Map<string, number>();
//         let anyFieldBound = false;

//         for (const f of usableFields) {
//           const candidateRoles = pickCandidateRoles(dataRoles, f);
//           if (candidateRoles.length === 0) {
//             console.error(
//               `[reportAuthoringSdk] "${dv.title}": no ${f.isMeasure ? 'Measure' : 'Grouping'} role found in capabilities for field "${f.column}".`
//             );
//           }
//           let bound = false;

//           for (const role of candidateRoles) {
//             const index = roleIndex.get(role) ?? 0;
//             const targetsToTry: Record<string, unknown>[] = field_isMeasureTargets(f);
//             let boundThisRole = false;

//             for (const target of targetsToTry) {
//               console.log('[TARGET]', {
//                 field: f.column,
//                 table: f.table,
//                 isMeasure: f.isMeasure,
//                 schema: target.$schema,
//                 target,
//               });

//               for (const withIndex of [true, false]) {
//                 try {
//                   if (withIndex) {
//                     await visual.addDataField(role, target, index);
//                   } else {
//                     await visual.addDataField(role, target);
//                   }
//                   roleIndex.set(role, index + 1);
//                   anyFieldBound = true;
//                   bound = true;
//                   boundThisRole = true;
//                   console.info(
//                     `[reportAuthoringSdk] Bound field "${f.table}"["${f.column}"] to role "${role}" ` +
//                     `via ${target.$schema} (${withIndex ? `index ${index}` : 'no explicit index'})`
//                   );
//                   break;
//                 } catch (err) {
//                   console.error(
//                     `[SDK ERROR${withIndex ? '' : ' - Retry'}] Role=${role}, Field=${f.table}.${f.column}, ` +
//                     `Schema=${target.$schema}`,
//                     err
//                   );
//                 }
//               }

//               if (boundThisRole) break;
//             }

//             if (boundThisRole) break;
//           }

//           if (!bound) {
//             console.error(
//               `[reportAuthoringSdk] "${dv.title}": Rejected field "${f.table}"["${f.column}"] across all candidate roles:`,
//               candidateRoles
//             );
//           }
//         }

//         if (anyFieldBound) {
//           result.applied += 1;
//         } else {
//           result.skipped.push({ visual: dv.title, reason: 'All fields rejected by visual schema' });
//         }
//       } catch (err) {
//         console.error(`[reportAuthoringSdk] Error creating visual "${dv.title}":`, err);
//         result.skipped.push({
//           visual: dv.title,
//           reason: err instanceof Error ? err.message : 'createVisual failed',
//         });
//       }
//     }
//   } catch (err) {
//     console.error('[reportAuthoringSdk] Fatal error during layout application:', err);
//   }

//   if (result.applied > 0) {
//     try {
//       if (page) {
//         console.info('[VERIFY] Visuals before save:', await page.getVisuals());
//       }

//       // ---------------------------------------------------------
//       // FIX: FORCE ALL CREATED VISUALS VISIBLE
//       // ---------------------------------------------------------
//       // Every visual we create is coming back with
//       // displayState.mode = 1 (Hidden). Microsoft's own docs show
//       // that visibility is meant to be set explicitly via
//       // report.updateSettings() with a custom layout, not assumed
//       // from createVisual(). Force Visible (mode: 0) for every
//       // visual we just created, on the page we created them on,
//       // before saving.
//       if (page && createdVisualNames.length > 0) {
//         try {
//           const visualsLayout: Record<string, unknown> = {};
//           for (const name of createdVisualNames) {
//             visualsLayout[name] = { displayState: { mode: 0 } };
//           }

//           const pagesLayout: Record<string, unknown> = {
//             [page.name]: { visualsLayout },
//           };

//           console.info(
//             '[reportAuthoringSdk] Forcing visuals Visible via updateSettings:',
//             pagesLayout
//           );

//           await report.updateSettings({
//             layoutType: 1, // models.LayoutType.Custom
//             customLayout: { pagesLayout },
//           });

//           console.info(
//             '[reportAuthoringSdk] updateSettings (force Visible) completed.'
//           );

//           const visualsAfterVisibilityFix = await page.getVisuals();
//           console.info(
//             '[VERIFY] Visual layouts after forcing Visible:',
//             visualsAfterVisibilityFix.map((v: any) => ({
//               name: v.name,
//               title: v.title,
//               layout: v.layout,
//             }))
//           );
//         } catch (visibilityErr) {
//           console.error(
//             '[reportAuthoringSdk] Failed to force visuals Visible via updateSettings:',
//             visibilityErr
//           );
//         }
//       }

//       await report.save();

//       console.info(
//         '[reportAuthoringSdk] report.save() succeeded -- visuals persisted to the Power BI service.'
//       );

//       if (page) {
//         const visualsAfterSave = await page.getVisuals();

//         console.info(
//           `[VERIFY] Visual count AFTER save: ${visualsAfterSave.length}`,
//           visualsAfterSave.map((v: any) => ({
//             name: v.name,
//             type: v.type,
//             title: v.title,
//           }))
//         );
//       }
//     } catch (err) {
//       console.error('[reportAuthoringSdk] report.save() failed -- visuals exist only in this browser session and will be lost on reload:', err);
//       throw new Error(
//         `Visuals were added but could not be saved to the Power BI service: ${
//           err instanceof Error ? err.message : 'unknown save error'
//         }`
//       );
//     }
//   }

//   return result;
// }





//testing




import 'powerbi-report-authoring';
import type {
  DesignerReport,
  DesignerVisual,
  DesignerField,
  PBIVisualType,
} from '../report-authoring/types';

const PBI_VISUAL_TYPE: Record<PBIVisualType, string> = {
  table: 'tableEx',
  matrix: 'matrix',
  card: 'card',
  pieChart: 'pieChart',
  donutChart: 'donutChart',
  columnChart: 'clusteredColumnChart',
  barChart: 'clusteredBarChart',
  lineChart: 'lineChart',
  areaChart: 'areaChart',
  scatterChart: 'scatterChart',
  treemap: 'treemap',
  slicer: 'slicer',
  map: 'map',
  gauge: 'gauge',
  kpi: 'kpi',
  textbox: 'textbox',
  image: 'image',
  rectangle: 'basicShape',
};

function fieldToTarget(field: DesignerField): Record<string, unknown> {
  if (field.isMeasure) {
    return {
      $schema: 'http://powerbi.com/product/schema#measure',
      table: field.table,
      measure: field.column,
    };
  }
  return {
    $schema: 'http://powerbi.com/product/schema#column',
    table: field.table,
    column: field.column,
  };
}

function fieldToColumnAggrTarget(field: DesignerField, aggregationFunction = 'Sum'): Record<string, unknown> {
  return {
    $schema: 'http://powerbi.com/product/schema#columnAggr',
    table: field.table,
    column: field.column,
    aggregationFunction,
  };
}

function field_isMeasureTargets(field: DesignerField): Record<string, unknown>[] {
  if (!field.isMeasure) {
    return [fieldToTarget(field)];
  }
  return [fieldToTarget(field), fieldToColumnAggrTarget(field, 'Sum')];
}

interface VisualDataRole {
  name: string;
  kind: 'Grouping' | 'Measure' | 'GroupingOrMeasure' | 0 | 1 | 2;
  displayName?: string;
}

type NormalizedKind = 'Grouping' | 'Measure' | 'GroupingOrMeasure' | 'Unknown';

function normalizeKind(kind: VisualDataRole['kind']): NormalizedKind {
  if (kind === 0 || kind === 'Grouping') return 'Grouping';
  if (kind === 1 || kind === 'Measure') return 'Measure';
  if (kind === 2 || kind === 'GroupingOrMeasure') return 'GroupingOrMeasure';
  return 'Unknown';
}

async function getRealDataRoles(visual: any): Promise<VisualDataRole[]> {
  try {
    const capabilities = await visual.getCapabilities();
    return (capabilities?.dataRoles ?? []) as VisualDataRole[];
  } catch (err) {
    console.error('[reportAuthoringSdk] getCapabilities() failed:', err);
    return [];
  }
}

function pickCandidateRoles(dataRoles: VisualDataRole[], field: DesignerField): string[] {
  // IMPORTANT: use field.role ('values' vs 'axis'/'columns'), not
  // field.isMeasure, to decide whether this field wants a Measure-kind
  // or Grouping-kind data role. isMeasure now only reflects whether the
  // underlying Power BI object is a real measure or a column (schema
  // target choice) -- a column bound via #columnAggr can still correctly
  // occupy a Measure-kind role like "Y". Using isMeasure here routed
  // aggregated columns (Revenue, Cost, ...) into Grouping-kind roles
  // like "Category" instead of "Y", leaving charts with no values.
  const wantKind: NormalizedKind = field.role === 'values' ? 'Measure' : 'Grouping';
  const exact = dataRoles.filter((r) => normalizeKind(r.kind) === wantKind).map((r) => r.name);
  const flexible = dataRoles.filter((r) => normalizeKind(r.kind) === 'GroupingOrMeasure').map((r) => r.name);
  return [...exact, ...flexible];
}

export interface ApplyResult {
  applied: number;
  skipped: { visual: string; reason: string }[];
}

export async function applyDesignerReportToEmbed(
  report: any,
  designerReport: DesignerReport
): Promise<ApplyResult> {
  const result: ApplyResult = { applied: 0, skipped: [] };
  let page: any = null;
  const createdVisualNames: string[] = [];

  try {
    const pages = await report.getPages();
    console.info(
      '[reportAuthoringSdk] All pages:',
      pages.map((p: any) => ({ name: p.name, displayName: p.displayName, isActive: p.isActive }))
    );
    page = pages.find((p: any) => p.isActive) ?? pages[0];
    if (!page) {
      result.skipped.push({ visual: '(all)', reason: 'Report has no active pages' });
      return result;
    }

    try {
      if (typeof page.setActive === 'function') {
        await page.setActive();
        console.info(
          `[reportAuthoringSdk] Activated page "${page.name}" before creating visuals.`
        );
      }
    } catch (err) {
      console.warn('[reportAuthoringSdk] Could not activate page before creation:', err);
    }

    console.info(`[reportAuthoringSdk] Applying visuals to page "${page.name}" (displayName: "${page.displayName}")`);

    const targetVisuals: DesignerVisual[] = designerReport.pages[0]?.visuals ?? [];
    console.info(`[reportAuthoringSdk] Found ${targetVisuals.length} visual(s) to apply.`);

    for (const dv of targetVisuals) {
      const pbiType = PBI_VISUAL_TYPE[dv.type] ?? 'tableEx';

      console.log(`[Field Inspection] Raw fields for visual "${dv.title}":`, dv.fields);

      const usableFields = dv.fields.filter((f) => f.table !== 'Unmapped' && Boolean(f.column));

      if (usableFields.length === 0) {
        console.warn(`[reportAuthoringSdk] Skipping "${dv.title}": No valid fields mapped. Inspect dv.fields above.`);
        result.skipped.push({ visual: dv.title, reason: 'No valid fields mapped' });
        continue;
      }

      try {
        console.info(`[reportAuthoringSdk] Creating visual "${dv.title}" (${pbiType})`);

        const { visual } = await page.createVisual(
          pbiType,
          {
            x: dv.x,
            y: dv.y,
            z: dv.z,
            width: dv.width,
            height: dv.height,
            // FIX: Power BI defaults newly-created visuals to
            // VisualContainerDisplayMode.Hidden (mode: 1) unless told
            // otherwise. Every visual we create was coming back as
            // Hidden, which is why the model was correct but the
            // canvas stayed blank. Explicitly force Visible (mode: 0).
            displayState: { mode: 0 },
          },
          false
        );

        console.log(
          `[VISIBILITY CHECK] "${dv.title}" layout right after createVisual:`,
          JSON.stringify(visual?.layout)
        );

        if (visual?.name) {
          createdVisualNames.push(visual.name);
        }

        console.log(
          `[VERIFY] Created visual "${dv.title}"`,
          {
            type: pbiType,
            x: dv.x,
            y: dv.y,
            width: dv.width,
            height: dv.height,
            visualName: visual?.name,
          }
        );

        const visualsAfterCreate = await page.getVisuals();
        console.log(
          `[VERIFY] Page now contains ${visualsAfterCreate.length} visual(s):`,
          visualsAfterCreate.map((v: any) => ({
            name: v.name,
            type: v.type,
            title: v.title,
          }))
        );

        const dataRoles = await getRealDataRoles(visual);
        console.info(
          `[reportAuthoringSdk] "${dv.title}" real data roles:`,
          dataRoles.map((r) => `${r.name} [raw kind=${JSON.stringify(r.kind)} -> ${normalizeKind(r.kind)}]`)
        );

        const roleIndex = new Map<string, number>();
        let anyFieldBound = false;

        for (const f of usableFields) {
          const candidateRoles = pickCandidateRoles(dataRoles, f);
          if (candidateRoles.length === 0) {
            console.error(
              `[reportAuthoringSdk] "${dv.title}": no ${f.role === 'values' ? 'Measure' : 'Grouping'} role found in capabilities for field "${f.column}".`
            );
          }
          let bound = false;

          for (const role of candidateRoles) {
            const index = roleIndex.get(role) ?? 0;
            const targetsToTry: Record<string, unknown>[] = field_isMeasureTargets(f);
            let boundThisRole = false;

            for (const target of targetsToTry) {
              console.log('[TARGET]', {
                field: f.column,
                table: f.table,
                isMeasure: f.isMeasure,
                schema: target.$schema,
                target,
              });

              for (const withIndex of [true, false]) {
                try {
                  if (withIndex) {
                    await visual.addDataField(role, target, index);
                  } else {
                    await visual.addDataField(role, target);
                  }
                  roleIndex.set(role, index + 1);
                  anyFieldBound = true;
                  bound = true;
                  boundThisRole = true;
                  console.info(
                    `[reportAuthoringSdk] Bound field "${f.table}"["${f.column}"] to role "${role}" ` +
                    `via ${target.$schema} (${withIndex ? `index ${index}` : 'no explicit index'})`
                  );
                  break;
                } catch (err) {
                  console.error(
                    `[SDK ERROR${withIndex ? '' : ' - Retry'}] Role=${role}, Field=${f.table}.${f.column}, ` +
                    `Schema=${target.$schema}`,
                    err
                  );
                }
              }

              if (boundThisRole) break;
            }

            if (boundThisRole) break;
          }

          if (!bound) {
            console.error(
              `[reportAuthoringSdk] "${dv.title}": Rejected field "${f.table}"["${f.column}"] across all candidate roles:`,
              candidateRoles
            );
          }
        }

        if (anyFieldBound) {
          result.applied += 1;
        } else {
          result.skipped.push({ visual: dv.title, reason: 'All fields rejected by visual schema' });
        }
      } catch (err) {
        console.error(`[reportAuthoringSdk] Error creating visual "${dv.title}":`, err);
        result.skipped.push({
          visual: dv.title,
          reason: err instanceof Error ? err.message : 'createVisual failed',
        });
      }
    }
  } catch (err) {
    console.error('[reportAuthoringSdk] Fatal error during layout application:', err);
  }

  if (result.applied > 0) {
    try {
      if (page) {
        console.info('[VERIFY] Visuals before save:', await page.getVisuals());
      }

      // ---------------------------------------------------------
      // FIX: FORCE ALL CREATED VISUALS VISIBLE
      // ---------------------------------------------------------
      // Every visual we create is coming back with
      // displayState.mode = 1 (Hidden). Microsoft's own docs show
      // that visibility is meant to be set explicitly via
      // report.updateSettings() with a custom layout, not assumed
      // from createVisual(). Force Visible (mode: 0) for every
      // visual we just created, on the page we created them on,
      // before saving.
      if (page && createdVisualNames.length > 0) {
        try {
          const visualsLayout: Record<string, unknown> = {};
          for (const name of createdVisualNames) {
            visualsLayout[name] = { displayState: { mode: 0 } };
          }

          const pagesLayout: Record<string, unknown> = {
            [page.name]: { visualsLayout },
          };

          console.info(
            '[reportAuthoringSdk] Forcing visuals Visible via updateSettings:',
            pagesLayout
          );

          await report.updateSettings({
            layoutType: 1, // models.LayoutType.Custom
            customLayout: { pagesLayout },
          });

          console.info(
            '[reportAuthoringSdk] updateSettings (force Visible) completed.'
          );

          const visualsAfterVisibilityFix = await page.getVisuals();
          console.info(
            '[VERIFY] Visual layouts after forcing Visible:',
            visualsAfterVisibilityFix.map((v: any) => ({
              name: v.name,
              title: v.title,
              layout: v.layout,
            }))
          );
        } catch (visibilityErr) {
          console.error(
            '[reportAuthoringSdk] Failed to force visuals Visible via updateSettings:',
            visibilityErr
          );
        }
      }

      await report.save();

      console.info(
        '[reportAuthoringSdk] report.save() succeeded -- visuals persisted to the Power BI service.'
      );

      if (page) {
        const visualsAfterSave = await page.getVisuals();

        console.info(
          `[VERIFY] Visual count AFTER save: ${visualsAfterSave.length}`,
          visualsAfterSave.map((v: any) => ({
            name: v.name,
            type: v.type,
            title: v.title,
          }))
        );
      }
    } catch (err) {
      console.error('[reportAuthoringSdk] report.save() failed -- visuals exist only in this browser session and will be lost on reload:', err);
      throw new Error(
        `Visuals were added but could not be saved to the Power BI service: ${
          err instanceof Error ? err.message : 'unknown save error'
        }`
      );
    }
  }

  return result;
}