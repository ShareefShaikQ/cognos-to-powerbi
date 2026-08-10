import { Box, Typography, TextField, Stack, IconButton, Tooltip, Divider } from '@mui/material';
import LockRoundedIcon from '@mui/icons-material/LockRounded';
import LockOpenRoundedIcon from '@mui/icons-material/LockOpenRounded';
import VisibilityRoundedIcon from '@mui/icons-material/VisibilityRounded';
import VisibilityOffRoundedIcon from '@mui/icons-material/VisibilityOffRounded';
import ContentCopyRoundedIcon from '@mui/icons-material/ContentCopyRounded';
import DeleteRoundedIcon from '@mui/icons-material/DeleteRounded';
import type { DesignerVisual } from './types';

interface PropertiesPaneProps {
  visual: DesignerVisual | null;
  onRename: (title: string) => void;
  onUpdateGeometry: (patch: Partial<Pick<DesignerVisual, 'x' | 'y' | 'width' | 'height'>>) => void;
  onToggleLock: () => void;
  onToggleHidden: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
}

export function PropertiesPane({ visual, onRename, onUpdateGeometry, onToggleLock, onToggleHidden, onDuplicate, onDelete }: PropertiesPaneProps) {
  if (!visual) {
    return (
      <Box sx={{ p: 2 }}>
        <Typography variant="overline" color="text.secondary">
          Properties
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
          Select a visual on the canvas to edit its properties.
        </Typography>
      </Box>
    );
  }

  return (
    <Box sx={{ p: 2 }}>
      <Typography variant="overline" color="text.secondary">
        Properties
      </Typography>
      <Stack spacing={1.5} sx={{ mt: 1 }}>
        <TextField label="Title" size="small" value={visual.title} onChange={(e) => onRename(e.target.value)} fullWidth />

        <Stack direction="row" spacing={1}>
          <Tooltip title={visual.locked ? 'Unlock' : 'Lock'}>
            <IconButton size="small" onClick={onToggleLock} color={visual.locked ? 'primary' : 'default'}>
              {visual.locked ? <LockRoundedIcon fontSize="small" /> : <LockOpenRoundedIcon fontSize="small" />}
            </IconButton>
          </Tooltip>
          <Tooltip title={visual.hidden ? 'Show' : 'Hide'}>
            <IconButton size="small" onClick={onToggleHidden} color={visual.hidden ? 'primary' : 'default'}>
              {visual.hidden ? <VisibilityOffRoundedIcon fontSize="small" /> : <VisibilityRoundedIcon fontSize="small" />}
            </IconButton>
          </Tooltip>
          <Tooltip title="Duplicate">
            <IconButton size="small" onClick={onDuplicate}>
              <ContentCopyRoundedIcon fontSize="small" />
            </IconButton>
          </Tooltip>
          <Tooltip title="Delete">
            <IconButton size="small" onClick={onDelete} color="error">
              <DeleteRoundedIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        </Stack>

        <Divider />

        <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 700 }}>
          Position & size
        </Typography>
        <Stack direction="row" spacing={1}>
          <TextField
            label="X"
            size="small"
            type="number"
            value={Math.round(visual.x)}
            onChange={(e) => onUpdateGeometry({ x: Number(e.target.value) })}
          />
          <TextField
            label="Y"
            size="small"
            type="number"
            value={Math.round(visual.y)}
            onChange={(e) => onUpdateGeometry({ y: Number(e.target.value) })}
          />
        </Stack>
        <Stack direction="row" spacing={1}>
          <TextField
            label="Width"
            size="small"
            type="number"
            value={Math.round(visual.width)}
            onChange={(e) => onUpdateGeometry({ width: Math.max(40, Number(e.target.value)) })}
          />
          <TextField
            label="Height"
            size="small"
            type="number"
            value={Math.round(visual.height)}
            onChange={(e) => onUpdateGeometry({ height: Math.max(40, Number(e.target.value)) })}
          />
        </Stack>

        <Divider />
        <Typography variant="caption" color="text.secondary">
          Type: <strong>{visual.type}</strong>
          {visual.sourceCognosVisualId && (
            <>
              <br />
              Mapped from Cognos visual <strong>{visual.sourceCognosVisualId}</strong>
            </>
          )}
        </Typography>
      </Stack>
    </Box>
  );
}
