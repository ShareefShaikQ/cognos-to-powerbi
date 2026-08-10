import { useEffect, useMemo, useState } from 'react';
import { useParams, useLocation } from 'react-router-dom';
import {
  Alert,
  Box,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Stack,
  Button,
  Typography,
  CircularProgress,
} from '@mui/material';
import CheckCircleRoundedIcon from '@mui/icons-material/CheckCircleRounded';
import ArrowBackRoundedIcon from '@mui/icons-material/ArrowBackRounded';
import { useSnackbar } from 'notistack';

import { PageHeader } from '../components/common/PageHeader';
import { useMigrationContext } from '../context/MigrationContext';
import {
  useMigrationSummary,
  useReportLayout,
  useCognosVisuals,
  useSemanticModel,
} from '../hooks/useMigrationData';
import {
  getStoredPbiToken,
  isPbiAuthFresh,
  powerbiApi,
  normalizeApiError,
  type DeployResult,
  type PowerBIWorkspace,
} from '../services/powerbiApi';
import { visualsFromReportLayout } from '../features/powerbi-deploy/buildVisualsPayload';
import { buildDesignerReportFromCognos } from '../features/report-authoring/fromCognos';

import PowerBIMicrosoftLogin from './powerbi/PowerBIMicrosoftLogin';
import PowerBIWorkspaces from './powerbi/PowerBIWorkspaces';
import PowerBIReport from './powerbi/PowerBIReport';

type Step = 'checking' | 'microsoft' | 'workspaces' | 'report';

export default function PowerBIDeployPage() {
  const { migrationId } = useParams<{ migrationId: string }>();
  const location = useLocation();
  const { setActiveMigrationId } = useMigrationContext();
  const { enqueueSnackbar } = useSnackbar();

  const { data: summary } = useMigrationSummary(migrationId ?? null);
  const { data: reportLayout } = useReportLayout(migrationId ?? null);
  const { data: cognosVisuals } = useCognosVisuals(migrationId ?? null);
  const { data: model } = useSemanticModel(migrationId ?? null);

  // Constructs the DesignerReport schema required by the Authoring SDK.
  // Prioritizes custom saved canvas layouts, falling back to parsed Cognos visuals + semantic model.
  const designerReport = useMemo(() => {
    // Carry the Cognos prompts (Year/Region/Category, etc.) through as
    // Slicer visuals so the deployed report has SOME way to filter --
    // otherwise every visual aggregates the whole table and will never
    // match a Cognos screenshot taken with prompts selected.
    const promptFilters = summary?.promptParameters;
    if (reportLayout && reportLayout.pages.some((p) => p.visuals.length > 0)) {
      const page = reportLayout.pages[0];
      return buildDesignerReportFromCognos(page.visuals, model, promptFilters);
    }
    if (cognosVisuals && cognosVisuals.length > 0) {
      return buildDesignerReportFromCognos(cognosVisuals, model, promptFilters);
    }
    return undefined;
  }, [reportLayout, cognosVisuals, model, summary]);

  const [step, setStep] = useState<Step>('checking');
  const [selectedWorkspaceName, setSelectedWorkspaceName] = useState('');
  const [isDeploying, setIsDeploying] = useState(false);
  const [deployError, setDeployError] = useState<string | null>(null);
  const [deployResult, setDeployResult] = useState<DeployResult | null>(null);
  const [showSuccess, setShowSuccess] = useState(false);

  useEffect(() => {
    if (migrationId) {
      setActiveMigrationId(migrationId);
    }
  }, [migrationId, setActiveMigrationId]);

  // Verify stored Microsoft OAuth tokens on mount
  useEffect(() => {
    const checkAuthStatus = async () => {
      const token = getStoredPbiToken();
      if (!token || !isPbiAuthFresh()) {
        setStep('microsoft');
        return;
      }
      const ok = await powerbiApi.checkAuth();
      setStep(ok ? 'workspaces' : 'microsoft');
    };

    checkAuthStatus();
  }, []);

  if (!migrationId) {
    return <Alert severity="warning">No migration selected. Upload and run a migration first.</Alert>;
  }

  const handleDeploy = async (workspace: PowerBIWorkspace, reportName: string) => {
    setSelectedWorkspaceName(workspace.name);
    setIsDeploying(true);
    setDeployError(null);

    try {
      const visuals = reportLayout ? visualsFromReportLayout(reportLayout) : [];
      const result = await powerbiApi.deploy({
        migration_id: migrationId,
        report_name: reportName,
        target_workspace_id: workspace.id,
        visuals,
        detected_structure: { domain: summary?.package ?? 'General' },
      });

      setDeployResult(result);
      setShowSuccess(true);
    } catch (err) {
      const parsedError = normalizeApiError(err).message;
      setDeployError(parsedError);
      enqueueSnackbar(parsedError, { variant: 'error' });
    } finally {
      setIsDeploying(false);
    }
  };

  const handleResetWorkspace = () => {
    setDeployResult(null);
    setShowSuccess(false);
  };

  return (
    <Box>
      <PageHeader
        title="Deploy to Power BI"
        description="Sign in with Microsoft, pick a destination workspace, and publish this report with its bound visuals."
      />

      {step === 'checking' && (
        <Stack sx={{ alignItems: 'center', py: 8 }}>
          <CircularProgress size={28} />
          <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
            Verifying Power BI credentials…
          </Typography>
        </Stack>
      )}

      {step === 'microsoft' && <PowerBIMicrosoftLogin returnTo={location.pathname} />}

      {step === 'workspaces' && !deployResult && (
        <>
          <PowerBIWorkspaces
            defaultReportName={summary?.reportName ?? 'Migrated Report'}
            isDeploying={isDeploying}
            onDeploy={handleDeploy}
          />
          {deployError && (
            <Alert severity="error" sx={{ mt: 2 }} onClose={() => setDeployError(null)}>
              {deployError}
            </Alert>
          )}
        </>
      )}

      {step === 'workspaces' && deployResult && !showSuccess && (
        <Box>
          <Box sx={{ mb: 2, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <Button
              size="small"
              startIcon={<ArrowBackRoundedIcon />}
              onClick={handleResetWorkspace}
            >
              Select Different Workspace
            </Button>
          </Box>
          
          <PowerBIReport
            result={deployResult}
            workspaceName={selectedWorkspaceName}
            visualsToApply={designerReport}
          />
        </Box>
      )}

      {/* Success Dialog */}
      <Dialog open={showSuccess} onClose={() => setShowSuccess(false)} maxWidth="xs" fullWidth>
        {/* component="div" prevents MUI DialogTitle from outputting an <h2> around the inner <h6> <Typography> */}
        <DialogTitle component="div" sx={{ textAlign: 'center', pt: 4 }}>
          <CheckCircleRoundedIcon color="primary" sx={{ fontSize: 48, mb: 1 }} />
          <Typography variant="h6" sx={{ fontWeight: 700 }}>
            Success!
          </Typography>
        </DialogTitle>
        <DialogContent sx={{ textAlign: 'center' }}>
          <Typography color="text.secondary">
            Report migrated to "{selectedWorkspaceName}"
          </Typography>
          {deployResult?.rows_pushed && (
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
              {deployResult.rows_pushed.fact_generic} KPI rows · {deployResult.rows_pushed.fact_visual_points} visual rows
            </Typography>
          )}
        </DialogContent>
        <DialogActions sx={{ justifyContent: 'center', pb: 3 }}>
          <Button variant="contained" onClick={() => setShowSuccess(false)}>
            View Report Canvas
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}