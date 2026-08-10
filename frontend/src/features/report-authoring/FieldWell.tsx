import { useMemo, useState } from 'react';
import { Box, Typography, TextField, InputAdornment, Stack, Chip } from '@mui/material';
import SearchRoundedIcon from '@mui/icons-material/SearchRounded';
import TableChartRoundedIcon from '@mui/icons-material/TableChartRounded';
import ViewColumnRoundedIcon from '@mui/icons-material/ViewColumnRounded';
import FunctionsRoundedIcon from '@mui/icons-material/FunctionsRounded';
import type { SemanticModel } from '../../types/semanticModel';
import type { DesignerVisual, FieldRole } from './types';

interface DraggableFieldPayload {
  table: string;
  column: string;
  isMeasure: boolean;
}

interface DraggableExistingFieldPayload {
  fieldId: string;
}

const FIELD_DRAG_MIME = 'application/x-migration-console-field';
const EXISTING_FIELD_DRAG_MIME = 'application/x-migration-console-existing-field';

interface FieldWellProps {
  model?: SemanticModel;
  selectedVisual: DesignerVisual | null;
  onAssignField: (payload: DraggableFieldPayload, role: FieldRole) => void;
  onRemoveField: (fieldId: string) => void;
  onChangeFieldRole: (fieldId: string, role: FieldRole) => void;
}

const ROLE_ORDER: FieldRole[] = ['values', 'axis', 'legend', 'rows', 'columns', 'tooltips'];
const ROLE_LABEL: Record<FieldRole, string> = {
  values: 'Values',
  axis: 'Axis',
  legend: 'Legend',
  rows: 'Rows',
  columns: 'Columns',
  tooltips: 'Tooltips',
};

