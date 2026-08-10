import { RouterProvider } from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';
import { SnackbarProvider } from 'notistack';
import { ThemeModeProvider } from './context/ThemeModeContext';
import { SettingsProvider } from './context/SettingsContext';
import { MigrationProvider } from './context/MigrationContext';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { queryClient } from './services/queryClient';
import { router } from './routes';

export default function App() {
  return (
    <ErrorBoundary>
      <SettingsProvider>
        <QueryClientProvider client={queryClient}>
          <MigrationProvider>
            <ThemeModeProvider>
              <SnackbarProvider maxSnack={4} anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}>
                <RouterProvider router={router} />
              </SnackbarProvider>
            </ThemeModeProvider>
          </MigrationProvider>
        </QueryClientProvider>
      </SettingsProvider>
    </ErrorBoundary>
  );
}
