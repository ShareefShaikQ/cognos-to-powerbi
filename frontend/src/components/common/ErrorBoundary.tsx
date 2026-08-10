import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Box, Typography, Button, Stack } from '@mui/material';
import ReportProblemRoundedIcon from '@mui/icons-material/ReportProblemRounded';

interface Props {
  children: ReactNode;
}

interface State {
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // Phase 2+: wire this into a real logging/reporting service.
    console.error('Unhandled UI error:', error, info.componentStack);
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;

    return (
      <Box sx={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', p: 4 }}>
        <Stack spacing={2} sx={{ maxWidth: 460, textAlign: 'center', alignItems: 'center' }}>
          <ReportProblemRoundedIcon color="error" fontSize="large" />
          <Typography variant="h5">Something went wrong</Typography>
          <Typography variant="body2" color="text.secondary">
            {error.message || 'An unexpected error occurred while rendering this page.'}
          </Typography>
          <Button variant="contained" onClick={() => window.location.assign('/')}>
            Reload Dashboard
          </Button>
        </Stack>
      </Box>
    );
  }
}