export function FieldWell({ model, selectedVisual, onAssignField, onRemoveField, onChangeFieldRole }: FieldWellProps) {
  const [query, setQuery] = useState('');

  const filteredTables = useMemo(() => {
    if (!model) return [];
    if (!query) return model.tables;
    const q = query.toLowerCase();
    return model.tables
      .map((t) => ({
        ...t,
        columns: t.columns.filter((c) => c.name.toLowerCase().includes(q) || t.name.toLowerCase().includes(q)),
        measures: t.measures.filter((m) => m.name.toLowerCase().includes(q) || t.name.toLowerCase().includes(q)),
      }))
      .filter((t) => t.columns.length > 0 || t.measures.length > 0 || t.name.toLowerCase().includes(q));
  }, [model, query]);

  return (
    <Box sx={{ p: 1.5, display: 'flex', flexDirection: 'column', gap: 1.5, minHeight: 0, flexGrow: 1 }}>
      <Box>
        <Typography variant="overline" color="text.secondary" sx={{ px: 0.5 }}>
          Field Well
        </Typography>
        <TextField
          fullWidth
          size="small"
          placeholder="Search fields…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          slotProps={{ input: { startAdornment: (
            <InputAdornment position="start">
              <SearchRoundedIcon fontSize="small" />
            </InputAdornment>
          ) } }}
        />
      </Box>

      <Box sx={{ overflow: 'auto', flexGrow: 1, maxHeight: 260 }}>
        {!model || filteredTables.length === 0 ? (
          <Typography variant="caption" color="text.secondary">
            No semantic model fields available.
          </Typography>
        ) : (
          filteredTables.map((t) => (
            <Box key={t.name} sx={{ mb: 1 }}>
              <Stack direction="row" spacing={0.5} sx={{ alignItems: 'center', mb: 0.25 }}>
                <TableChartRoundedIcon sx={{ fontSize: 13 }} color="primary" />
                <Typography variant="caption" sx={{ fontWeight: 700 }}>
                  {t.name}
                </Typography>
              </Stack>
              {t.columns.map((c) => (
                <Box
                  key={c.name}
                  draggable
                  onDragStart={(e) => {
                    const payload: DraggableFieldPayload = { table: t.name, column: c.name, isMeasure: false };
                    e.dataTransfer.setData(FIELD_DRAG_MIME, JSON.stringify(payload));
                  }}
                  sx={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 0.5,
                    pl: 2,
                    py: 0.25,
                    cursor: 'grab',
                    borderRadius: 1,
                    '&:hover': { bgcolor: 'action.hover' },
                  }}
                >
                  <ViewColumnRoundedIcon sx={{ fontSize: 13 }} color="action" />
                  <Typography variant="caption" sx={{ fontFamily: 'IBM Plex Mono, monospace' }}>
                    {c.name}
                  </Typography>
                </Box>
              ))}
              {t.measures.map((m) => (
                <Box
                  key={m.name}
                  draggable
                  onDragStart={(e) => {
                    const payload: DraggableFieldPayload = { table: t.name, column: m.name, isMeasure: true };
                    e.dataTransfer.setData(FIELD_DRAG_MIME, JSON.stringify(payload));
                  }}
                  sx={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 0.5,
                    pl: 2,
                    py: 0.25,
                    cursor: 'grab',
                    borderRadius: 1,
                    '&:hover': { bgcolor: 'action.hover' },
                  }}
                >
                  <FunctionsRoundedIcon sx={{ fontSize: 13 }} color="secondary" />
                  <Typography variant="caption" sx={{ fontFamily: 'IBM Plex Mono, monospace', fontWeight: 600 }}>
                    {m.name}
                  </Typography>
                </Box>
              ))}
            </Box>
          ))
        )}
      </Box>

      <Box sx={{ borderTop: '1px solid', borderColor: 'divider', pt: 1.5 }}>
        <Typography variant="overline" color="text.secondary" sx={{ px: 0.5 }}>
          {selectedVisual ? `${selectedVisual.title} — Buckets` : 'Select a visual to assign fields'}
        </Typography>
        {selectedVisual && (
          <Stack spacing={1} sx={{ mt: 0.5 }}>
            {ROLE_ORDER.map((role) => {
              const assigned = selectedVisual.fields.filter((f) => f.role === role);
              return (
                <Box
                  key={role}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    const existingRaw = e.dataTransfer.getData(EXISTING_FIELD_DRAG_MIME);
                    if (existingRaw) {
                      const existing = JSON.parse(existingRaw) as DraggableExistingFieldPayload;
                      onChangeFieldRole(existing.fieldId, role);
                      return;
                    }
                    const raw = e.dataTransfer.getData(FIELD_DRAG_MIME);
                    if (!raw) return;
                    const payload = JSON.parse(raw) as DraggableFieldPayload;
                    onAssignField(payload, role);
                  }}
                  sx={{
                    border: '1px dashed',
                    borderColor: 'divider',
                    borderRadius: 1,
                    p: 0.75,
                    minHeight: 30,
                  }}
                >
                  <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600, display: 'block', mb: 0.25 }}>
                    {ROLE_LABEL[role]}
                  </Typography>
                  <Stack direction="row" spacing={0.5} sx={{ flexWrap: 'wrap', rowGap: 0.5 }}>
                    {assigned.map((f) => (
                      <Chip
                        key={f.id}
                        size="small"
                        label={f.column}
                        onDelete={() => onRemoveField(f.id)}
                        color={f.isMeasure ? 'secondary' : 'default'}
                        variant="outlined"
                        sx={{ fontSize: 10, height: 20, cursor: 'grab' }}
                        component="div"
                        draggable
                        onDragStart={(e: React.DragEvent) => {
                          const payload: DraggableExistingFieldPayload = { fieldId: f.id };
                          e.dataTransfer.setData(EXISTING_FIELD_DRAG_MIME, JSON.stringify(payload));
                        }}
                      />
                    ))}
                  </Stack>
                </Box>
              );
            })}
          </Stack>
        )}
      </Box>
    </Box>
  );
}
