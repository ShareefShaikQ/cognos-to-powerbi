import { Box, Typography, Tooltip, ButtonBase } from '@mui/material';
import { VISUAL_LIBRARY } from './types';
import { VISUAL_ICONS } from './visualIcons';
import type { PBIVisualType } from './types';

export function VisualToolbox({ onAdd }: { onAdd: (type: PBIVisualType) => void }) {
  return (
    <Box sx={{ p: 1.5 }}>
      <Typography variant="overline" color="text.secondary" sx={{ px: 0.5 }}>
        Visuals
      </Typography>
      <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 0.75, mt: 0.5 }}>
        {VISUAL_LIBRARY.map((lib) => {
          const Icon = VISUAL_ICONS[lib.type];
          return (
            <Tooltip key={lib.type} title={lib.label}>
              <ButtonBase
                onClick={() => onAdd(lib.type)}
                sx={{
                  aspectRatio: '1 / 1',
                  border: '1px solid',
                  borderColor: 'divider',
                  borderRadius: 1.5,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  '&:hover': { borderColor: 'primary.main', bgcolor: 'action.hover' },
                }}
              >
                <Icon fontSize="small" />
              </ButtonBase>
            </Tooltip>
          );
        })}
      </Box>
    </Box>
  );
}
