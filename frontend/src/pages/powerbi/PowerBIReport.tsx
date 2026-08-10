// import { useEffect, useRef, useState } from 'react';
// import { Box, Stack, Typography, Button, CircularProgress, Alert } from '@mui/material';
// import { keyframes } from '@mui/material/styles';
// import OpenInNewRoundedIcon from '@mui/icons-material/OpenInNewRounded';
// import RefreshRoundedIcon from '@mui/icons-material/RefreshRounded';
// import * as pbi from 'powerbi-client';
// import 'powerbi-report-authoring';
// import type { DeployResult } from '../../services/powerbiApi';
// import { powerbiApi } from '../../services/powerbiApi';
// import { applyDesignerReportToEmbed } from '../../features/powerbi-deploy/reportAuthoringSdk';
// import type { DesignerReport } from '../../features/report-authoring/types';

// const spin = keyframes`
//   from { transform: rotate(0deg); }
//   to { transform: rotate(360deg); }
// `;

// const powerbi = new pbi.service.Service(
//   pbi.factories.hpmFactory,
//   pbi.factories.wpmpFactory,
//   pbi.factories.routerFactory
// );

// interface Props {
//   result: DeployResult;
//   workspaceName: string;
//   visualsToApply?: DesignerReport;
// }

// export default function PowerBIReport({ result, workspaceName, visualsToApply }: Props) {
//   const containerRef = useRef<HTMLDivElement>(null);
//   const reportInstanceRef = useRef<any>(null);

//   const visualsToApplyRef = useRef<DesignerReport | undefined>(visualsToApply);
//   const visualsAppliedRef = useRef(false);
//   const editRetriedRef = useRef(false);
//   const hasRenderedOnceRef = useRef(false);

//   const [loading, setLoading] = useState(true);
//   const [embedError, setEmbedError] = useState<string | null>(null);
//   const [refreshing, setRefreshing] = useState(false);
//   const [applyingVisuals, setApplyingVisuals] = useState(false);
//   const [isViewOnlyMode, setIsViewOnlyMode] = useState(false);
//   const [visualSummary, setVisualSummary] = useState<{
//     applied: number;
//     skipped: number;
//     reason?: string;
//   } | null>(null);

//   useEffect(() => {
//     visualsToApplyRef.current = visualsToApply;

//     if (
//       visualsToApply &&
//       reportInstanceRef.current &&
//       !visualsAppliedRef.current &&
//       hasRenderedOnceRef.current &&
//       !isViewOnlyMode
//     ) {
//       applyVisualsToReport(reportInstanceRef.current, visualsToApply);
//     }
//   }, [visualsToApply, isViewOnlyMode]);

//   const applyVisualsToReport = async (report: any, dataToApply: DesignerReport) => {
//     if (visualsAppliedRef.current) return;

//     const visualList = dataToApply?.pages?.[0]?.visuals ?? [];
//     console.info('[PowerBIReport] Triggering applyVisualsToReport with payload:', dataToApply);
//     console.info(`[PowerBIReport] Target visual count in payload: ${visualList.length}`);

//     if (visualList.length === 0) {
//       console.warn('[PowerBIReport] No visuals found in dataToApply.pages[0].visuals!');
//       setVisualSummary({
//         applied: 0,
//         skipped: 0,
//         reason: 'Designer report payload has no visuals defined.',
//       });
//       return;
//     }

//     visualsAppliedRef.current = true;
//     setApplyingVisuals(true);

//     try {
//       const res = await applyDesignerReportToEmbed(report, dataToApply);

//       console.info(
//         `[PowerBIReport] Added ${res.applied} visual(s) to the report and saved.`,
//         res.skipped
//       );

//       const firstReason =
//         res.skipped.length > 0 ? res.skipped[0].reason : undefined;

//       setVisualSummary({
//         applied: res.applied,
//         skipped: res.skipped.length,
//         reason: firstReason,
//       });

//       // ---------------------------------------------------------
//       // VERIFY WHAT POWER BI HAS AFTER SAVE
//       // ---------------------------------------------------------
//       try {
//         const activePage = await report.getActivePage();
//         const savedVisuals = await activePage.getVisuals();

