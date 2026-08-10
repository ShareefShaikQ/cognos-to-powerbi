import { Box, Paper, Typography, Chip } from '@mui/material';
import ConstructionRoundedIcon from '@mui/icons-material/ConstructionRounded';
import { PageHeader } from './PageHeader';

interface PhasePlaceholderProps {
  title: string;
  description: string;
  phaseLabel: string;
}

/**
 * Temporary stand-in for pages that are built in a later delivery phase.
 * Keeps routing/navigation fully functional in Phase 1 without implementing
 * page logic ahead of schedule.
 */
export function PhasePlaceholder({ title, description, phaseLabel }: PhasePlaceholderProps) {
  return (
    <Box>
      <PageHeader title={title} description={description} actions={<Chip size="small" label={phaseLabel} color="secondary" variant="outlined" />} />
      <Paper
        variant="outlined"
        sx={{
          borderStyle: 'dashed',
          py: 8,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 1.5,
          color: 'text.secondary',
        }}
      >
        <ConstructionRoundedIcon fontSize="large" />
        <Typography variant="subtitle1" color="text.primary" sx={{ fontWeight: 600 }}>
          Coming in {phaseLabel}
        </Typography>
        <Typography variant="body2" sx={{ maxWidth: 420, textAlign: 'center' }}>
          This page is scaffolded and routed, but its functionality is delivered in a later phase per the build plan.
        </Typography>
      </Paper>
    </Box>
  );
}
