// import { useEffect, useState } from 'react';
// import { Box, Paper, Stack, TextField, InputAdornment, Alert, Skeleton, Grid, Typography } from '@mui/material';
// import SearchRoundedIcon from '@mui/icons-material/SearchRounded';
// import { useParams } from 'react-router-dom';
// import { PageHeader } from '../components/common/PageHeader';
// import { TableTree } from '../components/semantic-model/TableTree';
// import { RelationshipList } from '../components/semantic-model/RelationshipList';
// import { useSemanticModel } from '../hooks/useMigrationData';
// import { useMigrationContext } from '../context/MigrationContext';
// import { normalizeApiError } from '../services/httpClient';

// export default function SemanticModelExplorerPage() {
//   const { migrationId } = useParams<{ migrationId: string }>();
//   const { setActiveMigrationId } = useMigrationContext();
//   const [query, setQuery] = useState('');

//   const { data: model, isLoading, isError, error } = useSemanticModel(migrationId ?? null);

//   useEffect(() => {
//     if (migrationId) setActiveMigrationId(migrationId);
//   }, [migrationId, setActiveMigrationId]);

//   if (!migrationId) return <Alert severity="warning">No migration selected. Upload a report first.</Alert>;

//   return (
//     <Box>
//       <PageHeader title="Semantic Model" description={model?.name ?? 'Explore the generated TMDL model'} />

//       {isLoading && <Skeleton variant="rounded" height={320} />}
//       {isError && <Alert severity="error">{normalizeApiError(error).message}</Alert>}

//       {model && (
//         <Grid container spacing={3}>
//           <Grid size={{ xs: 12, md: 8 }}>
//             <Paper variant="outlined" sx={{ p: 2.5 }}>
//               <TextField
//                 fullWidth
//                 size="small"
//                 placeholder="Search tables, columns, and measures…"
//                 value={query}
//                 onChange={(e) => setQuery(e.target.value)}
//                 sx={{ mb: 2 }}
//                 slotProps={{ input: { startAdornment: (
//                   <InputAdornment position="start">
//                     <SearchRoundedIcon fontSize="small" />
//                   </InputAdornment>
//                 ) } }}
//               />
//               {model.tables.length === 0 ? (
//                 <Typography variant="body2" color="text.secondary">
//                   No tables were returned for this semantic model.
//                 </Typography>
//               ) : (
//                 <TableTree tables={model.tables} query={query} />
//               )}
//             </Paper>
//           </Grid>
//           <Grid size={{ xs: 12, md: 4 }}>
//             <Stack spacing={3}>
//               <Paper variant="outlined" sx={{ p: 2.5 }}>
//                 <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 1 }}>
//                   Model overview
//                 </Typography>
//                 <Stack spacing={0.75}>
//                   <Typography variant="body2" color="text.secondary">
//                     Tables: <strong>{model.tables.length}</strong>
//                   </Typography>
//                   <Typography variant="body2" color="text.secondary">
//                     Measures: <strong>{model.tables.reduce((sum, t) => sum + t.measures.length, 0)}</strong>
//                   </Typography>
//                   <Typography variant="body2" color="text.secondary">
//                     Hidden columns: <strong>{model.tables.reduce((sum, t) => sum + t.columns.filter((c) => c.isHidden).length, 0)}</strong>
//                   </Typography>
//                   {model.compatibilityLevel && (
//                     <Typography variant="body2" color="text.secondary">
//                       Compatibility level: <strong>{model.compatibilityLevel}</strong>
//                     </Typography>
//                   )}
//                 </Stack>
//               </Paper>
//               <RelationshipList relationships={model.relationships} />
//             </Stack>
//           </Grid>
//         </Grid>
//       )}
//     </Box>
//   );
// }