//         console.info(
//           '[PowerBIReport] Visuals currently in embedded report:',
//           savedVisuals.map((v: any) => ({
//             name: v.name,
//             type: v.type,
//             title: v.title,
//             layout: v.layout,
//           }))
//         );

//         console.info(
//           `[PowerBIReport] Embedded report currently contains ${savedVisuals.length} visual(s).`
//         );

//         // -------------------------------------------------------
//         // DEBUG: reload temporarily disabled to isolate whether
//         // reload() is the reason the canvas goes blank.
//         // -------------------------------------------------------
//         if (res.applied > 0) {
//           console.info(
//             '[PowerBIReport] Visuals created and saved. Reload disabled for debugging.'
//           );
//         }
//       } catch (verifyErr) {
//         console.error(
//           '[PowerBIReport] Failed to verify/reload report after save:',
//           verifyErr
//         );
//       }
//     } catch (err) {
//       console.error('[PowerBIReport] Failed to add/save visuals via authoring SDK:', err);
//       setEmbedError(
//         err instanceof Error
//           ? `${err.message}`
//           : 'Report loaded, but adding/saving visuals failed.'
//       );
//     } finally {
//       setApplyingVisuals(false);
//     }
//   };

//   const embed = async (token: string) => {
//     if (!containerRef.current) return;
//     setLoading(true);
//     setEmbedError(null);
//     setIsViewOnlyMode(false);
//     visualsAppliedRef.current = false;
//     hasRenderedOnceRef.current = false;
//     editRetriedRef.current = false;

//     try {
//       powerbi.reset(containerRef.current);

//       const baseConfig = {
//         type: 'report',
//         id: result.report_id,
//         embedUrl: result.embed_url,
//         accessToken: token,
//         tokenType: pbi.models.TokenType.Embed,
//         settings: {
//           panes: {
//             filters: { expanded: false, visible: true },
//             pageNavigation: { visible: true },
//           },
//           bars: { actionBar: { visible: true } },
//         },
//       };

//       const editConfig = {
//         ...baseConfig,
//         viewMode: pbi.models.ViewMode.Edit,
//         permissions: pbi.models.Permissions.All,
//       };

//       const report = powerbi.embed(containerRef.current, editConfig);
//       reportInstanceRef.current = report;

//       report.on('saved', (event: any) => {
//         console.info('[PowerBIReport] ===== SAVED EVENT =====');
//         console.info('[PowerBIReport] Saved event:', event);
//       });

//       report.on('loaded', () => {
//         setLoading(false);
//         console.info('[PowerBIReport] Embed loaded.');
//       });

//       report.on('rendered', async () => {
//         setLoading(false);

//         console.info('[PowerBIReport] Embed rendered.');

//         // ---------------------------------------------------------
//         // VERIFY CURRENT POWER BI STATE
//         // ---------------------------------------------------------
//         try {
//           const activePage = await report.getActivePage();
//           const visuals = await activePage.getVisuals();

//           console.info(
//             '[VERIFY AFTER RENDER] Active page:',
//             activePage.name,
//             activePage.displayName
//           );

//           console.info(
//             `[VERIFY AFTER RENDER] Power BI currently contains ${visuals.length} visual(s):`,
//             visuals.map((v: any) => ({
//               name: v.name,
//               type: v.type,
//               title: v.title,
//               layout: v.layout,
//             }))
//           );

//           // -------------------------------------------------------
//           // FORCE FLAT LAYOUT OUTPUT
//           // console.info collapses nested objects/arrays into
//           // "Array(4)" / "Object" — print each visual's layout as
//           // a plain string so the actual x/y/width/height/visible
//           // numbers are visible without manual expansion.
//           // -------------------------------------------------------
//           visuals.forEach((v: any, i: number) => {
//             console.info(
//               `[VERIFY LAYOUT ${i}] name=${v.name} type=${v.type} layout=${JSON.stringify(
//                 v.layout
//               )}`
//             );
//           });

