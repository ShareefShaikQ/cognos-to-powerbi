import { Box, Typography, Stack } from '@mui/material';
import type { ReactNode } from 'react';

interface PageHeaderProps {
  title: string;
  description?: string;
  actions?: ReactNode;
  dense?: boolean;
}

export function PageHeader({ title, description, actions, dense }: PageHeaderProps) {
  return (
    <Stack direction="row" spacing={2} sx={{ mb: dense ? 1.5 : 3, alignItems: 'flex-start', justifyContent: 'space-between' }}>
      <Box>
        <Typography variant="h4" sx={{ mb: description ? 0.5 : 0 }}>
          {title}
        </Typography>
        {description && (
          <Typography variant="body2" color="text.secondary">
            {description}
          </Typography>
        )}
      </Box>
      {actions && <Box>{actions}</Box>}
    </Stack>
  );
}
