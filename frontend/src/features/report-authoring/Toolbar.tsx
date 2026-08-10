import { Box, Stack, IconButton, Tooltip, Divider, ToggleButton, Slider, Typography, Button } from '@mui/material';
import UndoRoundedIcon from '@mui/icons-material/UndoRounded';
import RedoRoundedIcon from '@mui/icons-material/RedoRounded';
import GridOnRoundedIcon from '@mui/icons-material/GridOnRounded';
import AlignHorizontalLeftRoundedIcon from '@mui/icons-material/AlignHorizontalLeftRounded';
import AlignHorizontalCenterRoundedIcon from '@mui/icons-material/AlignHorizontalCenterRounded';
import AlignHorizontalRightRoundedIcon from '@mui/icons-material/AlignHorizontalRightRounded';
import AlignVerticalTopRoundedIcon from '@mui/icons-material/AlignVerticalTopRounded';
import AlignVerticalCenterRoundedIcon from '@mui/icons-material/AlignVerticalCenterRounded';
import AlignVerticalBottomRoundedIcon from '@mui/icons-material/AlignVerticalBottomRounded';
import SpaceBarRoundedIcon from '@mui/icons-material/SpaceBarRounded';
import ZoomInRoundedIcon from '@mui/icons-material/ZoomInRounded';
import ZoomOutRoundedIcon from '@mui/icons-material/ZoomOutRounded';
import SaveRoundedIcon from '@mui/icons-material/SaveRounded';

interface ToolbarProps {
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  snapToGrid: boolean;
  onToggleSnap: () => void;
  zoom: number;
  onZoomChange: (zoom: number) => void;
  selectionCount: number;
  onAlign: (edge: 'left' | 'right' | 'top' | 'bottom' | 'centerH' | 'centerV') => void;
  onDistribute: (axis: 'horizontal' | 'vertical') => void;
  onSave: () => void;
  isSaving: boolean;
}

export function Toolbar({
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  snapToGrid,
  onToggleSnap,
  zoom,
  onZoomChange,
  selectionCount,
  onAlign,
  onDistribute,
  onSave,
  isSaving,
}: ToolbarProps) {
  const canAlign = selectionCount >= 2;
  const canDistribute = selectionCount >= 3;

  return (
    <Stack
      direction="row"
      spacing={1}
      sx={{ alignItems: 'center', px: 2, py: 1, borderBottom: '1px solid', borderColor: 'divider', flexWrap: 'wrap', rowGap: 1 }}
    >
      <Tooltip title="Undo">
        <span>
          <IconButton size="small" onClick={onUndo} disabled={!canUndo}>
            <UndoRoundedIcon fontSize="small" />
          </IconButton>
        </span>
      </Tooltip>
      <Tooltip title="Redo">
        <span>
          <IconButton size="small" onClick={onRedo} disabled={!canRedo}>
            <RedoRoundedIcon fontSize="small" />
          </IconButton>
        </span>
      </Tooltip>

      <Divider orientation="vertical" flexItem />

      <Tooltip title="Snap to grid">
        <ToggleButton size="small" value="snap" selected={snapToGrid} onChange={onToggleSnap} sx={{ border: 0, p: 0.5 }}>
          <GridOnRoundedIcon fontSize="small" />
        </ToggleButton>
      </Tooltip>

      <Divider orientation="vertical" flexItem />

      <Tooltip title="Align left"><span><IconButton size="small" disabled={!canAlign} onClick={() => onAlign('left')}><AlignHorizontalLeftRoundedIcon fontSize="small" /></IconButton></span></Tooltip>
      <Tooltip title="Align center"><span><IconButton size="small" disabled={!canAlign} onClick={() => onAlign('centerH')}><AlignHorizontalCenterRoundedIcon fontSize="small" /></IconButton></span></Tooltip>
      <Tooltip title="Align right"><span><IconButton size="small" disabled={!canAlign} onClick={() => onAlign('right')}><AlignHorizontalRightRoundedIcon fontSize="small" /></IconButton></span></Tooltip>
      <Tooltip title="Align top"><span><IconButton size="small" disabled={!canAlign} onClick={() => onAlign('top')}><AlignVerticalTopRoundedIcon fontSize="small" /></IconButton></span></Tooltip>
      <Tooltip title="Align middle"><span><IconButton size="small" disabled={!canAlign} onClick={() => onAlign('centerV')}><AlignVerticalCenterRoundedIcon fontSize="small" /></IconButton></span></Tooltip>
      <Tooltip title="Align bottom"><span><IconButton size="small" disabled={!canAlign} onClick={() => onAlign('bottom')}><AlignVerticalBottomRoundedIcon fontSize="small" /></IconButton></span></Tooltip>

      <Divider orientation="vertical" flexItem />

      <Tooltip title="Distribute horizontally"><span><IconButton size="small" disabled={!canDistribute} onClick={() => onDistribute('horizontal')}><SpaceBarRoundedIcon fontSize="small" sx={{ transform: 'rotate(90deg)' }} /></IconButton></span></Tooltip>
      <Tooltip title="Distribute vertically"><span><IconButton size="small" disabled={!canDistribute} onClick={() => onDistribute('vertical')}><SpaceBarRoundedIcon fontSize="small" /></IconButton></span></Tooltip>

      <Divider orientation="vertical" flexItem />

      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', width: 160 }}>
        <ZoomOutRoundedIcon fontSize="small" />
        <Slider
          size="small"
          min={0.4}
          max={1.5}
          step={0.1}
          value={zoom}
          onChange={(_e, value) => onZoomChange(value as number)}
        />
        <ZoomInRoundedIcon fontSize="small" />
        <Typography variant="caption" sx={{ width: 36 }}>
          {Math.round(zoom * 100)}%
        </Typography>
      </Stack>

      <Box sx={{ flexGrow: 1 }} />

      <Button variant="contained" size="small" startIcon={<SaveRoundedIcon />} onClick={onSave} disabled={isSaving}>
        {isSaving ? 'Saving…' : 'Save report'}
      </Button>
    </Stack>
  );
}
