import { createBrowserRouter } from 'react-router-dom';
import { MainLayout } from '../layouts/MainLayout';
import PowerBIMigrator from '../pages/powerbi/PowerBIMigrator';
import DashboardPage from '../pages/DashboardPage';
import UploadReportPage from '../pages/UploadReportPage';
import MigrationSummaryPage from '../pages/MigrationSummaryPage';
import SemanticModelExplorerPage from '../pages/SemanticModelExplorerPage';
import ReportAuthoringPage from '../pages/ReportAuthoringPage';
import ExportPage from '../pages/ExportPage';
import PowerBIDeployPage from '../pages/PowerBIDeployPage';
import AuthSuccessPage from '../pages/AuthSuccessPage';
import SettingsPage from '../pages/SettingsPage';
import NotFoundPage from '../pages/NotFoundPage';

export const router = createBrowserRouter([
  // OAuth callback landing page
  { path: '/auth/success', element: <AuthSuccessPage /> },
  {
    path: '/',
    element: <MainLayout />,
    handle: { crumb: 'Dashboard' },
    children: [
      { index: true, element: <DashboardPage /> },
      {
        path: 'upload',
        element: <UploadReportPage />,
        handle: { crumb: 'Upload Report' },
      },
      {
        path: 'migrations/:migrationId/summary',
        element: <MigrationSummaryPage />,
        handle: { crumb: 'Migration Summary' },
      },
      {
        path: 'migrations/:migrationId/semantic-model',
        element: <SemanticModelExplorerPage />,
        handle: { crumb: 'Semantic Model' },
      },
      {
        path: 'migrate-preview',
        element: <PowerBIMigrator />,
        handle: { crumb: 'Migrate Preview' },
      },
      {
        path: 'migrations/:migrationId/author',
        element: <ReportAuthoringPage />,
        handle: { crumb: 'Report Authoring' },
      },
      {
        path: 'migrations/:migrationId/export',
        element: <ExportPage />,
        handle: { crumb: 'Export' },
      },
      {
        path: 'migrations/:migrationId/deploy-powerbi',
        element: <PowerBIDeployPage />,
        handle: { crumb: 'Deploy to Power BI' },
      },
      {
        path: 'settings',
        element: <SettingsPage />,
        handle: { crumb: 'Settings' },
      },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);