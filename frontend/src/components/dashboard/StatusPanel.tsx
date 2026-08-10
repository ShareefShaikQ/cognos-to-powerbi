import { Paper, Stack, Typography, Box, Chip } from '@mui/material';
import CircleIcon from '@mui/icons-material/Circle';
import type { HealthResponse } from '../../types/api';

interface StatusPanelProps {
  health?: HealthResponse;
  isLoading: boolean;
  isError: boolean;
}

function StatusRow({ label, state }: { label: string; state: 'connected' | 'disconnected' | 'unknown' | 'ok' | 'degraded' | 'down' }) {
  const color = state === 'connected' || state === 'ok' ? 'success' : state === 'degraded' ? 'warning' : state === 'unknown' ? 'default' : 'error';
  const text = state === 'connected' ? 'Connected' : state === 'disconnected' ? 'Disconnected' : state === 'ok' ? 'Healthy' : state === 'degraded' ? 'Degraded' : state === 'down' ? 'Down' : 'Unknown';
  return (
    <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
      <Typography variant="body2" color="text.secondary">
        {label}
      </Typography>
      <Chip size="small" color={color} variant="outlined" icon={<CircleIcon sx={{ fontSize: '9px !important' }} />} label={text} />
    </Stack>
  );
}

export function StatusPanel({ health, isLoading, isError }: StatusPanelProps) {
  return (
    <Paper variant="outlined" sx={{ p: 2.5 }}>
      <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 2 }}>
        Backend & Storage
      </Typography>
      {isLoading ? (
        <Typography variant="body2" color="text.secondary">
          Checking backend health…
        </Typography>
      ) : isError || !health ? (
        <Typography variant="body2" color="error">
          Could not reach the backend. Check the URL in Settings.
        </Typography>
      ) : (
        <Stack spacing={1.5}>
          <StatusRow label="Backend API" state={health.status} />
          <StatusRow label="Blob storage" state={health.blobStorage} />
          <StatusRow label="Power BI" state={health.powerBi} />
          {health.version && (
            <Box>
              <Typography variant="caption" color="text.secondary">
                Backend version {health.version}
              </Typography>
            </Box>
          )}
        </Stack>
      )}
    </Paper>
  );
}
