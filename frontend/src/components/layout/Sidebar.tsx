// import { Box, Drawer, List, ListItemButton, ListItemIcon, ListItemText, Tooltip, IconButton, Typography, Divider } from '@mui/material';
// import { useLocation, useNavigate } from 'react-router-dom';
// import DashboardRoundedIcon from '@mui/icons-material/DashboardRounded';
// import UploadFileRoundedIcon from '@mui/icons-material/UploadFileRounded';
// import SummarizeRoundedIcon from '@mui/icons-material/SummarizeRounded';
// import AccountTreeRoundedIcon from '@mui/icons-material/AccountTreeRounded';
// import DesignServicesRoundedIcon from '@mui/icons-material/DesignServicesRounded';
// import FileDownloadRoundedIcon from '@mui/icons-material/FileDownloadRounded';
// import SettingsRoundedIcon from '@mui/icons-material/SettingsRounded';
// import ChevronLeftRoundedIcon from '@mui/icons-material/ChevronLeftRounded';
// import ChevronRightRoundedIcon from '@mui/icons-material/ChevronRightRounded';
// import { NAV_ITEMS, APP_NAME, APP_SUBTITLE, type NavItem } from '../../constants/navigation';
// import { layoutMetrics } from '../../theme/tokens';

// const ICONS: Record<NavItem['icon'], React.ElementType> = {
//   dashboard: DashboardRoundedIcon,
//   upload: UploadFileRoundedIcon,
//   summary: SummarizeRoundedIcon,
//   model: AccountTreeRoundedIcon,
//   author: DesignServicesRoundedIcon,
//   export: FileDownloadRoundedIcon,
//   settings: SettingsRoundedIcon,
// };

// interface SidebarProps {
//   collapsed: boolean;
//   onToggle: () => void;
//   /** Migration id currently in context; contextual routes are disabled until one is set. */
//   activeMigrationId?: string | null;
// }

// export function Sidebar({ collapsed, onToggle, activeMigrationId }: SidebarProps) {
//   const location = useLocation();
//   const navigate = useNavigate();
//   const width = collapsed ? layoutMetrics.sidebarCollapsedWidth : layoutMetrics.sidebarWidth;

//   const resolvePath = (item: NavItem) =>
//     item.path.includes(':migrationId') && activeMigrationId
//       ? item.path.replace(':migrationId', activeMigrationId)
//       : item.path;

//   const isContextual = (item: NavItem) => item.path.includes(':migrationId');
//   const isDisabled = (item: NavItem) => isContextual(item) && !activeMigrationId;

//   const isActive = (item: NavItem) => {
//     if (item.path === '/') return location.pathname === '/';
//     const base = item.path.split('/:migrationId')[0];
//     return location.pathname.startsWith(base) && base !== '/';
//   };

//   return (
//     <Drawer
//       variant="permanent"
//       sx={{
//         width,
//         flexShrink: 0,
//         whiteSpace: 'nowrap',
//         transition: (t) => t.transitions.create('width', { duration: t.transitions.duration.shorter }),
//         '& .MuiDrawer-paper': {
//           width,
//           overflowX: 'hidden',
//           transition: (t) => t.transitions.create('width', { duration: t.transitions.duration.shorter }),
//           borderRight: '1px solid',
//           borderColor: 'divider',
//           bgcolor: 'background.paper',
//         },
//       }}
//     >
//       <Box sx={{ height: layoutMetrics.topNavHeight, display: 'flex', alignItems: 'center', px: collapsed ? 0 : 2.5, justifyContent: collapsed ? 'center' : 'flex-start', gap: 1.25 }}>
//         <Box
//           aria-hidden
//           sx={{
//             width: 34,
//             height: 34,
//             minWidth: 34,
//             borderRadius: '10px',
//             background: (t) => `linear-gradient(135deg, ${t.palette.primary.main}, ${t.palette.primary.dark})`,
//             display: 'flex',
//             alignItems: 'center',
//             justifyContent: 'center',
//           }}
//         >
//           <Box sx={{ width: 12, height: 12, borderRadius: '3px', bgcolor: 'secondary.main' }} />
//         </Box>
//         {!collapsed && (
//           <Box sx={{ overflow: 'hidden' }}>
//             <Typography variant="subtitle1" sx={{ lineHeight: 1.1, fontWeight: 700 }} noWrap>
//               {APP_NAME}
//             </Typography>
//             <Typography variant="caption" color="text.secondary" noWrap sx={{ fontFamily: 'IBM Plex Mono, monospace' }}>
//               {APP_SUBTITLE}
//             </Typography>
//           </Box>
//         )}
//       </Box>
//       <Divider />
//       <List sx={{ px: 1, py: 1.5, flex: 1 }}>
//         {NAV_ITEMS.map((item) => {
//           const Icon = ICONS[item.icon];
//           const active = isActive(item);
//           const disabled = isDisabled(item);
//           const button = (
//             <ListItemButton
//               key={item.path}
//               selected={active}
//               disabled={disabled}
//               onClick={() => navigate(resolvePath(item))}
//               sx={{
//                 borderRadius: 2,
//                 mb: 0.5,
//                 justifyContent: collapsed ? 'center' : 'flex-start',
//                 px: collapsed ? 0 : 1.5,
//                 '&.Mui-selected': {
//                   bgcolor: 'primary.main',
//                   color: 'primary.contrastText',
//                   '& .MuiListItemIcon-root': { color: 'primary.contrastText' },
//                   '&:hover': { bgcolor: 'primary.dark' },
//                 },
//               }}
//             >
//               <ListItemIcon sx={{ minWidth: collapsed ? 0 : 40, justifyContent: 'center', color: active ? 'inherit' : 'text.secondary' }}>
//                 <Icon fontSize="small" />
//               </ListItemIcon>
//               {!collapsed && (
//                 <ListItemText
//                   primary={item.label}
//                   slotProps={{ primary: { sx: { fontSize: 14, fontWeight: active ? 600 : 500 } } }}
//                 />
//               )}
//             </ListItemButton>
//           );

