import { useState } from 'react';
import { Paper, Typography, Box, IconButton, Stack, Tooltip } from '@mui/material';
import ExpandMoreRoundedIcon from '@mui/icons-material/ExpandMoreRounded';
import ChevronRightRoundedIcon from '@mui/icons-material/ChevronRightRounded';
import ContentCopyRoundedIcon from '@mui/icons-material/ContentCopyRounded';

type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };

function JsonNode({ label, value, depth }: { label: string; value: JsonValue; depth: number }) {
  const [open, setOpen] = useState(depth < 1);
  const isObject = value !== null && typeof value === 'object';

  if (!isObject) {
    const display = typeof value === 'string' ? `"${value}"` : String(value);
    const color = typeof value === 'string' ? '#0B8043' : typeof value === 'number' ? '#1A73E8' : '#9333EA';
    return (
      <Box sx={{ pl: depth * 2, fontFamily: 'IBM Plex Mono, monospace', fontSize: 12.5, py: 0.25 }}>
        <span style={{ color: '#5B6675' }}>{label}: </span>
        <span style={{ color }}>{display}</span>
      </Box>
    );
  }

  const entries = Array.isArray(value) ? value.map((v, i) => [String(i), v] as const) : Object.entries(value);

  return (
    <Box sx={{ pl: depth * 2 }}>
      <Stack
        direction="row"
        sx={{ alignItems: 'center', cursor: 'pointer', userSelect: 'none', py: 0.25 }}
        onClick={() => setOpen((o) => !o)}
      >
        {open ? <ExpandMoreRoundedIcon sx={{ fontSize: 16 }} /> : <ChevronRightRoundedIcon sx={{ fontSize: 16 }} />}
        <Typography sx={{ fontFamily: 'IBM Plex Mono, monospace', fontSize: 12.5, fontWeight: 600 }}>
          {label} {Array.isArray(value) ? `[${entries.length}]` : `{${entries.length}}`}
        </Typography>
      </Stack>
      {open && entries.map(([k, v]) => <JsonNode key={k} label={k} value={v as JsonValue} depth={depth + 1} />)}
    </Box>
  );
}

export function JsonViewer({ data }: { data: Record<string, unknown> }) {
  return (
    <Paper variant="outlined" sx={{ p: 2.5 }}>
      <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', mb: 1 }}>
        <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
          Raw migration_summary.json
        </Typography>
        <Tooltip title="Copy JSON">
          <IconButton size="small" onClick={() => navigator.clipboard.writeText(JSON.stringify(data, null, 2))}>
            <ContentCopyRoundedIcon fontSize="small" />
          </IconButton>
        </Tooltip>
      </Stack>
      <Box sx={{ maxHeight: 420, overflow: 'auto', bgcolor: 'background.default', borderRadius: 1, p: 1.5 }}>
        <JsonNode label="root" value={data as JsonValue} depth={0} />
      </Box>
    </Paper>
  );
}
