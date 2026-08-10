import { useState } from 'react';
import { Stack, Tabs, Tab, IconButton, TextField, Tooltip } from '@mui/material';
import AddRoundedIcon from '@mui/icons-material/AddRounded';
import DeleteRoundedIcon from '@mui/icons-material/DeleteRounded';
import type { DesignerPage } from './types';

interface PageTabsProps {
  pages: DesignerPage[];
  activePageId: string;
  onSelect: (id: string) => void;
  onAdd: () => void;
  onRename: (id: string, name: string) => void;
  onDelete: (id: string) => void;
}

export function PageTabs({ pages, activePageId, onSelect, onAdd, onRename, onDelete }: PageTabsProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState('');

  return (
    <Stack direction="row" sx={{ alignItems: 'center', borderTop: '1px solid', borderColor: 'divider', px: 1 }}>
      <Tabs value={activePageId} onChange={(_e, value) => onSelect(value)} variant="scrollable" scrollButtons="auto" sx={{ minHeight: 40, flexGrow: 1 }}>
        {pages.map((p) => (
          <Tab
            key={p.id}
            value={p.id}
            sx={{ minHeight: 40, textTransform: 'none' }}
            label={
              editingId === p.id ? (
                <TextField
                  size="small"
                  autoFocus
                  variant="standard"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onClick={(e) => e.stopPropagation()}
                  onBlur={() => {
                    onRename(p.id, draft || p.displayName);
                    setEditingId(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      onRename(p.id, draft || p.displayName);
                      setEditingId(null);
                    }
                  }}
                />
              ) : (
                <span
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    setEditingId(p.id);
                    setDraft(p.displayName);
                  }}
                >
                  {p.displayName}
                </span>
              )
            }
          />
        ))}
      </Tabs>
      <Tooltip title="Add page">
        <IconButton size="small" onClick={onAdd}>
          <AddRoundedIcon fontSize="small" />
        </IconButton>
      </Tooltip>
      <Tooltip title="Delete current page">
        <span>
          <IconButton size="small" disabled={pages.length <= 1} onClick={() => onDelete(activePageId)}>
            <DeleteRoundedIcon fontSize="small" />
          </IconButton>
        </span>
      </Tooltip>
    </Stack>
  );
}
