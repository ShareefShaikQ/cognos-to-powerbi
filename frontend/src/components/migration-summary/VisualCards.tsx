import { Paper, Typography, Grid, Chip, Stack } from '@mui/material';
import BarChartRoundedIcon from '@mui/icons-material/BarChartRounded';
import type { CognosVisual } from '../../types/visuals';

const COMPLEXITY_COLOR: Record<string, 'success' | 'warning' | 'error' | 'default'> = {
  simple: 'success',
  moderate: 'warning',
  complex: 'error',
  very_complex: 'error',
};

const MAPPING_COLOR: Record<string, 'success' | 'info' | 'warning'> = {
  rule: 'success',
  ai: 'info',
  unmapped: 'warning',
};

export function VisualCards({ visuals }: { visuals: CognosVisual[] }) {
  return (
    <Paper variant="outlined" sx={{ p: 2.5 }}>
      <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 2 }}>
        Parsed visuals ({visuals.length})
      </Typography>
      {visuals.length === 0 ? (
        <Typography variant="body2" color="text.secondary">
          No visuals were returned for this migration yet.
        </Typography>
      ) : (
        <Grid container spacing={2}>
          {visuals.map((v) => (
            <Grid key={v.id} size={{ xs: 12, sm: 6, md: 4 }}>
              <Paper variant="outlined" sx={{ p: 2, height: '100%' }}>
                <Stack direction="row" sx={{ alignItems: 'flex-start', justifyContent: 'space-between', mb: 1 }}>
                  <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                    <BarChartRoundedIcon fontSize="small" color="primary" />
                    <Typography variant="body2" sx={{ fontWeight: 700 }}>
                      {v.name}
                    </Typography>
                  </Stack>
                </Stack>
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 1 }}>
                  {v.type} · {v.fields.length} field{v.fields.length === 1 ? '' : 's'}
                  {v.page ? ` · ${v.page}` : ''}
                </Typography>
                <Stack direction="row" spacing={0.75} sx={{ flexWrap: 'wrap', rowGap: 0.75 }}>
                  {v.complexity && (
                    <Chip size="small" label={v.complexity.replace('_', ' ')} color={COMPLEXITY_COLOR[v.complexity] ?? 'default'} variant="outlined" />
                  )}
                  {v.mappingSource && (
                    <Chip size="small" label={v.mappingSource} color={MAPPING_COLOR[v.mappingSource] ?? 'default'} variant="outlined" />
                  )}
                </Stack>
              </Paper>
            </Grid>
          ))}
        </Grid>
      )}
    </Paper>
  );
}