//           return (
//             <Tooltip
//               key={item.path}
//               title={collapsed ? item.label : disabled ? 'Select a migration first' : ''}
//               placement="right"
//               disableHoverListener={!collapsed && !disabled}
//             >
//               <span>{button}</span>
//             </Tooltip>
//           );
//         })}
//       </List>
//       <Divider />
//       <Box sx={{ display: 'flex', justifyContent: collapsed ? 'center' : 'flex-end', p: 1 }}>
//         <IconButton onClick={onToggle} size="small" aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}>
//           {collapsed ? <ChevronRightRoundedIcon fontSize="small" /> : <ChevronLeftRoundedIcon fontSize="small" />}
//         </IconButton>
//       </Box>
//     </Drawer>
//   );
// }







import { Box, Drawer, List, ListItemButton, ListItemIcon, ListItemText, Tooltip, IconButton, Typography, Divider } from '@mui/material';
import { useLocation, useNavigate } from 'react-router-dom';
import DashboardRoundedIcon from '@mui/icons-material/DashboardRounded';
import UploadFileRoundedIcon from '@mui/icons-material/UploadFileRounded';
import SummarizeRoundedIcon from '@mui/icons-material/SummarizeRounded';
import AccountTreeRoundedIcon from '@mui/icons-material/AccountTreeRounded';
import DesignServicesRoundedIcon from '@mui/icons-material/DesignServicesRounded';
import FileDownloadRoundedIcon from '@mui/icons-material/FileDownloadRounded';
import SettingsRoundedIcon from '@mui/icons-material/SettingsRounded';
import ChevronLeftRoundedIcon from '@mui/icons-material/ChevronLeftRounded';
import ChevronRightRoundedIcon from '@mui/icons-material/ChevronRightRounded';
import { NAV_ITEMS, APP_NAME, APP_SUBTITLE, type NavItem } from '../../constants/navigation';
import { layoutMetrics } from '../../theme/tokens';

const ICONS: Record<NavItem['icon'], React.ElementType> = {
  dashboard: DashboardRoundedIcon,
  upload: UploadFileRoundedIcon,
  summary: SummarizeRoundedIcon,
  model: AccountTreeRoundedIcon,
  author: DesignServicesRoundedIcon,
  export: FileDownloadRoundedIcon,
  settings: SettingsRoundedIcon,
};

interface SidebarProps {
  collapsed: boolean;
  onToggle: () => void;
  /** Migration id currently in context; contextual routes are disabled until one is set. */
  activeMigrationId?: string | null;
}