//           // IMPORTANT: This tells us whether the visuals survived reload.
//           if (hasRenderedOnceRef.current) {
//             console.info(
//               `[VERIFY AFTER RELOAD] Power BI contains ${visuals.length} visual(s) after reload.`
//             );

//             if (visuals.length === 0) {
//               console.error(
//                 '[VERIFY AFTER RELOAD] ZERO VISUALS AFTER RELOAD — saved visuals are not being restored/rendered.'
//               );
//             } else {
//               console.info(
//                 '[VERIFY AFTER RELOAD] Visuals survived reload:',
//                 visuals.map((v: any) => ({
//                   name: v.name,
//                   type: v.type,
//                   title: v.title,
//                 }))
//               );

//               visuals.forEach((v: any, i: number) => {
//                 console.info(
//                   `[VERIFY AFTER RELOAD LAYOUT ${i}] name=${v.name} layout=${JSON.stringify(
//                     v.layout
//                   )}`
//                 );
//               });
//             }

//             return;
//           }
//         } catch (err) {
//           console.error(
//             '[VERIFY AFTER RENDER] Failed to inspect Power BI visuals:',
//             err
//           );
//         }

//         // ---------------------------------------------------------
//         // FIRST RENDER ONLY
//         // ---------------------------------------------------------
//         if (hasRenderedOnceRef.current) {
//           return;
//         }

//         hasRenderedOnceRef.current = true;

//         console.info(
//           '[PowerBIReport] First render — safe to apply visuals now.'
//         );

//         const currentVisuals = visualsToApplyRef.current;

//         if (currentVisuals && !visualsAppliedRef.current) {
//           await applyVisualsToReport(report, currentVisuals);
//         }
//       });

//       report.on('error', (event: any) => {
//         console.error(
//           '[PowerBIReport] Edit-mode embed failed:',
//           JSON.stringify(event?.detail, null, 2)
//         );

//         if (!editRetriedRef.current) {
//           editRetriedRef.current = true;
//           console.warn('[PowerBIReport] Retrying edit-mode embed once after a short delay...');
//           hasRenderedOnceRef.current = false;
//           powerbi.reset(containerRef.current!);
//           setTimeout(() => {
//             if (containerRef.current) embed(token);
//           }, 2500);
//           return;
//         }

//         console.error('[PowerBIReport] Edit-mode retry also failed, falling back to view mode:', event?.detail);
//         setIsViewOnlyMode(true);
//         hasRenderedOnceRef.current = false;
//         powerbi.reset(containerRef.current!);

//         const viewConfig = {
//           ...baseConfig,
//           viewMode: pbi.models.ViewMode.View,
//           permissions: pbi.models.Permissions.Read,
//         };
//         const viewReport = powerbi.embed(containerRef.current!, viewConfig);
//         reportInstanceRef.current = viewReport;

//         viewReport.on('loaded', () => {
//           setLoading(false);
//           console.warn('[PowerBIReport] Report loaded in View-Only mode.');
//           setVisualSummary({
//             applied: 0,
//             skipped: visualsToApplyRef.current?.pages?.[0]?.visuals?.length ?? 0,
//             reason: 'Embed token lacks Edit permissions (fell back to View mode).',
//           });
//         });

//         viewReport.on('error', (e: any) => {
//           setEmbedError(e?.detail?.message ?? 'Report failed to load');
//           setLoading(false);
//         });
//       });
//     } catch (err) {
//       setEmbedError(err instanceof Error ? err.message : 'Failed to initialize Power BI embed');
//       setLoading(false);
//     }
//   };

//   useEffect(() => {
//     if (result.embed_url && result.embed_token && result.report_id) {
//       embed(result.embed_token);
//     } else {
//       setLoading(false);
//     }
//     const container = containerRef.current;
//     return () => {
//       if (container) powerbi.reset(container);
//     };
//   }, [result.report_id, result.embed_url, result.embed_token]);

