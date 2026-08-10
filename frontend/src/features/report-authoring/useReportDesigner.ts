import { useCallback, useMemo, useReducer, useRef, useState } from 'react';
import type { DesignerField, DesignerPage, DesignerReport, DesignerVisual, FieldRole, PBIVisualType } from './types';
import { VISUAL_LIBRARY } from './types';
import { generateId } from './idGen';
import { createBlankReport } from './fromCognos';

interface HistoryState {
  past: DesignerReport[];
  present: DesignerReport;
  future: DesignerReport[];
}

type HistoryAction =
  | { type: 'SET'; report: DesignerReport; resetHistory?: boolean }
  | { type: 'UPDATE_TRANSIENT'; report: DesignerReport }
  | { type: 'COMMIT_TRANSIENT'; preTransient: DesignerReport }
  | { type: 'UNDO' }
  | { type: 'REDO' };

const MAX_HISTORY = 60;

function historyReducer(state: HistoryState, action: HistoryAction): HistoryState {
  switch (action.type) {
    case 'SET':
      return action.resetHistory
        ? { past: [], present: action.report, future: [] }
        : { past: [...state.past, state.present].slice(-MAX_HISTORY), present: action.report, future: [] };
    case 'UPDATE_TRANSIENT':
      // Replace present without touching history (used for in-progress drags/resizes).
      return { ...state, present: action.report };
    case 'COMMIT_TRANSIENT':
      // The gesture's live edits already live in `present` (pushed there via
      // UPDATE_TRANSIENT with no history entries). Committing means recording the
      // *pre-gesture* snapshot as the undo point, one entry for the whole gesture.
      return { past: [...state.past, action.preTransient].slice(-MAX_HISTORY), present: state.present, future: [] };
    case 'UNDO': {
      if (state.past.length === 0) return state;
      const previous = state.past[state.past.length - 1];
      return { past: state.past.slice(0, -1), present: previous, future: [state.present, ...state.future] };
    }
    case 'REDO': {
      if (state.future.length === 0) return state;
      const next = state.future[0];
      return { past: [...state.past, state.present], present: next, future: state.future.slice(1) };
    }
    default:
      return state;
  }
}

