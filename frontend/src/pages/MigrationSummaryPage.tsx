import { useEffect } from 'react';
import { Box, Grid, Paper, Typography, Chip, Stack, Alert, Skeleton, Button, Table, TableBody, TableCell, TableHead, TableRow } from '@mui/material';
import RefreshRoundedIcon from '@mui/icons-material/RefreshRounded';
import { useParams, useNavigate } from 'react-router-dom';
import { PageHeader } from '../components/common/PageHeader';
import { ComplexityChart } from '../components/migration-summary/ComplexityChart';
import { MappingProgress } from '../components/migration-summary/MappingProgress';
import { VisualCards } from '../components/migration-summary/VisualCards';
import { JsonViewer } from '../components/migration-summary/JsonViewer';
import { useMigrationSummary, useCognosVisuals } from '../hooks/useMigrationData';
import { useMigrationContext } from '../context/MigrationContext';
import { normalizeApiError } from '../services/httpClient';

const SEVERITY_COLOR = { info: 'info', warning: 'warning', error: 'error' } as const;

export default function MigrationSummaryPage() {
  const { migrationId } = useParams<{ migrationId: string }>();
  const navigate = useNavigate();
  const { setActiveMigrationId } = useMigrationContext();

  const { data: summary, isLoading, isError, error, refetch, isFetching } = useMigrationSummary(migrationId ?? null);
  const { data: visuals } = useCognosVisuals(migrationId ?? null);

  useEffect(() => {
    if (migrationId) setActiveMigrationId(migrationId);
  }, [migrationId, setActiveMigrationId]);

  if (!migrationId) {
    return <Alert severity="warning">No migration selected. Upload a report first.</Alert>;
  }

  return (
    <Box>
      <PageHeader
        title="Migration Summary"
        description={`Mapping results and complexity analysis for migration ${migrationId}`}
        actions={
          <Button startIcon={<RefreshRoundedIcon />} onClick={() => refetch()} disabled={isFetching}>
            Refresh
          </Button>
        }
      />

      {isLoading && (
        <Stack spacing={2}>
          <Skeleton variant="rounded" height={100} />
          <Skeleton variant="rounded" height={260} />
        </Stack>
      )}

      {isError && (
        <Alert severity="error" sx={{ mb: 3 }}>
          {normalizeApiError(error).message}
        </Alert>
      )}

      {summary && (
        <Stack spacing={3}>
          <Paper variant="outlined" sx={{ p: 2.5 }}>
            <Grid container spacing={2}>
              <Grid size={{ xs: 12, sm: 4 }}>
                <Typography variant="caption" color="text.secondary">
                  Report name
                </Typography>
                <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                  {summary.reportName}
                </Typography>
              </Grid>
              <Grid size={{ xs: 12, sm: 4 }}>
                <Typography variant="caption" color="text.secondary">
                  Package
                </Typography>
                <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                  {summary.package}
                </Typography>
              </Grid>
              <Grid size={{ xs: 12, sm: 4 }}>
                <Typography variant="caption" color="text.secondary">
                  Total queries
                </Typography>
                <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
                  {summary.totalQueries}
                </Typography>
              </Grid>
            </Grid>
          </Paper>

          <Grid container spacing={3}>
            <Grid size={{ xs: 12, md: 6 }}>
              <ComplexityChart breakdown={summary.complexityBreakdown} />
            </Grid>
            <Grid size={{ xs: 12, md: 6 }}>
              <MappingProgress summary={summary} />
            </Grid>
          </Grid>

          {summary.warnings.length > 0 && (
            <Paper variant="outlined" sx={{ p: 2.5 }}>
              <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 1.5 }}>
                Warnings ({summary.warnings.length})
              </Typography>
              <Stack spacing={1}>
                {summary.warnings.map((w) => (
                  <Alert key={w.id} severity={SEVERITY_COLOR[w.severity]} variant="outlined">
                    {w.message}
                    {w.source && (
                      <Typography component="span" variant="caption" color="text.secondary" sx={{ ml: 1 }}>
                        ({w.source})
                      </Typography>
                    )}
                  </Alert>
                ))}
              </Stack>
            </Paper>
          )}

          {summary.promptParameters.length > 0 && (
            <Paper variant="outlined" sx={{ p: 2.5 }}>
              <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 1.5 }}>
                Prompt parameters
              </Typography>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Name</TableCell>
                    <TableCell>Type</TableCell>
                    <TableCell>Default</TableCell>
                    <TableCell>Required</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {summary.promptParameters.map((p) => (
                    <TableRow key={p.name}>
                      <TableCell>{p.name}</TableCell>
                      <TableCell>{p.type}</TableCell>
                      <TableCell>{p.defaultValue ?? '—'}</TableCell>
                      <TableCell>
                        {p.required ? <Chip size="small" label="Required" color="primary" variant="outlined" /> : '—'}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Paper>
          )}

          <VisualCards visuals={visuals ?? []} />

          <JsonViewer data={summary.raw} />

          <Stack direction="row" spacing={2}>
            <Button variant="contained" onClick={() => navigate(`/migrations/${migrationId}/semantic-model`)}>
              View Semantic Model
            </Button>
            <Button variant="outlined" onClick={() => navigate(`/migrations/${migrationId}/author`)}>
              Continue to Report Authoring
            </Button>
          </Stack>
        </Stack>
      )}
    </Box>
  );
}
