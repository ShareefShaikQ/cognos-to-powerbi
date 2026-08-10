import { useEffect, useMemo, useRef } from 'react';
import { Box, Alert, Skeleton, Typography, Paper } from '@mui/material';
import { useParams } from 'react-router-dom';
import { useSnackbar } from 'notistack';
import { PageHeader } from '../components/common/PageHeader';
import { useCognosVisuals, useSemanticModel, useReportLayout, useMigrationSummary } from '../hooks/useMigrationData';
import { useGenerateReport } from '../hooks/useMigrationMutations';
import { useMigrationContext } from '../context/MigrationContext';
import { useReportDesigner } from '../features/report-authoring/useReportDesigner';
import { buildDesignerReportFromCognos } from '../features/report-authoring/fromCognos';
import { applyMove, applyResize } from '../features/report-authoring/geometry';
import { VisualToolbox } from '../features/report-authoring/VisualToolbox';
import { FieldWell } from '../features/report-authoring/FieldWell';
import { ReportCanvas } from '../features/report-authoring/ReportCanvas';
import { Toolbar } from '../features/report-authoring/Toolbar';
import { PageTabs } from '../features/report-authoring/PageTabs';
import { PropertiesPane } from '../features/report-authoring/PropertiesPane';
import { SelectionPane } from '../features/report-authoring/SelectionPane';
import { normalizeApiError } from '../services/httpClient';
import type { DesignerReport } from '../features/report-authoring/types';

