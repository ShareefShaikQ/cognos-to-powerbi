import { Box, Typography, Stack, IconButton, Tooltip } from '@mui/material';
import VisibilityRoundedIcon from '@mui/icons-material/VisibilityRounded';
import VisibilityOffRoundedIcon from '@mui/icons-material/VisibilityOffRounded';
import LockRoundedIcon from '@mui/icons-material/LockRounded';
import LockOpenRoundedIcon from '@mui/icons-material/LockOpenRounded';
import ArrowUpwardRoundedIcon from '@mui/icons-material/ArrowUpwardRounded';
import ArrowDownwardRoundedIcon from '@mui/icons-material/ArrowDownwardRounded';
import { VISUAL_ICONS } from './visualIcons';
import type { DesignerVisual } from './types';

interface SelectionPaneProps {
  visuals: DesignerVisual[];
  selectedIds: string[];
  onSelect: (id: string) => void;
  onToggleLock: (id: string) => void;
  onToggleHidden: (id: string) => void;
  onReorder: (id: string, direction: 'forward' | 'backward') => void;
}

export function SelectionPane({ visuals, selectedIds, onSelect, onToggleLock, onToggleHidden, onReorder }: SelectionPaneProps) {
  const sorted = [...visuals].sort((a, b) => b.z - a.z);

  return (
    <Box sx={{ p: 1.5 }}>
      <Typography variant="overline" color="text.secondary" sx={{ px: 0.5 }}>
        Selection ({visuals.length})
      </Typography>
      <Stack spacing={0.25} sx={{ mt: 0.5, maxHeight: 220, overflow: 'auto' }}>
        {sorted.map((v) => {
          const Icon = VISUAL_ICONS[v.type];
          const selected = selectedIds.includes(v.id);
          return (
            <Stack
              key={v.id}
              direction="row"
              spacing={0.5}
              onClick={() => onSelect(v.id)}
              sx={{
                alignItems: 'center',
                px: 0.75,
                py: 0.5,
                borderRadius: 1,
                cursor: 'pointer',
                bgcolor: selected ? 'action.selected' : 'transparent',
                '&:hover': { bgcolor: 'action.hover' },
              }}
            >
              <Icon sx={{ fontSize: 15 }} color="primary" />
              <Typography variant="caption" noWrap sx={{ flexGrow: 1 }}>
                {v.title}
              </Typography>
              <Tooltip title="Move forward">
                <IconButton size="small" sx={{ p: 0.25 }} onClick={(e) => { e.stopPropagation(); onReorder(v.id, 'forward'); }}>
                  <ArrowUpwardRoundedIcon sx={{ fontSize: 13 }} />
                </IconButton>
              </Tooltip>
              <Tooltip title="Move backward">
                <IconButton size="small" sx={{ p: 0.25 }} onClick={(e) => { e.stopPropagation(); onReorder(v.id, 'backward'); }}>
                  <ArrowDownwardRoundedIcon sx={{ fontSize: 13 }} />
                </IconButton>
              </Tooltip>
              <IconButton size="small" sx={{ p: 0.25 }} onClick={(e) => { e.stopPropagation(); onToggleHidden(v.id); }}>
                {v.hidden ? <VisibilityOffRoundedIcon sx={{ fontSize: 13 }} /> : <VisibilityRoundedIcon sx={{ fontSize: 13 }} />}
              </IconButton>
              <IconButton size="small" sx={{ p: 0.25 }} onClick={(e) => { e.stopPropagation(); onToggleLock(v.id); }}>
                {v.locked ? <LockRoundedIcon sx={{ fontSize: 13 }} /> : <LockOpenRoundedIcon sx={{ fontSize: 13 }} />}
              </IconButton>
            </Stack>
          );
        })}
        {visuals.length === 0 && (
          <Typography variant="caption" color="text.secondary" sx={{ px: 0.5 }}>
            No visuals on this page yet.
          </Typography>
        )}
      </Stack>
    </Box>
  );
}
