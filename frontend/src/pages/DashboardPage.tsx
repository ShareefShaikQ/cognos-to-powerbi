import { Box, Grid, Button, Alert, Stack } from '@mui/material';
import UploadFileRoundedIcon from '@mui/icons-material/UploadFileRounded';
import DatasetRoundedIcon from '@mui/icons-material/DatasetRounded';
import TableChartRoundedIcon from '@mui/icons-material/TableChartRounded';
import FunctionsRoundedIcon from '@mui/icons-material/FunctionsRounded';
import BarChartRoundedIcon from '@mui/icons-material/BarChartRounded';
import WarningAmberRoundedIcon from '@mui/icons-material/WarningAmberRounded';
import AutoAwesomeRoundedIcon from '@mui/icons-material/AutoAwesomeRounded';
import ReportProblemRoundedIcon from '@mui/icons-material/ReportProblemRounded';
import { useNavigate } from 'react-router-dom';
import { PageHeader } from '../components/common/PageHeader';
import { KpiCard } from '../components/dashboard/KpiCard';
import { PipelineTimeline } from '../components/dashboard/PipelineTimeline';
import { StatusPanel } from '../components/dashboard/StatusPanel';
import { RecentMigrations } from '../components/dashboard/RecentMigrations';
import { useMigrationContext } from '../context/MigrationContext';
import { useMigrationSummary } from '../hooks/useMigrationData';
import { useHealth } from '../hooks/useHealth';

export default function DashboardPage() {
  const navigate = useNavigate();
  const { activeMigrationId, setActiveMigrationId, recentMigrations } = useMigrationContext();
  const { data: summary, isLoading: summaryLoading, isError: summaryError } = useMigrationSummary(activeMigrationId);
  const { data: health, isLoading: healthLoading, isError: healthError } = useHealth();

  return (
    <Box>
      <PageHeader
        title="Dashboard"
        description="Migration KPIs, pipeline progress, and backend status at a glance."
        actions={
          <Button variant="contained" startIcon={<UploadFileRoundedIcon />} onClick={() => navigate('/upload')}>
            New Migration
          </Button>
        }
      />

      {!activeMigrationId && (
        <Alert severity="info" sx={{ mb: 3 }}>
          No migration is selected. Upload a Cognos report to see KPIs and pipeline progress here.
        </Alert>
      )}

      {activeMigrationId && summaryError && (
        <Alert severity="warning" sx={{ mb: 3 }}>
          Couldn't load the migration summary for {activeMigrationId}. The backend may still be processing it.
        </Alert>
      )}

      <Grid container spacing={3}>
        <Grid size={{ xs: 12, lg: 8 }}>
          <Stack spacing={3}>
            <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 2 }}>
              <KpiCard label="Total Queries" value={summaryLoading ? '—' : summary?.totalQueries ?? 0} icon={DatasetRoundedIcon} />
              <KpiCard label="Tables" value={summaryLoading ? '—' : summary?.totalTables ?? 0} icon={TableChartRoundedIcon} />
              <KpiCard label="Measures" value={summaryLoading ? '—' : summary?.totalMeasures ?? 0} icon={FunctionsRoundedIcon} />
              <KpiCard label="Visuals" value={summaryLoading ? '—' : summary?.totalVisuals ?? 0} icon={BarChartRoundedIcon} />
              <KpiCard label="Complex Items" value={summaryLoading ? '—' : summary?.complexItemsCount ?? 0} icon={ReportProblemRoundedIcon} tone="warning" />
              <KpiCard label="AI Generated" value={summaryLoading ? '—' : summary?.aiMappedCount ?? 0} icon={AutoAwesomeRoundedIcon} tone="success" />
              <KpiCard label="Warnings" value={summaryLoading ? '—' : summary?.warnings.length ?? 0} icon={WarningAmberRoundedIcon} tone="warning" />
            </Stack>

            <PipelineTimeline stages={summary?.stages ?? []} />
          </Stack>
        </Grid>

        <Grid size={{ xs: 12, lg: 4 }}>
          <Stack spacing={3}>
            <StatusPanel health={health} isLoading={healthLoading} isError={healthError} />
            <RecentMigrations migrations={recentMigrations} onSelect={setActiveMigrationId} />
          </Stack>
        </Grid>
      </Grid>
    </Box>
  );
}
