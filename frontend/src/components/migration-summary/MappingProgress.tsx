import { Paper, Typography, Box, LinearProgress, Stack, Chip } from '@mui/material';
import type { MigrationSummary } from '../../types/migration';

interface MappingProgressProps {
  summary: MigrationSummary;
}

export function MappingProgress({ summary }: MappingProgressProps) {
  const total = summary.totalVisuals || summary.ruleMappedCount + summary.aiMappedCount + summary.needsReviewCount || 1;
  const rulePct = Math.round((summary.ruleMappedCount / total) * 100);
  const aiPct = Math.round((summary.aiMappedCount / total) * 100);
  const reviewPct = Math.round((summary.needsReviewCount / total) * 100);

  return (
    <Paper variant="outlined" sx={{ p: 2.5, height: '100%' }}>
      <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 2 }}>
        Mapping progress
      </Typography>
      <Stack spacing={2}>
        <Box>
          <Stack direction="row" sx={{ justifyContent: 'space-between', mb: 0.5 }}>
            <Typography variant="body2">Rule mapped</Typography>
            <Chip size="small" label={summary.ruleMappedCount} color="success" variant="outlined" />
          </Stack>
          <LinearProgress variant="determinate" value={rulePct} color="success" sx={{ height: 6, borderRadius: 3 }} />
        </Box>
        <Box>
          <Stack direction="row" sx={{ justifyContent: 'space-between', mb: 0.5 }}>
            <Typography variant="body2">AI mapped</Typography>
            <Chip size="small" label={summary.aiMappedCount} color="info" variant="outlined" />
          </Stack>
          <LinearProgress variant="determinate" value={aiPct} color="info" sx={{ height: 6, borderRadius: 3 }} />
        </Box>
        <Box>
          <Stack direction="row" sx={{ justifyContent: 'space-between', mb: 0.5 }}>
            <Typography variant="body2">Needs review</Typography>
            <Chip size="small" label={summary.needsReviewCount} color="warning" variant="outlined" />
          </Stack>
          <LinearProgress variant="determinate" value={reviewPct} color="warning" sx={{ height: 6, borderRadius: 3 }} />
        </Box>
      </Stack>
    </Paper>
  );
}
