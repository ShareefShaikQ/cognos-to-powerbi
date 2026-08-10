import { Paper, Typography, Stack, Chip, Box } from '@mui/material';
import CompareArrowsRoundedIcon from '@mui/icons-material/CompareArrowsRounded';
import ArrowRightAltRoundedIcon from '@mui/icons-material/ArrowRightAltRounded';
import type { SemanticRelationship } from '../../types/semanticModel';

export function RelationshipList({ relationships }: { relationships: SemanticRelationship[] }) {
  return (
    <Paper variant="outlined" sx={{ p: 2.5 }}>
      <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 1.5 }}>
        Relationships ({relationships.length})
      </Typography>
      {relationships.length === 0 ? (
        <Typography variant="body2" color="text.secondary">
          No relationships in this model.
        </Typography>
      ) : (
        <Stack spacing={1}>
          {relationships.map((r) => (
            <Stack
              key={r.id}
              direction="row"
              spacing={1}
              sx={{ alignItems: 'center', p: 1, borderRadius: 1, border: '1px solid', borderColor: 'divider' }}
            >
              <Typography variant="body2" sx={{ fontFamily: 'IBM Plex Mono, monospace', fontSize: 12.5 }}>
                {r.fromTable}.{r.fromColumn}
              </Typography>
              <ArrowRightAltRoundedIcon fontSize="small" color="action" />
              <Typography variant="body2" sx={{ fontFamily: 'IBM Plex Mono, monospace', fontSize: 12.5 }}>
                {r.toTable}.{r.toColumn}
              </Typography>
              <Box sx={{ flexGrow: 1 }} />
              {r.crossFilterDirection === 'both' && (
                <CompareArrowsRoundedIcon fontSize="small" color="action" titleAccess="Bidirectional filter" />
              )}
              <Chip size="small" label={r.isActive ? 'Active' : 'Inactive'} color={r.isActive ? 'success' : 'default'} variant="outlined" />
            </Stack>
          ))}
        </Stack>
      )}
    </Paper>
  );
}
