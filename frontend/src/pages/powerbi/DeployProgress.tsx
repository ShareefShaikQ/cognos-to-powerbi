import { Box, Paper, Stack, Stepper, Step, StepLabel, Typography, Button, Alert, CircularProgress } from '@mui/material';
import type { StepIconProps } from '@mui/material';
import CheckCircleRoundedIcon from '@mui/icons-material/CheckCircleRounded';
import RadioButtonUncheckedRoundedIcon from '@mui/icons-material/RadioButtonUncheckedRounded';
import VisibilityRoundedIcon from '@mui/icons-material/VisibilityRounded';

export type DeployStage = 'pushing' | 'creating' | 'binding' | 'done' | 'error';

const STAGE_ORDER: DeployStage[] = ['pushing', 'creating', 'binding', 'done'];

const STAGE_LABELS: Record<Exclude<DeployStage, 'error'>, string> = {
  pushing: 'Pushing data to Power BI',
  creating: 'Creating report',
  binding: 'Binding data to visuals',
  done: 'Deployed',
};

function stageIndex(stage: DeployStage): number {
  const idx = STAGE_ORDER.indexOf(stage);
  return idx === -1 ? STAGE_ORDER.length - 1 : idx;
}

function StepIcon(props: StepIconProps) {
  const { active, completed } = props;
  if (completed) return <CheckCircleRoundedIcon color="primary" fontSize="small" />;
  if (active) return <CircularProgress size={18} thickness={5} />;
  return <RadioButtonUncheckedRoundedIcon color="disabled" fontSize="small" />;
}

interface Props {
  stage: DeployStage;
  errorMessage?: string | null;
  onViewReport: () => void;
  onRetry?: () => void;
}

export default function DeployProgress({ stage, errorMessage, onViewReport, onRetry }: Props) {
  const activeIndex = stageIndex(stage);
  const isDone = stage === 'done';
  const isError = stage === 'error';

  return (
    <Paper variant="outlined" sx={{ p: 4, maxWidth: 480, mx: 'auto', mt: 6 }}>
      {isError ? (
        <Stack spacing={2} sx={{ alignItems: 'center', textAlign: 'center' }}>
          <Alert severity="error" sx={{ width: '100%' }}>
            {errorMessage ?? 'Deployment failed.'}
          </Alert>
          {onRetry && (
            <Button variant="contained" onClick={onRetry}>
              Try again
            </Button>
          )}
        </Stack>
      ) : (
        <Stack spacing={3}>
          <Stepper activeStep={activeIndex} orientation="vertical">
            {STAGE_ORDER.map((s) => (
              <Step key={s} completed={stageIndex(stage) > STAGE_ORDER.indexOf(s) || (isDone && s === 'done')}>
                <StepLabel slots={{ stepIcon: StepIcon }}>
                  <Typography variant="body2" sx={{ fontWeight: s === stage ? 600 : 400 }}>
                    {STAGE_LABELS[s]}
                  </Typography>
                </StepLabel>
              </Step>
            ))}
          </Stepper>

          {isDone && (
            <Box sx={{ textAlign: 'center', pt: 1 }}>
              <CheckCircleRoundedIcon color="primary" sx={{ fontSize: 40, mb: 1 }} />
              <Typography sx={{ fontWeight: 700, mb: 2 }}>
                Report deployed successfully
              </Typography>
              <Button
                variant="contained"
                startIcon={<VisibilityRoundedIcon />}
                onClick={onViewReport}
              >
                View Report
              </Button>
            </Box>
          )}
        </Stack>
      )}
    </Paper>
  );
}