//   const refreshToken = async () => {
//     setRefreshing(true);
//     try {
//       const { embed_token } = await powerbiApi.refreshEmbedToken({
//         workspace_id: result.workspace_id,
//         report_id: result.report_id,
//         dataset_id: result.dataset_id,
//       });
//       if (reportInstanceRef.current?.setAccessToken) {
//         await reportInstanceRef.current.setAccessToken(embed_token);
//       } else {
//         await embed(embed_token);
//       }
//     } catch (err) {
//       console.error('[PowerBIReport] Token refresh failed:', err);
//     } finally {
//       setRefreshing(false);
//     }
//   };

//   useEffect(() => {
//     const interval = setInterval(refreshToken, 50 * 60 * 1000);
//     return () => clearInterval(interval);
//   }, [result.report_id]);

//   return (
//     <Box sx={{ display: 'flex', flexDirection: 'column', height: 'calc(100vh - 180px)', minHeight: '600px' }}>
//       <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', mb: 1 }}>
//         <Typography variant="body2" color="text.secondary">
//           {workspaceName}
//         </Typography>
//         <Stack direction="row" spacing={1}>
//           <Button
//             size="small"
//             startIcon={<OpenInNewRoundedIcon />}
//             onClick={() => window.open(result.edit_url, '_blank')}
//           >
//             Open in Power BI
//           </Button>
//           <Button
//             size="small"
//             startIcon={<RefreshRoundedIcon sx={refreshing ? { animation: `${spin} 1s linear infinite` } : undefined} />}
//             onClick={refreshToken}
//             disabled={refreshing}
//           >
//             Refresh
//           </Button>
//         </Stack>
//       </Stack>

//       {visualSummary && (
//         <Alert
//           severity={visualSummary.applied > 0 ? 'success' : 'warning'}
//           sx={{ mb: 1 }}
//           onClose={() => setVisualSummary(null)}
//         >
//           Applied {visualSummary.applied} visual(s). Skipped: {visualSummary.skipped}.
//           {visualSummary.reason && ` Reason: ${visualSummary.reason}`}
//         </Alert>
//       )}

//       <Box sx={{ position: 'relative', flex: 1, border: '1px solid', borderColor: 'divider', borderRadius: 1, overflow: 'hidden' }}>
//         {loading && (
//           <Box
//             sx={{
//               position: 'absolute',
//               inset: 0,
//               display: 'flex',
//               flexDirection: 'column',
//               alignItems: 'center',
//               justifyContent: 'center',
//               gap: 2,
//               bgcolor: 'background.paper',
//               zIndex: 2,
//             }}
//           >
//             <CircularProgress />
//             <Typography variant="body2" color="text.secondary">
//               Loading your Power BI report…
//             </Typography>
//             <Typography variant="caption" color="text.secondary">
//               Opening in edit mode
//             </Typography>
//           </Box>
//         )}

//         {embedError && !loading && (
//           <Box
//             sx={{
//               position: 'absolute',
//               inset: 0,
//               display: 'flex',
//               flexDirection: 'column',
//               alignItems: 'center',
//               justifyContent: 'center',
//               gap: 2,
//               bgcolor: 'background.paper',
//               zIndex: 2,
//               p: 3,
//             }}
//           >
//             <Alert severity="error" sx={{ maxWidth: 420 }}>
//               {embedError}
//             </Alert>
//             <Stack direction="row" spacing={1.5}>
//               <Button
//                 variant="contained"
//                 startIcon={<OpenInNewRoundedIcon />}
//                 onClick={() => window.open(result.edit_url, '_blank')}
//               >
//                 Open in Power BI
//               </Button>
//               <Button
//                 variant="outlined"
//                 onClick={() => result.embed_token && embed(result.embed_token)}
//               >
//                 Retry
//               </Button>
//             </Stack>
//           </Box>
//         )}

//         {applyingVisuals && !loading && (
//           <Box
//             sx={{
//               position: 'absolute',
//               top: 8,
//               right: 8,
//               zIndex: 2,
//               bgcolor: 'background.paper',
//               px: 1.5,
//               py: 0.5,
//               borderRadius: 1,
//               boxShadow: 1,
//               display: 'flex',
//               alignItems: 'center',
//               gap: 1,
//             }}
//           >
//             <CircularProgress size={14} />
//             <Typography variant="caption" color="text.secondary">
//               Adding visuals to report…
//             </Typography>
//           </Box>
//         )}

