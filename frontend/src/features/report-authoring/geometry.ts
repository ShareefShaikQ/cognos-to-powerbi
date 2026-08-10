import type { DesignerVisual } from './types';

const MIN_SIZE = 60;

export function applyMove(visual: DesignerVisual, dx: number, dy: number): Pick<DesignerVisual, 'x' | 'y'> {
  return { x: Math.max(0, visual.x + dx), y: Math.max(0, visual.y + dy) };
}

export function applyResize(
  visual: DesignerVisual,
  handle: string,
  dx: number,
  dy: number
): Pick<DesignerVisual, 'x' | 'y' | 'width' | 'height'> {
  let { x, y, width, height } = visual;

  if (handle.includes('e')) width = Math.max(MIN_SIZE, visual.width + dx);
  if (handle.includes('s')) height = Math.max(MIN_SIZE, visual.height + dy);
  if (handle.includes('w')) {
    const newWidth = Math.max(MIN_SIZE, visual.width - dx);
    x = visual.x + (visual.width - newWidth);
    width = newWidth;
  }
  if (handle.includes('n')) {
    const newHeight = Math.max(MIN_SIZE, visual.height - dy);
    y = visual.y + (visual.height - newHeight);
    height = newHeight;
  }

  return { x, y, width, height };
}
