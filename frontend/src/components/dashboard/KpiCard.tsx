import { Paper, Stack, Typography, Box } from '@mui/material';
import type { SvgIconComponent } from '@mui/icons-material';

interface KpiCardProps {
  label: string;
  value: number | string;
  icon: SvgIconComponent;
  tone?: 'default' | 'warning' | 'success';
}

export function KpiCard({ label, value, icon: Icon, tone = 'default' } : KpiCardProps) {
  const toneColor = tone === 'warning' ? 'warning.main' : tone === 'success' ? 'success.main' : 'primary.main';
  return (
    <Paper variant="outlined" sx={{ p: 2.25, flex: '1 1 160px', minWidth: 160 }}>
      <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
        <Box
          sx={{
            width: 38,
            height: 38,
            borderRadius: 2,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            bgcolor: (t) => (t.palette.mode === 'light' ? 'rgba(27,58,107,0.08)' : 'rgba(255,255,255,0.06)'),
            color: toneColor,
          }}
        >
          <Icon fontSize="small" />
        </Box>
        <Box>
          <Typography variant="h5" sx={{ fontWeight: 700, lineHeight: 1.1 }}>
            {value}
          </Typography>
          <Typography variant="caption" color="text.secondary">
            {label}
          </Typography>
        </Box>
      </Stack>
    </Paper>
  );
}
