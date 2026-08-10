import { useCallback, useRef } from 'react';
import { Box, Stack, Typography, Chip } from '@mui/material';
import LockRoundedIcon from '@mui/icons-material/LockRounded';
import VisibilityOffRoundedIcon from '@mui/icons-material/VisibilityOffRounded';
import type { DesignerVisual } from './types';
import { VISUAL_ICONS } from './visualIcons';

type ResizeHandle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';

const HANDLES: ResizeHandle[] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];

const HANDLE_CURSOR: Record<ResizeHandle, string> = {
  nw: 'nwse-resize',
  n: 'ns-resize',
  ne: 'nesw-resize',
  e: 'ew-resize',
  se: 'nwse-resize',
  s: 'ns-resize',
  sw: 'nesw-resize',
  w: 'ew-resize',
};

interface CanvasVisualProps {
  visual: DesignerVisual;
  selected: boolean;
  zoom: number;
  gridSize: number;
  snapToGrid: boolean;
  onSelect: (additive: boolean) => void;
  onBeginGesture: () => void;
  onMove: (dx: number, dy: number) => void;
  onResize: (handle: ResizeHandle, dx: number, dy: number) => void;
  onEndGesture: () => void;
  onDropField?: (payload: { table: string; column: string; isMeasure: boolean }) => void;
}

function snap(value: number, gridSize: number, enabled: boolean) {
  return enabled ? Math.round(value / gridSize) * gridSize : value;
}

export function CanvasVisual({
  visual,
  selected,
  zoom,
  gridSize,
  snapToGrid,
  onSelect,
  onBeginGesture,
  onMove,
  onResize,
  onEndGesture,
  onDropField,
}: CanvasVisualProps) {
  const dragOrigin = useRef<{ x: number; y: number } | null>(null);
  const Icon = VISUAL_ICONS[visual.type];

  const handlePointerDown = useCallback(
    (event: React.PointerEvent) => {
      if (visual.locked) {
        onSelect(event.shiftKey);
        return;
      }
      event.stopPropagation();
      onSelect(event.shiftKey);
      onBeginGesture();
      dragOrigin.current = { x: event.clientX, y: event.clientY };
      const target = event.currentTarget;
      target.setPointerCapture(event.pointerId);

      const handleMove = (moveEvent: PointerEvent) => {
        if (!dragOrigin.current) return;
        const dx = (moveEvent.clientX - dragOrigin.current.x) / zoom;
        const dy = (moveEvent.clientY - dragOrigin.current.y) / zoom;
        onMove(snap(dx, gridSize, snapToGrid), snap(dy, gridSize, snapToGrid));
      };
      const handleUp = () => {
        dragOrigin.current = null;
        onEndGesture();
        window.removeEventListener('pointermove', handleMove);
        window.removeEventListener('pointerup', handleUp);
      };
      window.addEventListener('pointermove', handleMove);
      window.addEventListener('pointerup', handleUp);
    },
    [visual.locked, onSelect, onBeginGesture, onMove, onEndGesture, zoom, gridSize, snapToGrid]
  );

  const handleResizeStart = useCallback(
    (handle: ResizeHandle) => (event: React.PointerEvent) => {
      event.stopPropagation();
      onBeginGesture();
      const origin = { x: event.clientX, y: event.clientY };
      const target = event.currentTarget;
      target.setPointerCapture(event.pointerId);

      const handleMove = (moveEvent: PointerEvent) => {
        const dx = (moveEvent.clientX - origin.x) / zoom;
        const dy = (moveEvent.clientY - origin.y) / zoom;
        onResize(handle, snap(dx, gridSize, snapToGrid), snap(dy, gridSize, snapToGrid));
      };
      const handleUp = () => {
        onEndGesture();
        window.removeEventListener('pointermove', handleMove);
        window.removeEventListener('pointerup', handleUp);
      };
      window.addEventListener('pointermove', handleMove);
      window.addEventListener('pointerup', handleUp);
    },
    [onBeginGesture, onResize, onEndGesture, zoom, gridSize, snapToGrid]
  );

  return (
    <Box
      onPointerDown={handlePointerDown}
      sx={{
        position: 'absolute',
        left: visual.x,
        top: visual.y,
        width: visual.width,
        height: visual.height,
        opacity: visual.hidden ? 0.4 : 1,
        border: '1px solid',
        borderColor: selected ? 'primary.main' : 'divider',
        outline: selected ? '2px solid' : 'none',
        outlineColor: selected ? 'primary.main' : 'transparent',
        outlineOffset: 1,
        borderRadius: 1.5,
        bgcolor: 'background.paper',
        boxShadow: selected ? 3 : 1,
        cursor: visual.locked ? 'default' : 'grab',
        userSelect: 'none',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      <Stack
        direction="row"
        spacing={0.5}
        sx={{
          alignItems: 'center',
          px: 1,
          py: 0.5,
          borderBottom: '1px solid',
          borderColor: 'divider',
          bgcolor: 'background.default',
          borderTopLeftRadius: 6,
          borderTopRightRadius: 6,
        }}
      >
        <Icon sx={{ fontSize: 15 }} color="primary" />
        <Typography variant="caption" noWrap sx={{ fontWeight: 700, flexGrow: 1 }}>
          {visual.title}
        </Typography>
        {visual.locked && <LockRoundedIcon sx={{ fontSize: 13 }} color="action" />}
        {visual.hidden && <VisibilityOffRoundedIcon sx={{ fontSize: 13 }} color="action" />}
      </Stack>

      <Box
        sx={{ flexGrow: 1, p: 1, overflow: 'hidden' }}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          if (!onDropField) return;
          const raw = e.dataTransfer.getData('application/x-migration-console-field');
          if (!raw) return;
          onDropField(JSON.parse(raw));
        }}
      >
        {visual.fields.length === 0 ? (
          <Typography variant="caption" color="text.secondary">
            Drag fields here from the Field Well
          </Typography>
        ) : (
          <Stack direction="row" spacing={0.5} sx={{ flexWrap: 'wrap', rowGap: 0.5 }}>
            {visual.fields.map((f) => (
              <Chip
                key={f.id}
                size="small"
                variant="outlined"
                color={f.isMeasure ? 'secondary' : 'default'}
                label={`${f.column} · ${f.role}`}
                sx={{ fontSize: 10, height: 20 }}
              />
            ))}
          </Stack>
        )}
      </Box>

      {selected &&
        !visual.locked &&
        HANDLES.map((handle) => (
          <Box
            key={handle}
            onPointerDown={handleResizeStart(handle)}
            sx={{
              position: 'absolute',
              width: 9,
              height: 9,
              bgcolor: 'primary.main',
              border: '1.5px solid',
              borderColor: 'background.paper',
              borderRadius: '50%',
              cursor: HANDLE_CURSOR[handle],
              ...(handle.includes('n') ? { top: -5 } : handle.includes('s') ? { bottom: -5 } : { top: '50%', marginTop: '-4.5px' }),
              ...(handle.includes('w') ? { left: -5 } : handle.includes('e') ? { right: -5 } : { left: '50%', marginLeft: '-4.5px' }),
            }}
          />
        ))}
    </Box>
  );
}