//         <div ref={containerRef} style={{ width: '100%', height: '100%' }} />
//       </Box>
//     </Box>
//   );
// }



import { useEffect, useRef, useState } from 'react';
import { Box, Stack, Typography, Button, CircularProgress, Alert } from '@mui/material';
import { keyframes } from '@mui/material/styles';
import OpenInNewRoundedIcon from '@mui/icons-material/OpenInNewRounded';
import RefreshRoundedIcon from '@mui/icons-material/RefreshRounded';
import * as pbi from 'powerbi-client';
import 'powerbi-report-authoring';
import type { DeployResult } from '../../services/powerbiApi';
import { powerbiApi } from '../../services/powerbiApi';
import { applyDesignerReportToEmbed } from '../../features/powerbi-deploy/reportAuthoringSdk';
import type { DesignerReport } from '../../features/report-authoring/types';

const spin = keyframes`
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
`;

const powerbi = new pbi.service.Service(
  pbi.factories.hpmFactory,
  pbi.factories.wpmpFactory,
  pbi.factories.routerFactory
);

interface Props {
  result: DeployResult;
  workspaceName: string;
  visualsToApply?: DesignerReport;
  /** Fires once, the first time the embed's 'loaded' event fires. */
  onLoaded?: () => void;
  /** Fires once applyVisualsToReport finishes (success, partial, or failure). */
  onVisualsApplied?: (summary: { applied: number; skipped: number; reason?: string }) => void;
}

