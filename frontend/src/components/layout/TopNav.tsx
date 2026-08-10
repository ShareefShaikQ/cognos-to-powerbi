import { AppBar, Toolbar, Box, IconButton, Tooltip, Chip, Divider } from '@mui/material';
import DarkModeRoundedIcon from '@mui/icons-material/DarkModeRounded';
import LightModeRoundedIcon from '@mui/icons-material/LightModeRounded';
import CircleIcon from '@mui/icons-material/Circle';
import { useThemeMode } from '../../context/ThemeModeContext';
import { Breadcrumbs } from './Breadcrumbs';
import { layoutMetrics } from '../../theme/tokens';

export type BackendStatus = 'online' | 'offline' | 'checking';

interface TopNavProps {
  backendStatus?: BackendStatus;
}

const STATUS_CONFIG: Record<BackendStatus, { label: string; color: 'success' | 'error' | 'warning' }> = {
  online: { label: 'Backend online', color: 'success' },
  offline: { label: 'Backend offline', color: 'error' },
  checking: { label: 'Checking backend…', color: 'warning' },
};

export function TopNav({ backendStatus = 'checking' }: TopNavProps) {
  const { mode, toggleMode } = useThemeMode();
  const status = STATUS_CONFIG[backendStatus];

  return (
    <AppBar
      position="sticky"
      elevation={0}
      color="transparent"
      sx={{
        height: layoutMetrics.topNavHeight,
        justifyContent: 'center',
        bgcolor: 'background.paper',
        borderBottom: '1px solid',
        borderColor: 'divider',
      }}
    >
      <Toolbar sx={{ minHeight: `${layoutMetrics.topNavHeight}px !important`, gap: 2 }}>
        <Breadcrumbs />
        <Box sx={{ flexGrow: 1 }} />
        <Chip
          size="small"
          variant="outlined"
          color={status.color}
          icon={<CircleIcon sx={{ fontSize: '10px !important' }} />}
          label={status.label}
          sx={{ fontSize: 12 }}
        />
        <Divider orientation="vertical" flexItem sx={{ my: 1.5 }} />
        <Tooltip title={mode === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}>
          <IconButton onClick={toggleMode} size="small" aria-label="Toggle color mode">
            {mode === 'light' ? <DarkModeRoundedIcon fontSize="small" /> : <LightModeRoundedIcon fontSize="small" />}
          </IconButton>
        </Tooltip>
      </Toolbar>
    </AppBar>
  );
}
