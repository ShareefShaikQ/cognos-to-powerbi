import { useState } from 'react';
import {
  Box,
  Paper,
  Stack,
  Typography,
  TextField,
  Button,
  Switch,
  FormControlLabel,
  Alert,
  Divider,
} from '@mui/material';
import SaveRoundedIcon from '@mui/icons-material/SaveRounded';
import RefreshRoundedIcon from '@mui/icons-material/RefreshRounded';
import { useSnackbar } from 'notistack';
import { PageHeader } from '../components/common/PageHeader';
import { useSettings } from '../context/SettingsContext';
import { useThemeMode } from '../context/ThemeModeContext';
import { useHealth } from '../hooks/useHealth';
import { normalizeApiError } from '../services/httpClient';

export default function SettingsPage() {
  const { backendUrl, setBackendUrl, azureConfig, setAzureConfig, developerMode, setDeveloperMode } = useSettings();
  const { mode, toggleMode } = useThemeMode();
  const { enqueueSnackbar } = useSnackbar();

  const [backendDraft, setBackendDraft] = useState(backendUrl);
  const [azureDraft, setAzureDraft] = useState(azureConfig);

  const { data: health, isError, isLoading, refetch, isFetching } = useHealth();

  const handleSaveBackend = () => {
    setBackendUrl(backendDraft.trim().replace(/\/$/, ''));
    enqueueSnackbar('Backend URL updated', { variant: 'success' });
    refetch();
  };

  const handleSaveAzure = () => {
    setAzureConfig(azureDraft);
    enqueueSnackbar('Azure storage settings saved', { variant: 'success' });
  };

  return (
    <Box>
      <PageHeader title="Settings" description="Configure the backend connection, storage, and workspace preferences." />

      <Stack spacing={3}>
        <Paper variant="outlined" sx={{ p: 3 }}>
          <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 1.5 }}>
            Backend URL
          </Typography>
          <Stack direction="row" spacing={2} sx={{ alignItems: 'center', mb: 1.5 }}>
            <TextField
              fullWidth
              size="small"
              value={backendDraft}
              onChange={(e) => setBackendDraft(e.target.value)}
              placeholder="http://localhost:8000"
            />
            <Button variant="contained" startIcon={<SaveRoundedIcon />} onClick={handleSaveBackend}>
              Save
            </Button>
          </Stack>

          <Stack direction="row" spacing={2} sx={{ alignItems: 'center' }}>
            <Button size="small" startIcon={<RefreshRoundedIcon />} onClick={() => refetch()} disabled={isFetching}>
              Test connection
            </Button>
            {isLoading ? (
              <Typography variant="caption" color="text.secondary">
                Checking…
              </Typography>
            ) : isError ? (
              <Alert severity="error" variant="outlined" sx={{ py: 0 }}>
                Could not reach {backendUrl}
              </Alert>
            ) : health ? (
              <Alert severity="success" variant="outlined" sx={{ py: 0 }}>
                Connected — status: {health.status}
              </Alert>
            ) : null}
          </Stack>
        </Paper>

        <Paper variant="outlined" sx={{ p: 3 }}>
          <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 1.5 }}>
            Azure Storage
          </Typography>
          <Stack spacing={2}>
            <TextField
              label="Storage account name"
              size="small"
              value={azureDraft.accountName}
              onChange={(e) => setAzureDraft({ ...azureDraft, accountName: e.target.value })}
            />
            <TextField
              label="Container name"
              size="small"
              value={azureDraft.containerName}
              onChange={(e) => setAzureDraft({ ...azureDraft, containerName: e.target.value })}
            />
            <TextField
              label="SAS token"
              size="small"
              type="password"
              value={azureDraft.sasToken}
              onChange={(e) => setAzureDraft({ ...azureDraft, sasToken: e.target.value })}
              helperText="Used only for reference in exports that upload to Blob; the backend performs the actual upload."
            />
            <Box>
              <Button variant="contained" startIcon={<SaveRoundedIcon />} onClick={handleSaveAzure}>
                Save Azure settings
              </Button>
            </Box>
          </Stack>
        </Paper>

        <Paper variant="outlined" sx={{ p: 3 }}>
          <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 1.5 }}>
            Appearance & developer options
          </Typography>
          <Stack spacing={1}>
            <FormControlLabel control={<Switch checked={mode === 'dark'} onChange={toggleMode} />} label={mode === 'dark' ? 'Dark mode' : 'Light mode'} />
            <FormControlLabel
              control={<Switch checked={developerMode} onChange={(e) => setDeveloperMode(e.target.checked)} />}
              label="Developer mode (show raw API payloads and request/response details)"
            />
          </Stack>
        </Paper>

        <Paper variant="outlined" sx={{ p: 3 }}>
          <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 1.5 }}>
            API health
          </Typography>
          {health ? (
            <Stack spacing={0.5}>
              <Typography variant="body2" color="text.secondary">
                Status: <strong>{health.status}</strong>
              </Typography>
              <Typography variant="body2" color="text.secondary">
                Blob storage: <strong>{health.blobStorage}</strong>
              </Typography>
              <Typography variant="body2" color="text.secondary">
                Power BI: <strong>{health.powerBi}</strong>
              </Typography>
              {health.version && (
                <Typography variant="body2" color="text.secondary">
                  Version: <strong>{health.version}</strong>
                </Typography>
              )}
              <Divider sx={{ my: 1 }} />
              <Typography variant="caption" color="text.secondary">
                Last checked {new Date(health.checkedAt).toLocaleTimeString()}
              </Typography>
            </Stack>
          ) : isError ? (
            <Typography variant="body2" color="error">
              {normalizeApiError(new Error('unreachable')).message}
            </Typography>
          ) : (
            <Typography variant="body2" color="text.secondary">
              Checking…
            </Typography>
          )}
        </Paper>
      </Stack>
    </Box>
  );
}
