import { useState } from 'react';
import { Box, Paper, Stack, Typography, Button, Alert } from '@mui/material';
import OpenInNewRoundedIcon from '@mui/icons-material/OpenInNewRounded';
import { powerbiApi, normalizeApiError } from '../../services/powerbiApi';

function MicrosoftLogo() {
  return (
    <svg width="18" height="18" viewBox="0 0 21 21" fill="none">
      <rect x="1" y="1" width="9" height="9" fill="#F25022" />
      <rect x="11" y="1" width="9" height="9" fill="#7FBA00" />
      <rect x="1" y="11" width="9" height="9" fill="#00A4EF" />
      <rect x="11" y="11" width="9" height="9" fill="#FFB900" />
    </svg>
  );
}

interface Props {
  returnTo: string;
}

export default function PowerBIMicrosoftLogin({ returnTo }: Props) {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSignIn = async () => {
    setIsLoading(true);
    setError(null);
    try {
      window.sessionStorage.setItem('pbi_return_to', returnTo);
      const loginUrl = await powerbiApi.getLoginUrl();
      window.location.href = loginUrl;
    } catch (err) {
      setError(normalizeApiError(err).message);
      setIsLoading(false);
    }
  };

  return (
    <Box sx={{ display: 'flex', justifyContent: 'center', pt: 8 }}>
      <Paper variant="outlined" sx={{ p: 5, maxWidth: 420, width: '100%', textAlign: 'center' }}>
        <Stack spacing={3} sx={{ alignItems: 'center' }}>
          <Box>
            <Typography variant="h5" sx={{ fontWeight: 700 }}>
              Sign in to Power BI
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
              Connect your Microsoft account to deploy this report to a Power BI workspace.
            </Typography>
          </Box>

          <Button
            onClick={handleSignIn}
            disabled={isLoading}
            variant="contained"
            fullWidth
            size="large"
            startIcon={<MicrosoftLogo />}
            endIcon={!isLoading && <OpenInNewRoundedIcon sx={{ fontSize: 16 }} />}
            sx={{ bgcolor: '#2f5496', '&:hover': { bgcolor: '#2b4b88' }, textTransform: 'none', fontWeight: 600 }}
          >
            {isLoading ? 'Redirecting to Microsoft…' : 'Sign in with Microsoft'}
          </Button>

          {error && <Alert severity="error" sx={{ width: '100%' }}>{error}</Alert>}

          <Typography variant="caption" color="text.secondary">
            You'll be redirected back here automatically after signing in.
          </Typography>
        </Stack>
      </Paper>
    </Box>
  );
}
