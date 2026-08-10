export interface NavItem {
  label: string;
  path: string;
  icon: 'dashboard' | 'upload' | 'summary' | 'model' | 'author' | 'export' | 'settings';
  description: string;
}

export const APP_NAME = 'Migration Console';
export const APP_SUBTITLE = 'Cognos → Power BI';

export const NAV_ITEMS: NavItem[] = [
  {
    label: 'Dashboard',
    path: '/',
    icon: 'dashboard',
    description: 'Overview of migration activity',
  },
  {
    label: 'Upload Report',
    path: '/upload',
    icon: 'upload',
    description: 'Upload a Cognos XML report',
  },
  {
    label: 'Migration Summary',
    path: '/migrations/:migrationId/summary',
    icon: 'summary',
    description: 'Review mapping and complexity results',
  },
  {
    label: 'Semantic Model',
    path: '/migrations/:migrationId/semantic-model',
    icon: 'model',
    description: 'Explore the generated TMDL model',
  },
  {
    label: 'Settings',
    path: '/settings',
    icon: 'settings',
    description: 'Backend, workspace, and storage configuration',
  },
];