import { useEffect, useState } from 'react';
import { Box, Paper, Stack, TextField, InputAdornment, Alert, Skeleton, Grid, Typography, Button } from '@mui/material';
import SearchRoundedIcon from '@mui/icons-material/SearchRounded';
import BoltRoundedIcon from '@mui/icons-material/BoltRounded';
import { useParams, useNavigate } from 'react-router-dom';
import { PageHeader } from '../components/common/PageHeader';
import { TableTree } from '../components/semantic-model/TableTree';
import { RelationshipList } from '../components/semantic-model/RelationshipList';
import { useSemanticModel } from '../hooks/useMigrationData';
import { useMigrationContext } from '../context/MigrationContext';
import { normalizeApiError } from '../services/httpClient';

export default function SemanticModelExplorerPage() {
  const { migrationId } = useParams<{ migrationId: string }>();
  const navigate = useNavigate();
  const { setActiveMigrationId } = useMigrationContext();
  const [query, setQuery] = useState('');

  const { data: model, isLoading, isError, error } = useSemanticModel(migrationId ?? null);

  useEffect(() => {
    if (migrationId) setActiveMigrationId(migrationId);
  }, [migrationId, setActiveMigrationId]);

  if (!migrationId) return <Alert severity="warning">No migration selected. Upload a report first.</Alert>;

  return (
    <Box>
      <PageHeader title="Semantic Model" description={model?.name ?? 'Explore the generated TMDL model'} />

      {isLoading && <Skeleton variant="rounded" height={320} />}
      {isError && <Alert severity="error">{normalizeApiError(error).message}</Alert>}

      {model && (
        <Grid container spacing={3}>
          <Grid size={{ xs: 12, md: 8 }}>
            <Paper variant="outlined" sx={{ p: 2.5 }}>
              <TextField
                fullWidth
                size="small"
                placeholder="Search tables, columns, and measures…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                sx={{ mb: 2 }}
                slotProps={{ input: { startAdornment: (
                  <InputAdornment position="start">
                    <SearchRoundedIcon fontSize="small" />
                  </InputAdornment>
                ) } }}
              />
              {model.tables.length === 0 ? (
                <Typography variant="body2" color="text.secondary">
                  No tables were returned for this semantic model.
                </Typography>
              ) : (
                <TableTree tables={model.tables} query={query} />
              )}
            </Paper>
          </Grid>
          <Grid size={{ xs: 12, md: 4 }}>
            <Stack spacing={3}>
              <Paper variant="outlined" sx={{ p: 2.5 }}>
                <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 1 }}>
                  <BoltRoundedIcon sx={{ fontSize: 18, mr: 1, verticalAlign: 'text-bottom' }} />
                  Deploy to Power BI
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                  Sign in with Microsoft and publish this report straight to a Power BI
                  workspace, ready to edit in the browser.
                </Typography>
                <Button
                  fullWidth
                  variant="contained"
                  startIcon={<BoltRoundedIcon />}
                  onClick={() => navigate(`/migrations/${migrationId}/deploy-powerbi`)}
                >
                  Deploy to Power BI
                </Button>
              </Paper>
              <Paper variant="outlined" sx={{ p: 2.5 }}>
                <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 1 }}>
                  Model overview
                </Typography>
                <Stack spacing={0.75}>
                  <Typography variant="body2" color="text.secondary">
                    Tables: <strong>{model.tables.length}</strong>
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    Measures: <strong>{model.tables.reduce((sum, t) => sum + t.measures.length, 0)}</strong>
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    Hidden columns: <strong>{model.tables.reduce((sum, t) => sum + t.columns.filter((c) => c.isHidden).length, 0)}</strong>
                  </Typography>
                  {model.compatibilityLevel && (
                    <Typography variant="body2" color="text.secondary">
                      Compatibility level: <strong>{model.compatibilityLevel}</strong>
                    </Typography>
                  )}
                </Stack>
              </Paper>
              <RelationshipList relationships={model.relationships} />
            </Stack>
          </Grid>
        </Grid>
      )}
    </Box>
  );
}