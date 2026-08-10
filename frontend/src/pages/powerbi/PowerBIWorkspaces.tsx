import { useEffect, useState } from 'react';
import {
  Box,
  Paper,
  Stack,
  Typography,
  TextField,
  Button,
  InputAdornment,
  CircularProgress,
  Alert,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Grid,
} from '@mui/material';
import SearchRoundedIcon from '@mui/icons-material/SearchRounded';
import FolderOpenRoundedIcon from '@mui/icons-material/FolderOpenRounded';
import AddRoundedIcon from '@mui/icons-material/AddRounded';
import { powerbiApi, normalizeApiError, type PowerBIWorkspace } from '../../services/powerbiApi';

interface Props {
  defaultReportName: string;
  isDeploying: boolean;
  onDeploy: (workspace: PowerBIWorkspace, reportName: string) => void;
}

export default function PowerBIWorkspaces({ defaultReportName, isDeploying, onDeploy }: Props) {
  const [workspaces, setWorkspaces] = useState<PowerBIWorkspace[]>([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [newWorkspaceName, setNewWorkspaceName] = useState('');
  const [creating, setCreating] = useState(false);

  const [migrateOpen, setMigrateOpen] = useState(false);
  const [reportName, setReportName] = useState(defaultReportName);

  const loadWorkspaces = async () => {
    setLoading(true);
    setFetchError(null);
    try {
      setWorkspaces(await powerbiApi.listWorkspaces());
    } catch (err) {
      setFetchError(normalizeApiError(err).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadWorkspaces();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleCreate = async () => {
    if (!newWorkspaceName.trim()) return;
    setCreating(true);
    try {
      const ws = await powerbiApi.createWorkspace(newWorkspaceName.trim());
      setWorkspaces((prev) => [ws, ...prev]);
      setNewWorkspaceName('');
      setCreateOpen(false);
    } catch (err) {
      setFetchError(normalizeApiError(err).message);
    } finally {
      setCreating(false);
    }
  };

  const filtered = workspaces.filter((w) => w.name.toLowerCase().includes(search.toLowerCase()));
  const selectedWorkspace = workspaces.find((w) => w.id === selectedId) ?? null;

  return (
    <Box>
      <Stack direction="row" spacing={2} sx={{ mb: 2, alignItems: 'center', justifyContent: 'space-between' }}>
        <TextField
          size="small"
          placeholder="Search workspaces…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          sx={{ flex: 1, maxWidth: 360 }}
          slotProps={{
            input: {
              startAdornment: (
                <InputAdornment position="start">
                  <SearchRoundedIcon fontSize="small" />
                </InputAdornment>
              ),
            },
          }}
        />
        <Button startIcon={<AddRoundedIcon />} variant="outlined" onClick={() => setCreateOpen(true)}>
          Create workspace
        </Button>
      </Stack>

      {loading ? (
        <Box sx={{ py: 8, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2 }}>
          <CircularProgress size={28} />
          <Typography variant="body2" color="text.secondary">Loading workspaces…</Typography>
        </Box>
      ) : fetchError ? (
        <Alert severity="error" action={<Button size="small" onClick={loadWorkspaces}>Retry</Button>}>
          {fetchError}
        </Alert>
      ) : filtered.length === 0 ? (
        <Box sx={{ py: 8, textAlign: 'center' }}>
          <FolderOpenRoundedIcon sx={{ fontSize: 40, opacity: 0.4, mb: 1 }} />
          <Typography color="text.secondary">No workspaces found</Typography>
        </Box>
      ) : (
        <Grid container spacing={2}>
          {filtered.map((ws) => (
            <Grid key={ws.id} size={{ xs: 12, sm: 6, md: 4, lg: 3 }}>
              <Paper
                variant="outlined"
                onClick={() => setSelectedId(ws.id)}
                sx={{
                  p: 2.5,
                  cursor: 'pointer',
                  borderColor: selectedId === ws.id ? 'primary.main' : undefined,
                  borderWidth: selectedId === ws.id ? 2 : 1,
                  bgcolor: selectedId === ws.id ? 'action.selected' : undefined,
                }}
              >
                <FolderOpenRoundedIcon color="primary" sx={{ mb: 1 }} />
                <Typography sx={{ fontWeight: 600 }} noWrap>{ws.name}</Typography>
                <Typography variant="caption" color="text.secondary" sx={{ fontFamily: 'monospace' }} noWrap component="div">
                  {ws.id}
                </Typography>
              </Paper>
            </Grid>
          ))}
        </Grid>
      )}

      <Stack direction="row" sx={{ justifyContent: 'flex-end', mt: 3 }}>
        <Button
          variant="contained"
          size="large"
          disabled={!selectedWorkspace || isDeploying}
          onClick={() => setMigrateOpen(true)}
          startIcon={isDeploying ? <CircularProgress size={16} color="inherit" /> : undefined}
        >
          {isDeploying ? 'Deploying…' : 'Migrate to Power BI'}
        </Button>
      </Stack>

      {/* Create workspace dialog */}
      <Dialog open={createOpen} onClose={() => setCreateOpen(false)} fullWidth maxWidth="xs">
        <DialogTitle>Create new workspace</DialogTitle>
        <DialogContent>
          <TextField
            autoFocus
            fullWidth
            placeholder="Workspace name"
            value={newWorkspaceName}
            onChange={(e) => setNewWorkspaceName(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleCreate()}
            sx={{ mt: 1 }}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setCreateOpen(false)}>Cancel</Button>
          <Button variant="contained" disabled={!newWorkspaceName.trim() || creating} onClick={handleCreate}>
            {creating ? 'Creating…' : 'Create'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Migrate confirmation dialog */}
      <Dialog open={migrateOpen} onClose={() => setMigrateOpen(false)} fullWidth maxWidth="xs">
        <DialogTitle>Migrate to Power BI</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            <TextField
              label="Report name"
              value={reportName}
              onChange={(e) => setReportName(e.target.value)}
              fullWidth
            />
            <TextField label="Destination workspace" value={selectedWorkspace?.name ?? ''} disabled fullWidth />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setMigrateOpen(false)}>Cancel</Button>
          <Button
            variant="contained"
            disabled={!reportName.trim()}
            onClick={() => {
              setMigrateOpen(false);
              if (selectedWorkspace) onDeploy(selectedWorkspace, reportName.trim());
            }}
          >
            Start migration
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