export function useReportDesigner(initialReport?: DesignerReport) {
  const [history, dispatch] = useReducer(historyReducer, undefined, () => ({
    past: [],
    present: initialReport ?? createBlankReport(),
    future: [],
  }));
  // Snapshot taken right before a transient (uncommitted) edit begins, so COMMIT_TRANSIENT can push it.
  const preTransientRef = useRef<DesignerReport | null>(null);

  const [activePageId, setActivePageId] = useState<string>(history.present.pages[0]?.id ?? '');
  const [selectedVisualIds, setSelectedVisualIds] = useState<string[]>([]);
  const [zoom, setZoom] = useState(1);
  const [snapToGrid, setSnapToGrid] = useState(true);
  const [gridSize] = useState(8);

  const report = history.present;
  const activePage = useMemo(
    () => report.pages.find((p) => p.id === activePageId) ?? report.pages[0],
    [report.pages, activePageId]
  );

  const loadReport = useCallback((next: DesignerReport) => {
    dispatch({ type: 'SET', report: next, resetHistory: true });
    setActivePageId(next.pages[0]?.id ?? '');
    setSelectedVisualIds([]);
    preTransientRef.current = null;
  }, []);

  const commitReport = useCallback((updater: (report: DesignerReport) => DesignerReport) => {
    dispatch({ type: 'SET', report: updater(history.present) });
  }, [history.present]);

  // For drag/resize: begin captures the pre-edit state once, subsequent calls only
  // mutate the live "present" (no history entries), and end() commits a single
  // history entry covering the whole gesture.
  const beginTransientEdit = useCallback(() => {
    if (preTransientRef.current === null) preTransientRef.current = history.present;
  }, [history.present]);

  const updateTransient = useCallback((updater: (report: DesignerReport) => DesignerReport) => {
    dispatch({ type: 'UPDATE_TRANSIENT', report: updater(history.present) });
  }, [history.present]);

  const endTransientEdit = useCallback(() => {
    if (preTransientRef.current !== null) {
      dispatch({ type: 'COMMIT_TRANSIENT', preTransient: preTransientRef.current });
      preTransientRef.current = null;
    }
  }, []);

  const updatePage = useCallback(
    (pageId: string, updater: (page: DesignerPage) => DesignerPage) => {
      commitReport((r) => ({ ...r, pages: r.pages.map((p) => (p.id === pageId ? updater(p) : p)) }));
    },
    [commitReport]
  );

  const updateVisual = useCallback(
    (visualId: string, patch: Partial<DesignerVisual>) => {
      updatePage(activePage.id, (page) => ({
        ...page,
        visuals: page.visuals.map((v) => (v.id === visualId ? { ...v, ...patch } : v)),
      }));
    },
    [activePage?.id, updatePage]
  );

  const updateVisualTransient = useCallback(
    (visualId: string, patch: Partial<DesignerVisual>) => {
      updateTransient((r) => ({
        ...r,
        pages: r.pages.map((p) =>
          p.id !== activePage.id ? p : { ...p, visuals: p.visuals.map((v) => (v.id === visualId ? { ...v, ...patch } : v)) }
        ),
      }));
    },
    [activePage?.id, updateTransient]
  );

  const addVisual = useCallback(
    (type: PBIVisualType, position?: { x: number; y: number }) => {
      const lib = VISUAL_LIBRARY.find((v) => v.type === type) ?? VISUAL_LIBRARY[0];
      const maxZ = Math.max(0, ...activePage.visuals.map((v) => v.z));
      const newVisual: DesignerVisual = {
        id: generateId('visual'),
        type,
        title: lib.label,
        x: position?.x ?? 40,
        y: position?.y ?? 40,
        width: lib.defaultWidth,
        height: lib.defaultHeight,
        z: maxZ + 1,
        locked: false,
        hidden: false,
        fields: [],
      };
      updatePage(activePage.id, (page) => ({ ...page, visuals: [...page.visuals, newVisual] }));
      setSelectedVisualIds([newVisual.id]);
    },
    [activePage, updatePage]
  );

  const deleteVisuals = useCallback(
    (ids: string[]) => {
      updatePage(activePage.id, (page) => ({ ...page, visuals: page.visuals.filter((v) => !ids.includes(v.id)) }));
      setSelectedVisualIds((prev) => prev.filter((id) => !ids.includes(id)));
    },
    [activePage?.id, updatePage]
  );

  const duplicateVisual = useCallback(
    (id: string) => {
      const source = activePage.visuals.find((v) => v.id === id);
      if (!source) return;
      const maxZ = Math.max(0, ...activePage.visuals.map((v) => v.z));
      const copy: DesignerVisual = {
        ...source,
        id: generateId('visual'),
        title: `${source.title} copy`,
        x: source.x + 24,
        y: source.y + 24,
        z: maxZ + 1,
        fields: source.fields.map((f) => ({ ...f, id: generateId('field') })),
      };
      updatePage(activePage.id, (page) => ({ ...page, visuals: [...page.visuals, copy] }));
      setSelectedVisualIds([copy.id]);
    },
    [activePage, updatePage]
  );

  const reorderZ = useCallback(
    (id: string, direction: 'front' | 'back' | 'forward' | 'backward') => {
      updatePage(activePage.id, (page) => {
        const sorted = [...page.visuals].sort((a, b) => a.z - b.z);
        const index = sorted.findIndex((v) => v.id === id);
        if (index === -1) return page;
        let target = index;
        if (direction === 'front') target = sorted.length - 1;
        if (direction === 'back') target = 0;
        if (direction === 'forward') target = Math.min(sorted.length - 1, index + 1);
        if (direction === 'backward') target = Math.max(0, index - 1);
        const [item] = sorted.splice(index, 1);
        sorted.splice(target, 0, item);
        const rezoned = sorted.map((v, i) => ({ ...v, z: i }));
        return { ...page, visuals: rezoned };
      });
    },
    [activePage?.id, updatePage]
  );

  const select = useCallback((ids: string[], additive = false) => {
    setSelectedVisualIds((prev) => (additive ? Array.from(new Set([...prev, ...ids])) : ids));
  }, []);

  const clearSelection = useCallback(() => setSelectedVisualIds([]), []);

  const addPage = useCallback(() => {
    const newPage: DesignerPage = {
      id: generateId('page'),
      name: `page_${report.pages.length + 1}`,
      displayName: `Page ${report.pages.length + 1}`,
      visuals: [],
    };
    commitReport((r) => ({ ...r, pages: [...r.pages, newPage] }));
    setActivePageId(newPage.id);
  }, [commitReport, report.pages.length]);

  const renamePage = useCallback(
    (pageId: string, displayName: string) => {
      commitReport((r) => ({ ...r, pages: r.pages.map((p) => (p.id === pageId ? { ...p, displayName } : p)) }));
    },
    [commitReport]
  );

  const deletePage = useCallback(
    (pageId: string) => {
      commitReport((r) => {
        const remaining = r.pages.filter((p) => p.id !== pageId);
        return { ...r, pages: remaining.length > 0 ? remaining : [{ id: generateId('page'), name: 'Page 1', displayName: 'Page 1', visuals: [] }] };
      });
      setActivePageId((prev) => (prev === pageId ? report.pages.find((p) => p.id !== pageId)?.id ?? '' : prev));
    },
    [commitReport, report.pages]
  );

  const align = useCallback(
    (edge: 'left' | 'right' | 'top' | 'bottom' | 'centerH' | 'centerV') => {
      if (selectedVisualIds.length < 2) return;
      updatePage(activePage.id, (page) => {
        const selected = page.visuals.filter((v) => selectedVisualIds.includes(v.id));
        const minX = Math.min(...selected.map((v) => v.x));
        const maxX = Math.max(...selected.map((v) => v.x + v.width));
        const minY = Math.min(...selected.map((v) => v.y));
        const maxY = Math.max(...selected.map((v) => v.y + v.height));
        return {
          ...page,
          visuals: page.visuals.map((v) => {
            if (!selectedVisualIds.includes(v.id)) return v;
            if (edge === 'left') return { ...v, x: minX };
            if (edge === 'right') return { ...v, x: maxX - v.width };
            if (edge === 'top') return { ...v, y: minY };
            if (edge === 'bottom') return { ...v, y: maxY - v.height };
            if (edge === 'centerH') return { ...v, x: (minX + maxX) / 2 - v.width / 2 };
            return { ...v, y: (minY + maxY) / 2 - v.height / 2 };
          }),
        };
      });
    },
    [activePage?.id, selectedVisualIds, updatePage]
  );

  const distribute = useCallback(
    (axis: 'horizontal' | 'vertical') => {
      if (selectedVisualIds.length < 3) return;
      updatePage(activePage.id, (page) => {
        const selected = page.visuals
          .filter((v) => selectedVisualIds.includes(v.id))
          .sort((a, b) => (axis === 'horizontal' ? a.x - b.x : a.y - b.y));
        const first = selected[0];
        const last = selected[selected.length - 1];
        const totalSpan = axis === 'horizontal' ? last.x - first.x : last.y - first.y;
        const step = totalSpan / (selected.length - 1);
        const positions = new Map(selected.map((v, i) => [v.id, (axis === 'horizontal' ? first.x : first.y) + step * i]));
        return {
          ...page,
          visuals: page.visuals.map((v) =>
            positions.has(v.id) ? (axis === 'horizontal' ? { ...v, x: positions.get(v.id)! } : { ...v, y: positions.get(v.id)! }) : v
          ),
        };
      });
    },
    [activePage?.id, selectedVisualIds, updatePage]
  );

  const assignField = useCallback(
    (visualId: string, field: Omit<DesignerField, 'id'>) => {
      updatePage(activePage.id, (page) => ({
        ...page,
        visuals: page.visuals.map((v) =>
          v.id === visualId ? { ...v, fields: [...v.fields, { ...field, id: generateId('field') }] } : v
        ),
      }));
    },
    [activePage?.id, updatePage]
  );

  const removeField = useCallback(
    (visualId: string, fieldId: string) => {
      updatePage(activePage.id, (page) => ({
        ...page,
        visuals: page.visuals.map((v) => (v.id === visualId ? { ...v, fields: v.fields.filter((f) => f.id !== fieldId) } : v)),
      }));
    },
    [activePage?.id, updatePage]
  );

  const updateFieldRole = useCallback(
    (visualId: string, fieldId: string, role: FieldRole) => {
      updatePage(activePage.id, (page) => ({
        ...page,
        visuals: page.visuals.map((v) =>
          v.id === visualId ? { ...v, fields: v.fields.map((f) => (f.id === fieldId ? { ...f, role } : f)) } : v
        ),
      }));
    },
    [activePage?.id, updatePage]
  );

  const undo = useCallback(() => dispatch({ type: 'UNDO' }), []);
  const redo = useCallback(() => dispatch({ type: 'REDO' }), []);

  return {
    report,
    activePage,
    activePageId,
    setActivePageId,
    selectedVisualIds,
    zoom,
    setZoom,
    snapToGrid,
    setSnapToGrid,
    gridSize,
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
    loadReport,
    updateVisual,
    updateVisualTransient,
    beginTransientEdit,
    endTransientEdit,
    addVisual,
    deleteVisuals,
    duplicateVisual,
    reorderZ,
    select,
    clearSelection,
    addPage,
    renamePage,
    deletePage,
    align,
    distribute,
    assignField,
    removeField,
    updateFieldRole,
    undo,
    redo,
  };
}
