import { Paper, Stack, Typography, Box } from '@mui/material';
import CheckCircleRoundedIcon from '@mui/icons-material/CheckCircleRounded';
import ErrorRoundedIcon from '@mui/icons-material/ErrorRounded';
import RadioButtonUncheckedRoundedIcon from '@mui/icons-material/RadioButtonUncheckedRounded';
import PendingRoundedIcon from '@mui/icons-material/PendingRounded';
import type { MigrationStage, MigrationStageState, StageStatus } from '../../types/migration';

const STAGE_LABELS: Record<MigrationStage, string> = {
  upload: 'Upload',
  parse: 'Parse XML',
  complexity: 'Complexity',
  rule_mapping: 'Rule Mapping',
  ai_mapping: 'AI Mapping',
  semantic_model: 'Semantic Model',
  report: 'Report',
  export: 'Export',
};

const DEFAULT_ORDER: MigrationStage[] = [
  'upload',
  'parse',
  'complexity',
  'rule_mapping',
  'ai_mapping',
  'semantic_model',
  'report',
  'export',
];

function iconFor(status: StageStatus) {
  if (status === 'complete') return <CheckCircleRoundedIcon fontSize="small" color="success" />;
  if (status === 'failed') return <ErrorRoundedIcon fontSize="small" color="error" />;
  if (status === 'in_progress') return <PendingRoundedIcon fontSize="small" color="warning" />;
  return <RadioButtonUncheckedRoundedIcon fontSize="small" color="disabled" />;
}

interface PipelineTimelineProps {
  stages: MigrationStageState[];
}

export function PipelineTimeline({ stages }: PipelineTimelineProps) {
  const byStage = new Map(stages.map((s) => [s.stage, s]));
  const ordered: MigrationStageState[] = DEFAULT_ORDER.map(
    (stage) => byStage.get(stage) ?? { stage, status: 'pending' as StageStatus }
  );

  return (
    <Paper variant="outlined" sx={{ p: 2.5 }}>
      <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 2 }}>
        Pipeline
      </Typography>
      <Stack direction="row" spacing={0} sx={{ overflowX: 'auto' }}>
        {ordered.map((s, i) => (
          <Stack key={s.stage} direction="row" sx={{ alignItems: 'center', flex: '0 0 auto' }}>
            <Stack spacing={0.5} sx={{ alignItems: 'center', minWidth: 92 }}>
              {iconFor(s.status)}
              <Typography variant="caption" sx={{ fontWeight: 600, textAlign: 'center' }}>
                {STAGE_LABELS[s.stage]}
              </Typography>
              {s.detail && (
                <Typography variant="caption" color="text.secondary" sx={{ fontSize: 10, textAlign: 'center' }}>
                  {s.detail}
                </Typography>
              )}
            </Stack>
            {i < ordered.length - 1 && (
              <Box
                sx={{
                  width: 32,
                  height: 2,
                  bgcolor: ordered[i + 1].status !== 'pending' ? 'primary.main' : 'divider',
                  mb: 2.5,
                }}
              />
            )}
          </Stack>
        ))}
      </Stack>
    </Paper>
  );
}
