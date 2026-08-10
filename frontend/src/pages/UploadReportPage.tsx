import { useState } from 'react';
import { Box, Paper, Stack, Button, LinearProgress, Typography, Alert, Stepper, Step, StepLabel } from '@mui/material';
import PlayArrowRoundedIcon from '@mui/icons-material/PlayArrowRounded';
import { useNavigate } from 'react-router-dom';
import { useSnackbar } from 'notistack';
import { PageHeader } from '../components/common/PageHeader';
import { Dropzone } from '../components/upload/Dropzone';
import { useUploadMigration, useRunMigration } from '../hooks/useMigrationMutations';
import { useMigrationContext } from '../context/MigrationContext';
import { normalizeApiError } from '../services/httpClient';

type FlowStep = 'select' | 'uploading' | 'uploaded' | 'running' | 'complete';

const STEP_LABELS: { key: FlowStep; label: string }[] = [
  { key: 'select', label: 'Select file' },
  { key: 'uploading', label: 'Upload' },
  { key: 'running', label: 'Run migration' },
  { key: 'complete', label: 'Review results' },
];

export default function UploadReportPage() {
  const navigate = useNavigate();
  const { enqueueSnackbar } = useSnackbar();
  const { setActiveMigrationId, recordMigration } = useMigrationContext();

  const [file, setFile] = useState<File | null>(null);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [migrationId, setMigrationId] = useState<string | null>(null);
  const [step, setStep] = useState<FlowStep>('select');

  const uploadMutation = useUploadMigration();
  const runMutation = useRunMigration();

  const stepIndex = STEP_LABELS.findIndex((s) => s.key === step);

  const handleUpload = () => {
    if (!file) return;
    setStep('uploading');
    setUploadProgress(0);
    uploadMutation.mutate(
      { file, onProgress: setUploadProgress },
      {
        onSuccess: (res) => {
          setMigrationId(res.migrationId);
          setStep('uploaded');
          enqueueSnackbar(`Uploaded ${res.fileName}`, { variant: 'success' });
        },
        onError: (err) => {
          setStep('select');
          enqueueSnackbar(normalizeApiError(err).message, { variant: 'error' });
        },
      }
    );
  };

  const handleRunMigration = () => {
    if (!migrationId) return;
    setStep('running');
    runMutation.mutate(migrationId, {
      onSuccess: (res) => {
        setStep('complete');
        setActiveMigrationId(res.migrationId);
        recordMigration({
          migrationId: res.migrationId,
          reportName: file?.name.replace(/\.xml$/i, '') ?? 'Untitled report',
          createdAt: new Date().toISOString(),
          status: 'complete',
        });
        enqueueSnackbar('Migration completed successfully', { variant: 'success' });
        navigate(`/migrations/${res.migrationId}/summary`);
      },
      onError: (err) => {
        setStep('uploaded');
        enqueueSnackbar(normalizeApiError(err).message, { variant: 'error' });
      },
    });
  };

  return (
    <Box>
      <PageHeader
        title="Upload Cognos Report"
        description="Upload a Cognos XML export to start a new migration into Power BI."
      />

      <Paper variant="outlined" sx={{ p: 3, mb: 3 }}>
        <Stepper activeStep={stepIndex} alternativeLabel>
          {STEP_LABELS.map((s) => (
            <Step key={s.key}>
              <StepLabel>{s.label}</StepLabel>
            </Step>
          ))}
        </Stepper>
      </Paper>

      <Paper variant="outlined" sx={{ p: 4 }}>
        <Stack spacing={3}>
          <Dropzone file={file} onFileSelected={setFile} disabled={step === 'uploading' || step === 'running'} />

          {step === 'uploading' && (
            <Box>
              <LinearProgress variant="determinate" value={uploadProgress} sx={{ height: 8, borderRadius: 4 }} />
              <Typography variant="caption" color="text.secondary" sx={{ mt: 0.5, display: 'block' }}>
                Uploading… {uploadProgress}%
              </Typography>
            </Box>
          )}

          {step === 'running' && (
            <Box>
              <LinearProgress sx={{ height: 8, borderRadius: 4 }} />
              <Typography variant="caption" color="text.secondary" sx={{ mt: 0.5, display: 'block' }}>
                Running parser, complexity analysis, rule mapping, AI mapping, and semantic model generation…
              </Typography>
            </Box>
          )}

          {migrationId && step === 'uploaded' && (
            <Alert severity="success" variant="outlined">
              File uploaded. Migration ID <strong>{migrationId}</strong> — run the migration to parse, map, and
              generate the semantic model.
            </Alert>
          )}

          <Stack direction="row" spacing={2}>
            {(step === 'select' || step === 'uploading') && (
              <Button
                variant="contained"
                startIcon={<PlayArrowRoundedIcon />}
                disabled={!file || step === 'uploading'}
                onClick={handleUpload}
              >
                Upload
              </Button>
            )}
            {(step === 'uploaded' || step === 'running') && (
              <Button
                variant="contained"
                color="secondary"
                startIcon={<PlayArrowRoundedIcon />}
                disabled={step === 'running'}
                onClick={handleRunMigration}
              >
                Run Migration
              </Button>
            )}
          </Stack>
        </Stack>
      </Paper>
    </Box>
  );
}