export function Sidebar({ collapsed, onToggle, activeMigrationId }: SidebarProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const width = collapsed ? layoutMetrics.sidebarCollapsedWidth : layoutMetrics.sidebarWidth;

  const resolvePath = (item: NavItem) =>
    item.path.includes(':migrationId') && activeMigrationId
      ? item.path.replace(':migrationId', activeMigrationId)
      : item.path;

  const isContextual = (item: NavItem) => item.path.includes(':migrationId');
  const isDisabled = (item: NavItem) => isContextual(item) && !activeMigrationId;

  const isActive = (item: NavItem) => {
    if (item.path === '/') return location.pathname === '/';
    if (isContextual(item)) {
      // Contextual routes (e.g. /migrations/:migrationId/summary,
      // .../semantic-model, .../export) all previously collapsed to the
      // same base ("/migrations") once the ":migrationId" placeholder was
      // stripped, so startsWith() matched every one of them at once.
      // Compare against the fully resolved path instead for an exact match.
      if (location.pathname === resolvePath(item)) return true;

      // "Deploy to Power BI" has no nav item of its own -- it's only
      // reachable from the Semantic Model page's CTA -- so treat it as
      // part of the Semantic Model tab while the user is there.
      if (item.icon === 'model' && location.pathname.endsWith('/deploy-powerbi')) {
        return true;
      }

      return false;
    }
    return location.pathname.startsWith(item.path);
  };

  return (
    <Drawer
      variant="permanent"
      sx={{
        width,
        flexShrink: 0,
        whiteSpace: 'nowrap',
        transition: (t) => t.transitions.create('width', { duration: t.transitions.duration.shorter }),
        '& .MuiDrawer-paper': {
          width,
          overflowX: 'hidden',
          transition: (t) => t.transitions.create('width', { duration: t.transitions.duration.shorter }),
          borderRight: '1px solid',
          borderColor: 'divider',
          bgcolor: 'background.paper',
        },
      }}
    >
      <Box sx={{ height: layoutMetrics.topNavHeight, display: 'flex', alignItems: 'center', px: collapsed ? 0 : 2.5, justifyContent: collapsed ? 'center' : 'flex-start', gap: 1.25 }}>
        <Box
          aria-hidden
          sx={{
            width: 34,
            height: 34,
            minWidth: 34,
            borderRadius: '10px',
            background: (t) => `linear-gradient(135deg, ${t.palette.primary.main}, ${t.palette.primary.dark})`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Box sx={{ width: 12, height: 12, borderRadius: '3px', bgcolor: 'secondary.main' }} />
        </Box>
        {!collapsed && (
          <Box sx={{ overflow: 'hidden' }}>
            <Typography variant="subtitle1" sx={{ lineHeight: 1.1, fontWeight: 700 }} noWrap>
              {APP_NAME}
            </Typography>
            <Typography variant="caption" color="text.secondary" noWrap sx={{ fontFamily: 'IBM Plex Mono, monospace' }}>
              {APP_SUBTITLE}
            </Typography>
          </Box>
        )}
      </Box>
      <Divider />
      <List sx={{ px: 1, py: 1.5, flex: 1 }}>
        {NAV_ITEMS.map((item) => {
          const Icon = ICONS[item.icon];
          const active = isActive(item);
          const disabled = isDisabled(item);
          const button = (
            <ListItemButton
              key={item.path}
              selected={active}
              disabled={disabled}
              onClick={() => navigate(resolvePath(item))}
              sx={{
                borderRadius: 2,
                mb: 0.5,
                justifyContent: collapsed ? 'center' : 'flex-start',
                px: collapsed ? 0 : 1.5,
                '&.Mui-selected': {
                  bgcolor: 'primary.main',
                  color: 'primary.contrastText',
                  '& .MuiListItemIcon-root': { color: 'primary.contrastText' },
                  '&:hover': { bgcolor: 'primary.dark' },
                },
              }}
            >
              <ListItemIcon sx={{ minWidth: collapsed ? 0 : 40, justifyContent: 'center', color: active ? 'inherit' : 'text.secondary' }}>
                <Icon fontSize="small" />
              </ListItemIcon>
              {!collapsed && (
                <ListItemText
                  primary={item.label}
                  slotProps={{ primary: { sx: { fontSize: 14, fontWeight: active ? 600 : 500 } } }}
                />
              )}
            </ListItemButton>
          );

          return (
            <Tooltip
              key={item.path}
              title={collapsed ? item.label : disabled ? 'Select a migration first' : ''}
              placement="right"
              disableHoverListener={!collapsed && !disabled}
            >
              <span>{button}</span>
            </Tooltip>
          );
        })}
      </List>
      <Divider />
      <Box sx={{ display: 'flex', justifyContent: collapsed ? 'center' : 'flex-end', p: 1 }}>
        <IconButton onClick={onToggle} size="small" aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}>
          {collapsed ? <ChevronRightRoundedIcon fontSize="small" /> : <ChevronLeftRoundedIcon fontSize="small" />}
        </IconButton>
      </Box>
    </Drawer>
  );
}