export default function ReportAuthoringPage() {
  const { migrationId } = useParams<{ migrationId: string }>();
  const { setActiveMigrationId } = useMigrationContext();
  const { enqueueSnackbar } = useSnackbar();

  const { data: visuals, isLoading: visualsLoading } = useCognosVisuals(migrationId ?? null);
  const { data: model } = useSemanticModel(migrationId ?? null);
  const { data: existingLayout, isLoading: layoutLoading } = useReportLayout(migrationId ?? null);
  const { data: summary } = useMigrationSummary(migrationId ?? null);
  // Cognos prompts (Year/Region/Category selectValue dropdowns in this
  // report) become Slicer visuals on the canvas -- see buildPromptSlicers
  // in fromCognos.ts. Without this the migrated report has no filter at
  // all and will always show totals across every year/region/category,
  // which is why it never matched a Cognos screenshot taken with prompts
  // selected.
  const promptFilters = summary?.promptParameters;
  const generateReport = useGenerateReport();

  const designer = useReportDesigner();
  const hasLoadedRef = useRef(false);

  useEffect(() => {
    if (migrationId) setActiveMigrationId(migrationId);
  }, [migrationId, setActiveMigrationId]);

  // Seed the canvas exactly once: prefer an existing saved report layout from the
  // backend; otherwise build one from the parsed Cognos visuals + semantic model.
  useEffect(() => {
    if (hasLoadedRef.current || visualsLoading || layoutLoading) return;
    if (existingLayout && existingLayout.pages.some((p) => p.visuals.length > 0)) {
      const seeded: DesignerReport = {
        pages: existingLayout.pages.map((p, pi) => ({
          id: `page_${pi}`,
          name: p.name,
          displayName: p.displayName,
          visuals: buildDesignerReportFromCognos(p.visuals, model, promptFilters).pages[0]?.visuals ?? [],
        })),
      };
      designer.loadReport(seeded);
      hasLoadedRef.current = true;
    } else if (visuals) {
      designer.loadReport(buildDesignerReportFromCognos(visuals, model, promptFilters));
      hasLoadedRef.current = true;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visuals, model, existingLayout, visualsLoading, layoutLoading, promptFilters]);

  const selectedVisual = useMemo(
    () => designer.activePage?.visuals.find((v) => v.id === designer.selectedVisualIds[0]) ?? null,
    [designer.activePage, designer.selectedVisualIds]
  );

  const handleSave = () => {
    if (!migrationId) return;
    generateReport.mutate(
      { migrationId, report: designer.report },
      {
        onSuccess: () => enqueueSnackbar('Report layout sent to the backend', { variant: 'success' }),
        onError: (err) => enqueueSnackbar(normalizeApiError(err).message, { variant: 'error' }),
      }
    );
  };

  if (!migrationId) return <Alert severity="warning">No migration selected. Upload a report first.</Alert>;

  const isSeeding = (visualsLoading || layoutLoading) && !hasLoadedRef.current;

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', height: 'calc(100vh - 128px)' }}>
      <PageHeader
        title="Report Authoring"
        description="Build the Power BI report canvas from the migrated semantic model and Cognos visuals."
        dense
      />

      <Alert severity="info" variant="outlined" sx={{ mb: 2 }}>
        This canvas is a custom-built Fabric-style report designer that produces a PBIR-shaped layout for the
        backend's <code>/generate-report</code> and <code>/export</code> endpoints. It is not a live embed of
        Microsoft's proprietary Power BI Report Authoring SDK, which requires a Power BI Premium workspace and an
        embed token issued by your backend — wire that up in Settings once you have real credentials and this
        canvas can be swapped for the live SDK session.
      </Alert>

      {isSeeding ? (
        <Skeleton variant="rounded" height={480} />
      ) : (
        <Paper variant="outlined" sx={{ flexGrow: 1, display: 'flex', minHeight: 0, overflow: 'hidden' }}>
          <Box sx={{ width: 220, borderRight: '1px solid', borderColor: 'divider', overflow: 'auto', flexShrink: 0 }}>
            <VisualToolbox onAdd={(type) => designer.addVisual(type)} />
          </Box>

          <Box sx={{ display: 'flex', flexDirection: 'column', flexGrow: 1, minWidth: 0 }}>
            <Toolbar
              canUndo={designer.canUndo}
              canRedo={designer.canRedo}
              onUndo={designer.undo}
              onRedo={designer.redo}
              snapToGrid={designer.snapToGrid}
              onToggleSnap={() => designer.setSnapToGrid(!designer.snapToGrid)}
              zoom={designer.zoom}
              onZoomChange={designer.setZoom}
              selectionCount={designer.selectedVisualIds.length}
              onAlign={designer.align}
              onDistribute={designer.distribute}
              onSave={handleSave}
              isSaving={generateReport.isPending}
            />

            {designer.activePage && (
              <ReportCanvas
                page={designer.activePage}
                selectedVisualIds={designer.selectedVisualIds}
                zoom={designer.zoom}
                gridSize={designer.gridSize}
                snapToGrid={designer.snapToGrid}
                onSelect={(ids, additive) => designer.select(ids, additive)}
                onBeginGesture={designer.beginTransientEdit}
                onMoveVisual={(id, dx, dy) => {
                  const visual = designer.activePage.visuals.find((v) => v.id === id);
                  if (!visual) return;
                  designer.updateVisualTransient(id, applyMove(visual, dx, dy));
                }}
                onResizeVisual={(id, handle, dx, dy) => {
                  const visual = designer.activePage.visuals.find((v) => v.id === id);
                  if (!visual) return;
                  designer.updateVisualTransient(id, applyResize(visual, handle, dx, dy));
                }}
                onEndGesture={designer.endTransientEdit}
                onDropField={(visualId, payload) =>
                  designer.assignField(visualId, {
                    table: payload.table,
                    column: payload.column,
                    isMeasure: payload.isMeasure,
                    role: payload.isMeasure ? 'values' : 'axis',
                  })
                }
              />
            )}

            {designer.activePage && (
              <PageTabs
                pages={designer.report.pages}
                activePageId={designer.activePageId}
                onSelect={designer.setActivePageId}
                onAdd={designer.addPage}
                onRename={designer.renamePage}
                onDelete={designer.deletePage}
              />
            )}
          </Box>

          <Box sx={{ width: 300, borderLeft: '1px solid', borderColor: 'divider', overflow: 'auto', flexShrink: 0, display: 'flex', flexDirection: 'column' }}>
            <PropertiesPane
              visual={selectedVisual}
              onRename={(title) => selectedVisual && designer.updateVisual(selectedVisual.id, { title })}
              onUpdateGeometry={(patch) => selectedVisual && designer.updateVisual(selectedVisual.id, patch)}
              onToggleLock={() => selectedVisual && designer.updateVisual(selectedVisual.id, { locked: !selectedVisual.locked })}
              onToggleHidden={() => selectedVisual && designer.updateVisual(selectedVisual.id, { hidden: !selectedVisual.hidden })}
              onDuplicate={() => selectedVisual && designer.duplicateVisual(selectedVisual.id)}
              onDelete={() => selectedVisual && designer.deleteVisuals([selectedVisual.id])}
            />
            <Box sx={{ borderTop: '1px solid', borderColor: 'divider' }}>
              <FieldWell
                model={model}
                selectedVisual={selectedVisual}
                onAssignField={(payload, role) =>
                  selectedVisual &&
                  designer.assignField(selectedVisual.id, { table: payload.table, column: payload.column, isMeasure: payload.isMeasure, role })
                }
                onRemoveField={(fieldId) => selectedVisual && designer.removeField(selectedVisual.id, fieldId)}
                onChangeFieldRole={(fieldId, role) => selectedVisual && designer.updateFieldRole(selectedVisual.id, fieldId, role)}
              />
            </Box>
            <Box sx={{ borderTop: '1px solid', borderColor: 'divider' }}>
              {designer.activePage && (
                <SelectionPane
                  visuals={designer.activePage.visuals}
                  selectedIds={designer.selectedVisualIds}
                  onSelect={(id) => designer.select([id], false)}
                  onToggleLock={(id) => {
                    const v = designer.activePage.visuals.find((vv) => vv.id === id);
                    if (v) designer.updateVisual(id, { locked: !v.locked });
                  }}
                  onToggleHidden={(id) => {
                    const v = designer.activePage.visuals.find((vv) => vv.id === id);
                    if (v) designer.updateVisual(id, { hidden: !v.hidden });
                  }}
                  onReorder={(id, direction) => designer.reorderZ(id, direction)}
                />
              )}
            </Box>
          </Box>
        </Paper>
      )}

      {designer.report.pages.every((p) => p.visuals.length === 0) && !isSeeding && (
        <Typography variant="caption" color="text.secondary" sx={{ mt: 1 }}>
          No visuals were parsed from the Cognos report yet — use the toolbox on the left to add visuals manually.
        </Typography>
      )}
    </Box>
  );
}
