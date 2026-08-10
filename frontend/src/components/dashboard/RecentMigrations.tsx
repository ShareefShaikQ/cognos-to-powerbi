import { Paper, Stack, Typography, List, ListItemButton, ListItemText, Chip, Box } from '@mui/material';
import { useNavigate } from 'react-router-dom';
import type { MigrationListEntry } from '../../types/migration';

interface RecentMigrationsProps {
  migrations: MigrationListEntry[];
  onSelect: (id: string) => void;
}

export function RecentMigrations({ migrations, onSelect }: RecentMigrationsProps) {
  const navigate = useNavigate();

  return (
    <Paper variant="outlined" sx={{ p: 2.5 }}>
      <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 1 }}>
        Recent migrations
      </Typography>
      {migrations.length === 0 ? (
        <Typography variant="body2" color="text.secondary">
          No migrations yet. Upload a Cognos XML export to get started.
        </Typography>
      ) : (
        <List disablePadding>
          {migrations.map((m) => (
            <ListItemButton
              key={m.migrationId}
              onClick={() => {
                onSelect(m.migrationId);
                navigate(`/migrations/${m.migrationId}/summary`);
              }}
              sx={{ borderRadius: 2, mb: 0.5 }}
            >
              <ListItemText
                primary={m.reportName}
                secondary={new Date(m.createdAt).toLocaleString()}
                slotProps={{ primary: { sx: { fontWeight: 600, fontSize: 14 } }, secondary: { sx: { fontSize: 12 } } }}
              />
              <Box>
                <Chip
                  size="small"
                  label={m.status}
                  color={m.status === 'complete' ? 'success' : m.status === 'failed' ? 'error' : 'warning'}
                  variant="outlined"
                />
              </Box>
            </ListItemButton>
          ))}
        </List>
      )}
      <Stack sx={{ mt: 1 }}>
        <Typography variant="caption" color="text.secondary">
          Tracked locally in this browser. Connect a migrations-list endpoint to sync across devices.
        </Typography>
      </Stack>
    </Paper>
  );
}
