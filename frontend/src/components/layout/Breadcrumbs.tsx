import { Breadcrumbs as MuiBreadcrumbs, Typography, Link as MuiLink } from '@mui/material';
import { Link, useLocation, useMatches } from 'react-router-dom';

export interface RouteHandle {
  crumb?: string;
}

export function Breadcrumbs() {
  const location = useLocation();
  const matches = useMatches();

  const crumbs = matches
    .filter((m) => Boolean((m.handle as RouteHandle | undefined)?.crumb))
    .map((m) => ({
      label: (m.handle as RouteHandle).crumb as string,
      path: m.pathname,
    }));

  if (crumbs.length === 0) return null;

  return (
    <MuiBreadcrumbs
      separator="/"
      sx={{ fontSize: 13, '& .MuiBreadcrumbs-separator': { color: 'text.secondary' } }}
      aria-label="breadcrumb"
    >
      {crumbs.map((c, i) =>
        i === crumbs.length - 1 || c.path === location.pathname ? (
          <Typography key={c.path} variant="body2" color="text.primary" sx={{ fontWeight: 600 }}>
            {c.label}
          </Typography>
        ) : (
          <MuiLink key={c.path} component={Link} to={c.path} underline="hover" variant="body2" color="text.secondary">
            {c.label}
          </MuiLink>
        )
      )}
    </MuiBreadcrumbs>
  );
}