export default function PowerBIReport({ result, workspaceName, visualsToApply, onLoaded, onVisualsApplied }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const reportInstanceRef = useRef<any>(null);

  const visualsToApplyRef = useRef<DesignerReport | undefined>(visualsToApply);
  const visualsAppliedRef = useRef(false);
  const editRetriedRef = useRef(false);
  const hasRenderedOnceRef = useRef(false);
  const hasFiredOnLoadedRef = useRef(false);

  const [loading, setLoading] = useState(true);
  const [embedError, setEmbedError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [applyingVisuals, setApplyingVisuals] = useState(false);
  const [isViewOnlyMode, setIsViewOnlyMode] = useState(false);
  const [visualSummary, setVisualSummary] = useState<{
    applied: number;
    skipped: number;
    reason?: string;
  } | null>(null);

  useEffect(() => {
    visualsToApplyRef.current = visualsToApply;

    if (
      visualsToApply &&
      reportInstanceRef.current &&
      !visualsAppliedRef.current &&
      hasRenderedOnceRef.current &&
      !isViewOnlyMode
    ) {
      applyVisualsToReport(reportInstanceRef.current, visualsToApply);
    }
  }, [visualsToApply, isViewOnlyMode]);

  const applyVisualsToReport = async (report: any, dataToApply: DesignerReport) => {
    if (visualsAppliedRef.current) return;

    const visualList = dataToApply?.pages?.[0]?.visuals ?? [];
    console.info('[PowerBIReport] Triggering applyVisualsToReport with payload:', dataToApply);
    console.info(`[PowerBIReport] Target visual count in payload: ${visualList.length}`);

    if (visualList.length === 0) {
      console.warn('[PowerBIReport] No visuals found in dataToApply.pages[0].visuals!');
      const summary = {
        applied: 0,
        skipped: 0,
        reason: 'Designer report payload has no visuals defined.',
      };
      setVisualSummary(summary);
      onVisualsApplied?.(summary);
      return;
    }

    visualsAppliedRef.current = true;
    setApplyingVisuals(true);

    try {
      const res = await applyDesignerReportToEmbed(report, dataToApply);

      console.info(
        `[PowerBIReport] Added ${res.applied} visual(s) to the report and saved.`,
        res.skipped
      );

      const firstReason =
        res.skipped.length > 0 ? res.skipped[0].reason : undefined;

      const summary = {
        applied: res.applied,
        skipped: res.skipped.length,
        reason: firstReason,
      };
      setVisualSummary(summary);
      onVisualsApplied?.(summary);

      // ---------------------------------------------------------
      // VERIFY WHAT POWER BI HAS AFTER SAVE
      // ---------------------------------------------------------
      try {
        const activePage = await report.getActivePage();
        const savedVisuals = await activePage.getVisuals();

        console.info(
          '[PowerBIReport] Visuals currently in embedded report:',
          savedVisuals.map((v: any) => ({
            name: v.name,
            type: v.type,
            title: v.title,
            layout: v.layout,
          }))
        );

        console.info(
          `[PowerBIReport] Embedded report currently contains ${savedVisuals.length} visual(s).`
        );

        // -------------------------------------------------------
        // DEBUG: reload temporarily disabled to isolate whether
        // reload() is the reason the canvas goes blank.
        // -------------------------------------------------------
        if (res.applied > 0) {
          console.info(
            '[PowerBIReport] Visuals created and saved. Reload disabled for debugging.'
          );
        }
      } catch (verifyErr) {
        console.error(
          '[PowerBIReport] Failed to verify/reload report after save:',
          verifyErr
        );
      }
    } catch (err) {
      console.error('[PowerBIReport] Failed to add/save visuals via authoring SDK:', err);
      const message =
        err instanceof Error
          ? `${err.message}`
          : 'Report loaded, but adding/saving visuals failed.';
      setEmbedError(message);
      onVisualsApplied?.({ applied: 0, skipped: 0, reason: message });
    } finally {
      setApplyingVisuals(false);
    }
  };

  const embed = async (token: string) => {
    if (!containerRef.current) return;
    setLoading(true);
    setEmbedError(null);
    setIsViewOnlyMode(false);
    visualsAppliedRef.current = false;
    hasRenderedOnceRef.current = false;
    editRetriedRef.current = false;
    hasFiredOnLoadedRef.current = false;

    try {
      powerbi.reset(containerRef.current);

      const baseConfig = {
        type: 'report',
        id: result.report_id,
        embedUrl: result.embed_url,
        accessToken: token,
        tokenType: pbi.models.TokenType.Embed,
        settings: {
          panes: {
            filters: { expanded: false, visible: true },
            pageNavigation: { visible: true },
          },
          bars: { actionBar: { visible: true } },
        },
      };

      const editConfig = {
        ...baseConfig,
        viewMode: pbi.models.ViewMode.Edit,
        permissions: pbi.models.Permissions.All,
      };

      const report = powerbi.embed(containerRef.current, editConfig);
      reportInstanceRef.current = report;

      report.on('saved', (event: any) => {
        console.info('[PowerBIReport] ===== SAVED EVENT =====');
        console.info('[PowerBIReport] Saved event:', event);
      });

      report.on('loaded', () => {
        setLoading(false);
        console.info('[PowerBIReport] Embed loaded.');
        if (!hasFiredOnLoadedRef.current) {
          hasFiredOnLoadedRef.current = true;
          onLoaded?.();
        }
      });

      report.on('rendered', async () => {
        setLoading(false);

        console.info('[PowerBIReport] Embed rendered.');

        // ---------------------------------------------------------
        // VERIFY CURRENT POWER BI STATE
        // ---------------------------------------------------------
        try {
          const activePage = await report.getActivePage();
          const visuals = await activePage.getVisuals();

          console.info(
            '[VERIFY AFTER RENDER] Active page:',
            activePage.name,
            activePage.displayName
          );

          console.info(
            `[VERIFY AFTER RENDER] Power BI currently contains ${visuals.length} visual(s):`,
            visuals.map((v: any) => ({
              name: v.name,
              type: v.type,
              title: v.title,
              layout: v.layout,
            }))
          );

          // -------------------------------------------------------
          // FORCE FLAT LAYOUT OUTPUT
          // console.info collapses nested objects/arrays into
          // "Array(4)" / "Object" — print each visual's layout as
          // a plain string so the actual x/y/width/height/visible
          // numbers are visible without manual expansion.
          // -------------------------------------------------------
          visuals.forEach((v: any, i: number) => {
            console.info(
              `[VERIFY LAYOUT ${i}] name=${v.name} type=${v.type} layout=${JSON.stringify(
                v.layout
              )}`
            );
          });

          // IMPORTANT: This tells us whether the visuals survived reload.
          if (hasRenderedOnceRef.current) {
            console.info(
              `[VERIFY AFTER RELOAD] Power BI contains ${visuals.length} visual(s) after reload.`
            );

            if (visuals.length === 0) {
              console.error(
                '[VERIFY AFTER RELOAD] ZERO VISUALS AFTER RELOAD — saved visuals are not being restored/rendered.'
              );
            } else {
              console.info(
                '[VERIFY AFTER RELOAD] Visuals survived reload:',
                visuals.map((v: any) => ({
                  name: v.name,
                  type: v.type,
                  title: v.title,
                }))
              );

              visuals.forEach((v: any, i: number) => {
                console.info(
                  `[VERIFY AFTER RELOAD LAYOUT ${i}] name=${v.name} layout=${JSON.stringify(
                    v.layout
                  )}`
                );
              });
            }

            return;
          }
        } catch (err) {
          console.error(
            '[VERIFY AFTER RENDER] Failed to inspect Power BI visuals:',
            err
          );
        }

        // ---------------------------------------------------------
        // FIRST RENDER ONLY
        // ---------------------------------------------------------
        if (hasRenderedOnceRef.current) {
          return;
        }

        hasRenderedOnceRef.current = true;

        console.info(
          '[PowerBIReport] First render — safe to apply visuals now.'
        );

        const currentVisuals = visualsToApplyRef.current;

        if (currentVisuals && !visualsAppliedRef.current) {
          await applyVisualsToReport(report, currentVisuals);
        }
      });

      report.on('error', (event: any) => {
        console.error(
          '[PowerBIReport] Edit-mode embed failed:',
          JSON.stringify(event?.detail, null, 2)
        );

        if (!editRetriedRef.current) {
          editRetriedRef.current = true;
          console.warn('[PowerBIReport] Retrying edit-mode embed once after a short delay...');
          hasRenderedOnceRef.current = false;
          powerbi.reset(containerRef.current!);
          setTimeout(() => {
            if (containerRef.current) embed(token);
          }, 2500);
          return;
        }

        console.error('[PowerBIReport] Edit-mode retry also failed, falling back to view mode:', event?.detail);
        setIsViewOnlyMode(true);
        hasRenderedOnceRef.current = false;
        powerbi.reset(containerRef.current!);

        const viewConfig = {
          ...baseConfig,
          viewMode: pbi.models.ViewMode.View,
          permissions: pbi.models.Permissions.Read,
        };
        const viewReport = powerbi.embed(containerRef.current!, viewConfig);
        reportInstanceRef.current = viewReport;

        viewReport.on('loaded', () => {
          setLoading(false);
          console.warn('[PowerBIReport] Report loaded in View-Only mode.');
          if (!hasFiredOnLoadedRef.current) {
            hasFiredOnLoadedRef.current = true;
            onLoaded?.();
          }
          const summary = {
            applied: 0,
            skipped: visualsToApplyRef.current?.pages?.[0]?.visuals?.length ?? 0,
            reason: 'Embed token lacks Edit permissions (fell back to View mode).',
          };
          setVisualSummary(summary);
          onVisualsApplied?.(summary);
        });

        viewReport.on('error', (e: any) => {
          const message = e?.detail?.message ?? 'Report failed to load';
          setEmbedError(message);
          setLoading(false);
          if (!hasFiredOnLoadedRef.current) {
            hasFiredOnLoadedRef.current = true;
            onLoaded?.();
          }
          onVisualsApplied?.({ applied: 0, skipped: 0, reason: message });
        });
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to initialize Power BI embed';
      setEmbedError(message);
      setLoading(false);
      if (!hasFiredOnLoadedRef.current) {
        hasFiredOnLoadedRef.current = true;
        onLoaded?.();
      }
      onVisualsApplied?.({ applied: 0, skipped: 0, reason: message });
    }
  };

  useEffect(() => {
    if (result.embed_url && result.embed_token && result.report_id) {
      embed(result.embed_token);
    } else {
      setLoading(false);
    }
    const container = containerRef.current;
    return () => {
      if (container) powerbi.reset(container);
    };
  }, [result.report_id, result.embed_url, result.embed_token]);

  const refreshToken = async () => {
    setRefreshing(true);
    try {
      const { embed_token } = await powerbiApi.refreshEmbedToken({
        workspace_id: result.workspace_id,
        report_id: result.report_id,
        dataset_id: result.dataset_id,
      });
      if (reportInstanceRef.current?.setAccessToken) {
        await reportInstanceRef.current.setAccessToken(embed_token);
      } else {
        await embed(embed_token);
      }
    } catch (err) {
      console.error('[PowerBIReport] Token refresh failed:', err);
    } finally {
      setRefreshing(false);
    }
  };

  useEffect(() => {
    const interval = setInterval(refreshToken, 50 * 60 * 1000);
    return () => clearInterval(interval);
  }, [result.report_id]);

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', height: 'calc(100vh - 180px)', minHeight: '600px' }}>
      <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', mb: 1 }}>
        <Typography variant="body2" color="text.secondary">
          {workspaceName}
        </Typography>
        <Stack direction="row" spacing={1}>
          <Button
            size="small"
            startIcon={<OpenInNewRoundedIcon />}
            onClick={() => window.open(result.edit_url, '_blank')}
          >
            Open in Power BI
          </Button>
          <Button
            size="small"
            startIcon={<RefreshRoundedIcon sx={refreshing ? { animation: `${spin} 1s linear infinite` } : undefined} />}
            onClick={refreshToken}
            disabled={refreshing}
          >
            Refresh
          </Button>
        </Stack>
      </Stack>

      {visualSummary && (
        <Alert
          severity={visualSummary.applied > 0 ? 'success' : 'warning'}
          sx={{ mb: 1 }}
          onClose={() => setVisualSummary(null)}
        >
          Applied {visualSummary.applied} visual(s). Skipped: {visualSummary.skipped}.
          {visualSummary.reason && ` Reason: ${visualSummary.reason}`}
        </Alert>
      )}

      <Box sx={{ position: 'relative', flex: 1, border: '1px solid', borderColor: 'divider', borderRadius: 1, overflow: 'hidden' }}>
        {loading && (
          <Box
            sx={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 2,
              bgcolor: 'background.paper',
              zIndex: 2,
            }}
          >
            <CircularProgress />
            <Typography variant="body2" color="text.secondary">
              Loading your Power BI report…
            </Typography>
            <Typography variant="caption" color="text.secondary">
              Opening in edit mode
            </Typography>
          </Box>
        )}

        {embedError && !loading && (
          <Box
            sx={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 2,
              bgcolor: 'background.paper',
              zIndex: 2,
              p: 3,
            }}
          >
            <Alert severity="error" sx={{ maxWidth: 420 }}>
              {embedError}
            </Alert>
            <Stack direction="row" spacing={1.5}>
              <Button
                variant="contained"
                startIcon={<OpenInNewRoundedIcon />}
                onClick={() => window.open(result.edit_url, '_blank')}
              >
                Open in Power BI
              </Button>
              <Button
                variant="outlined"
                onClick={() => result.embed_token && embed(result.embed_token)}
              >
                Retry
              </Button>
            </Stack>
          </Box>
        )}

        {applyingVisuals && !loading && (
          <Box
            sx={{
              position: 'absolute',
              top: 8,
              right: 8,
              zIndex: 2,
              bgcolor: 'background.paper',
              px: 1.5,
              py: 0.5,
              borderRadius: 1,
              boxShadow: 1,
              display: 'flex',
              alignItems: 'center',
              gap: 1,
            }}
          >
            <CircularProgress size={14} />
            <Typography variant="caption" color="text.secondary">
              Adding visuals to report…
            </Typography>
          </Box>
        )}

        <div ref={containerRef} style={{ width: '100%', height: '100%' }} />
      </Box>
    </Box>
  );
}