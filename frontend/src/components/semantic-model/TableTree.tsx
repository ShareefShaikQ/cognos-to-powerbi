import { useMemo, useState } from 'react';
import { Box, Stack, Typography, Chip, Collapse, IconButton } from '@mui/material';
import ExpandMoreRoundedIcon from '@mui/icons-material/ExpandMoreRounded';
import ChevronRightRoundedIcon from '@mui/icons-material/ChevronRightRounded';
import TableChartRoundedIcon from '@mui/icons-material/TableChartRounded';
import ViewColumnRoundedIcon from '@mui/icons-material/ViewColumnRounded';
import FunctionsRoundedIcon from '@mui/icons-material/FunctionsRounded';
import VisibilityOffRoundedIcon from '@mui/icons-material/VisibilityOffRounded';
import StorageRoundedIcon from '@mui/icons-material/StorageRounded';
import type { SemanticTable } from '../../types/semanticModel';

function matches(text: string, query: string) {
  return text.toLowerCase().includes(query.toLowerCase());
}

function ColumnRow({ name, dataType, sourceColumn, isHidden }: { name: string; dataType: string; sourceColumn?: string; isHidden: boolean }) {
  return (
    <Stack direction="row" spacing={1} sx={{ alignItems: 'center', py: 0.4, pl: 5 }}>
      <ViewColumnRoundedIcon sx={{ fontSize: 15 }} color="action" />
      <Typography variant="body2" sx={{ fontFamily: 'IBM Plex Mono, monospace', fontSize: 12.5 }}>
        {name}
      </Typography>
      <Chip size="small" label={dataType} variant="outlined" sx={{ height: 18, fontSize: 10 }} />
      {sourceColumn && sourceColumn !== name && (
        <Typography variant="caption" color="text.secondary">
          ← {sourceColumn}
        </Typography>
      )}
      {isHidden && <VisibilityOffRoundedIcon sx={{ fontSize: 14 }} color="disabled" />}
    </Stack>
  );
}

function MeasureRow({ name, expression, isHidden }: { name: string; expression: string; isHidden: boolean }) {
  return (
    <Box sx={{ py: 0.4, pl: 5 }}>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
        <FunctionsRoundedIcon sx={{ fontSize: 15 }} color="secondary" />
        <Typography variant="body2" sx={{ fontFamily: 'IBM Plex Mono, monospace', fontSize: 12.5, fontWeight: 600 }}>
          {name}
        </Typography>
        {isHidden && <VisibilityOffRoundedIcon sx={{ fontSize: 14 }} color="disabled" />}
      </Stack>
      {expression && (
        <Typography
          variant="caption"
          color="text.secondary"
          sx={{ fontFamily: 'IBM Plex Mono, monospace', fontSize: 11, display: 'block', pl: 3, whiteSpace: 'pre-wrap' }}
        >
          {expression}
        </Typography>
      )}
    </Box>
  );
}

function TableNode({ table, query }: { table: SemanticTable; query: string }) {
  const [open, setOpen] = useState(Boolean(query));

  const visibleColumns = useMemo(
    () => table.columns.filter((c) => !query || matches(c.name, query) || matches(table.name, query)),
    [table.columns, table.name, query]
  );
  const visibleMeasures = useMemo(
    () => table.measures.filter((m) => !query || matches(m.name, query) || matches(table.name, query)),
    [table.measures, table.name, query]
  );

  if (query && !matches(table.name, query) && visibleColumns.length === 0 && visibleMeasures.length === 0) return null;

  return (
    <Box>
      <Stack
        direction="row"
        spacing={1}
        sx={{ alignItems: 'center', py: 0.6, cursor: 'pointer', borderRadius: 1, '&:hover': { bgcolor: 'action.hover' } }}
        onClick={() => setOpen((o) => !o)}
      >
        <IconButton size="small" sx={{ p: 0 }}>
          {open ? <ExpandMoreRoundedIcon fontSize="small" /> : <ChevronRightRoundedIcon fontSize="small" />}
        </IconButton>
        <TableChartRoundedIcon fontSize="small" color="primary" />
        <Typography variant="body2" sx={{ fontWeight: 700 }}>
          {table.name}
        </Typography>
        <Chip size="small" label={`${table.columns.length} cols`} variant="outlined" sx={{ height: 18, fontSize: 10 }} />
        {table.measures.length > 0 && (
          <Chip size="small" label={`${table.measures.length} measures`} variant="outlined" color="secondary" sx={{ height: 18, fontSize: 10 }} />
        )}
        {table.isHidden && <VisibilityOffRoundedIcon sx={{ fontSize: 14 }} color="disabled" />}
      </Stack>
      <Collapse in={open}>
        {table.partitions.length > 0 && (
          <Stack direction="row" spacing={1} sx={{ alignItems: 'center', py: 0.4, pl: 5 }}>
            <StorageRoundedIcon sx={{ fontSize: 15 }} color="action" />
            <Typography variant="caption" color="text.secondary">
              {table.partitions.map((p) => `${p.name} (${p.mode})`).join(', ')}
            </Typography>
          </Stack>
        )}
        {visibleColumns.map((c) => (
          <ColumnRow key={c.name} name={c.name} dataType={c.dataType} sourceColumn={c.sourceColumn} isHidden={c.isHidden} />
        ))}
        {visibleMeasures.map((m) => (
          <MeasureRow key={m.name} name={m.name} expression={m.expression} isHidden={m.isHidden} />
        ))}
      </Collapse>
    </Box>
  );
}

export function TableTree({ tables, query }: { tables: SemanticTable[]; query: string }) {
  return (
    <Stack spacing={0.25}>
      {tables.map((t) => (
        <TableNode key={t.name} table={t} query={query} />
      ))}
    </Stack>
  );
}
