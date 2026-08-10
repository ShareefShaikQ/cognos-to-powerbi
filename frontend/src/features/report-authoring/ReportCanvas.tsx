import { useCallback, useRef, useState } from 'react';
import { Box } from '@mui/material';
import { CanvasVisual } from './CanvasVisual';
import type { DesignerPage } from './types';

const PAGE_WIDTH = 1280;
const PAGE_HEIGHT = 720;
const MIN_SIZE = 60;

interface ReportCanvasProps {
  page: DesignerPage;
  selectedVisualIds: string[];
  zoom: number;
  gridSize: number;
  snapToGrid: boolean;
  onSelect: (ids: string[], additive: boolean) => void;
  onBeginGesture: () => void;
  onMoveVisual: (id: string, dx: number, dy: number) => void;
  onResizeVisual: (id: string, handle: string, dx: number, dy: number) => void;
  onEndGesture: () => void;
  onDropField?: (visualId: string, payload: { table: string; column: string; isMeasure: boolean }) => void;
}

export function ReportCanvas({
  page,
  selectedVisualIds,
  zoom,
  gridSize,
  snapToGrid,
  onSelect,
  onBeginGesture,
  onMoveVisual,
  onResizeVisual,
  onEndGesture,
  onDropField,
}: ReportCanvasProps) {
  const canvasRef = useRef<HTMLDivElement>(null);
  const [marquee, setMarquee] = useState<{ x: number; y: number; w: number; h: number } | null>(null);

  const sorted = [...page.visuals].sort((a, b) => a.z - b.z);

  const handleCanvasPointerDown = useCallback(
    (event: React.PointerEvent) => {
      if (event.target !== canvasRef.current) return;
      const rect = canvasRef.current!.getBoundingClientRect();
      const startX = (event.clientX - rect.left) / zoom;
      const startY = (event.clientY - rect.top) / zoom;
      if (!event.shiftKey) onSelect([], false);

      const handleMove = (moveEvent: PointerEvent) => {
        const curX = (moveEvent.clientX - rect.left) / zoom;
        const curY = (moveEvent.clientY - rect.top) / zoom;
        const x = Math.min(startX, curX);
        const y = Math.min(startY, curY);
        const w = Math.abs(curX - startX);
        const h = Math.abs(curY - startY);
        setMarquee({ x, y, w, h });

        const hits = page.visuals
          .filter((v) => v.x < x + w && v.x + v.width > x && v.y < y + h && v.y + v.height > y)
          .map((v) => v.id);
        onSelect(hits, event.shiftKey);
      };
      const handleUp = () => {
        setMarquee(null);
        window.removeEventListener('pointermove', handleMove);
        window.removeEventListener('pointerup', handleUp);
      };
      window.addEventListener('pointermove', handleMove);
      window.addEventListener('pointerup', handleUp);
    },
    [zoom, page.visuals, onSelect]
  );

  return (
    <Box sx={{ overflow: 'auto', flexGrow: 1, bgcolor: 'action.hover', p: 4 }}>
      <Box
        ref={canvasRef}
        onPointerDown={handleCanvasPointerDown}
        sx={{
          position: 'relative',
          width: PAGE_WIDTH * zoom,
          height: PAGE_HEIGHT * zoom,
          mx: 'auto',
          bgcolor: 'background.paper',
          boxShadow: 2,
          backgroundImage: snapToGrid
            ? `linear-gradient(to right, rgba(0,0,0,0.05) 1px, transparent 1px), linear-gradient(to bottom, rgba(0,0,0,0.05) 1px, transparent 1px)`
            : 'none',
          backgroundSize: `${gridSize * zoom}px ${gridSize * zoom}px`,
        }}
      >
        <Box sx={{ transform: `scale(${zoom})`, transformOrigin: 'top left', width: PAGE_WIDTH, height: PAGE_HEIGHT, position: 'relative' }}>
          {sorted.map((visual) => (
            <CanvasVisual
              key={visual.id}
              visual={visual}
              selected={selectedVisualIds.includes(visual.id)}
              zoom={zoom}
              gridSize={gridSize}
              snapToGrid={snapToGrid}
              onSelect={(additive) => onSelect([visual.id], additive)}
              onBeginGesture={onBeginGesture}
              onMove={(dx, dy) => onMoveVisual(visual.id, dx, dy)}
              onResize={(handle, dx, dy) => onResizeVisual(visual.id, handle, dx, dy)}
              onEndGesture={onEndGesture}
              onDropField={onDropField ? (payload) => onDropField(visual.id, payload) : undefined}
            />
          ))}
          {marquee && (
            <Box
              sx={{
                position: 'absolute',
                left: marquee.x,
                top: marquee.y,
                width: marquee.w,
                height: marquee.h,
                border: '1px dashed',
                borderColor: 'primary.main',
                bgcolor: 'rgba(27,58,107,0.08)',
                pointerEvents: 'none',
              }}
            />
          )}
        </Box>
      </Box>
    </Box>
  );
}

export const CANVAS_MIN_SIZE = MIN_SIZE;
