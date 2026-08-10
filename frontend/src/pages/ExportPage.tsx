import { useEffect, useState } from 'react';
import {
  Box,
  Paper,
  Stack,
  Typography,
  FormControlLabel,
  Checkbox,
  Button,
  Alert,
  LinearProgress,
  List,
  ListItem,
  ListItemText,
  IconButton,
  Tooltip,
} from '@mui/material';
import FileDownloadRoundedIcon from '@mui/icons-material/FileDownloadRounded';
import ArchiveRoundedIcon from '@mui/icons-material/ArchiveRounded';
import BoltRoundedIcon from '@mui/icons-material/BoltRounded';
import { useParams, useNavigate } from 'react-router-dom';
import { useSnackbar } from 'notistack';
import { PageHeader } from '../components/common/PageHeader';
import { useExportProject } from '../hooks/useMigrationMutations';
import { useMigrationContext } from '../context/MigrationContext';
import { migrationService } from '../services/migrationService';
import { normalizeApiError } from '../services/httpClient';
import type { ExportResponse } from '../types/api';

export default function ExportPage() {
  const { migrationId } = useParams<{ migrationId: string }>();
  const navigate = useNavigate();
  const { setActiveMigrationId } = useMigrationContext();
  const { enqueueSnackbar } = useSnackbar();

  const [includeSemanticModel, setIncludeSemanticModel] = useState(true);
  const [includeReport, setIncludeReport] = useState(true);
  const [uploadToBlob, setUploadToBlob] = useState(false);
  const [history, setHistory] = useState<ExportResponse[]>([]);

  const exportMutation = useExportProject();

  useEffect(() => {
    if (migrationId) setActiveMigrationId(migrationId);
  }, [migrationId, setActiveMigrationId]);

  if (!migrationId) return <Alert severity="warning">No migration selected. Upload a report first.</Alert>;

  const handleExport = () => {
    exportMutation.mutate(
      { migrationId, includeSemanticModel, includeReport, uploadToBlob },
      {
        onSuccess: (res) => {
          setHistory((prev) => [res, ...prev]);
          enqueueSnackbar('Export generated successfully', { variant: 'success' });
        },
        onError: (err) => {
          enqueueSnackbar(normalizeApiError(err).message, { variant: 'error' });
        },
      }
    );
  };

  return (
    <Box>
      <PageHeader
        title="Export"
        description="Generate the final PBIP project — semantic model, report, and Power Query — ready to open in Power BI Desktop."
      />

      <Stack spacing={3}>
        <Paper variant="outlined" sx={{ p: 3 }}>
          <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 1.5 }}>
            <ArchiveRoundedIcon sx={{ fontSize: 18, mr: 1, verticalAlign: 'text-bottom' }} />
            Generate PBIP
          </Typography>
          <Stack spacing={0.5} sx={{ mb: 2 }}>
            <FormControlLabel
              control={<Checkbox checked={includeSemanticModel} onChange={(e) => setIncludeSemanticModel(e.target.checked)} />}
              label="Include semantic model (TMDL)"
            />
            <FormControlLabel
              control={<Checkbox checked={includeReport} onChange={(e) => setIncludeReport(e.target.checked)} />}
              label="Include report (PBIR)"
            />
            <FormControlLabel
              control={<Checkbox checked={uploadToBlob} onChange={(e) => setUploadToBlob(e.target.checked)} />}
              label="Upload to Azure Blob after export"
            />
          </Stack>

          {exportMutation.isPending && <LinearProgress sx={{ mb: 2, height: 6, borderRadius: 3 }} />}

          {exportMutation.isError && (
            <Alert severity="error" sx={{ mb: 2 }}>
              {normalizeApiError(exportMutation.error).message}
            </Alert>
          )}

          <Button
            variant="contained"
            startIcon={<ArchiveRoundedIcon />}
            onClick={handleExport}
            disabled={exportMutation.isPending || (!includeSemanticModel && !includeReport)}
          >
            {exportMutation.isPending ? 'Generating…' : 'Generate export'}
          </Button>
        </Paper>

        <Paper variant="outlined" sx={{ p: 3 }}>
          <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 1.5 }}>
            <BoltRoundedIcon sx={{ fontSize: 18, mr: 1, verticalAlign: 'text-bottom' }} />
            Deploy to Power BI
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            Skip the manual .pbip import — sign in with Microsoft and publish this report
            straight to a Power BI workspace, ready to edit in the browser.
          </Typography>
          <Button
            variant="contained"
            startIcon={<BoltRoundedIcon />}
            onClick={() => navigate(`/migrations/${migrationId}/deploy-powerbi`)}
          >
            Deploy to Power BI
          </Button>
        </Paper>

        <Paper variant="outlined" sx={{ p: 3 }}>
          <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 1.5 }}>
            Downloads
          </Typography>
          {history.length === 0 ? (
            <Typography variant="body2" color="text.secondary">
              No exports generated yet for this migration.
            </Typography>
          ) : (
            <List disablePadding>
              {history.map((item, i) => (
                <ListItem
                  key={`${item.fileName}-${i}`}
                  divider={i < history.length - 1}
                  secondaryAction={
                    <Tooltip title="Download">
                      <IconButton
                        edge="end"
                        component="a"
                        href={item.downloadUrl.startsWith('http') ? item.downloadUrl : migrationService.downloadUrl(item.fileName)}
                        download
                      >
                        <FileDownloadRoundedIcon />
                      </IconButton>
                    </Tooltip>
                  }
                >
                  <ListItemText
                    primary={item.fileName}
                    secondary={[
                      item.sizeBytes ? `${(item.sizeBytes / 1024 / 1024).toFixed(2)} MB` : null,
                      item.blobUrl ? 'Uploaded to Blob' : null,
                    ]
                      .filter(Boolean)
                      .join(' · ') || 'Ready to download'}
                  />
                </ListItem>
              ))}
            </List>
          )}
        </Paper>
      </Stack>
    </Box>
  );
}
