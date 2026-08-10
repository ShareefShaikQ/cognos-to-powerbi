import { useState } from 'react';
import { Box } from '@mui/material';
import { Outlet } from 'react-router-dom';
import { Sidebar } from '../components/layout/Sidebar';
import { TopNav } from '../components/layout/TopNav';
import { useMigrationContext } from '../context/MigrationContext';
import { useHealth } from '../hooks/useHealth';

export function MainLayout() {
  const [collapsed, setCollapsed] = useState(false);
  const { activeMigrationId } = useMigrationContext();
  const { data: health, isError, isLoading } = useHealth();

  const backendStatus = isLoading ? 'checking' : isError ? 'offline' : health?.status === 'down' ? 'offline' : 'online';

  return (
    <Box sx={{ display: 'flex', minHeight: '100vh' }}>
      <Sidebar collapsed={collapsed} onToggle={() => setCollapsed((c) => !c)} activeMigrationId={activeMigrationId} />
      <Box component="main" sx={{ flexGrow: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
        <TopNav backendStatus={backendStatus} />
        <Box sx={{ flexGrow: 1, p: 3, bgcolor: 'background.default' }}>
          <Outlet />
        </Box>
      </Box>
    </Box>
  );
}
