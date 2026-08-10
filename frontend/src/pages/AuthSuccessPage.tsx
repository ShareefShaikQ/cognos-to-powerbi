import { useEffect } from 'react';
import { Box, CircularProgress, Typography, Stack } from '@mui/material';
import { storePbiAuth } from '../services/powerbiApi';

/**
 * Backend redirects here after Microsoft OAuth completes:
 *   /auth/success?access_token=<token>&user_email=<email>
 * This route is intentionally OUTSIDE MainLayout/the app router's normal
 * children (see src/routes/index.tsx) since it's reachable pre-login and
 * shouldn't render the sidebar/nav.
 */
export default function AuthSuccessPage() {
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const accessToken = params.get('access_token');
    const userEmail = params.get('user_email') ?? undefined;
    const returnTo = window.sessionStorage.getItem('pbi_return_to') || '/';

    if (accessToken) {
      storePbiAuth(accessToken, userEmail);
    }

    window.history.replaceState({}, document.title, returnTo);
    window.location.replace(returnTo);
  }, []);

  return (
    <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh' }}>
      <Stack spacing={2} sx={{ alignItems: 'center' }}>
        <CircularProgress size={28} />
        <Typography variant="body2" color="text.secondary">
          Signed in with Microsoft. Redirecting…
        </Typography>
      </Stack>
    </Box>
  );
}
